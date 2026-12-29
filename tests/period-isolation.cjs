// Exercise the real aggregate readers with independently delayed quota and statistics.
const assert = require('node:assert/strict')
const { runtime, ok, deferred, flush } = require('./widget-deadline.cjs')
const codexKey='ai_usage_official_oauth_v1', claudeKey='ai_usage_claude_oauth_v1'
const quota=()=>ok({rate_limit:{primary_window:{limit_window_seconds:18000,used_percent:15}},rate_limit_reset_credits:{available_count:0}})
const metric=n=>({total_requests:n,total_input_tokens:10,total_output_tokens:20,total_cache_read_tokens:30,total_cache_creation_tokens:5,total_tokens:65,total_actual_cost:n})
const response=(backend,n)=>backend==='parrot'?ok({data:{overall:{total:n,costTicks:n*1e10}}}):ok({code:0,data:metric(n)})
const fail=()=>({status:503,json:async()=>({})})
async function periods(backend,zone,at) {
  const r=runtime();r.api.saveStatisticsSource(backend);r.configure(backend)
  if(backend==='sub2api')r.api.saveSub2APIConfig('https://sub.example','fixture',zone)
  await r.tick(Date.parse(at)-r.now());r.configure('official')
  let down=false
  r.handler(u=>u.includes('/wham/')?quota():down?fail():response(backend,u.includes('period=month')||u.includes('start_date=2027-01-01')?37:11))
  const first=(await r.api.loadUsage()).data
  assert.equal(first.today.requests,11);assert.equal(first.month.requests,37)
  down=true;await r.tick(1000)
  const same=(await r.api.loadUsage()).data
  assert.equal(same.today.requests,11);assert.ok(same.statistics.stale);assert.equal(same.statistics.fetchedAt,first.statistics.fetchedAt)
  await r.tick(120000)
  const local=r.api.cachedDashboardOverview();assert.equal(local.today,null);assert.equal(local.month.requests,37)
  assert.equal(r.api.cachedWidgetUsage().data.today,null)
  await r.widget.run();const x=r.presented[0].tree,tree=JSON.stringify(r.expand(x))
  assert.equal(x.props.data.today,null);assert.equal(x.props.data.month.requests,37)
  assert.ok(tree.includes('$37.0')&&!tree.includes('$11.0')&&tree.includes('--'))
  await r.tick(32*86400000);r.configure('official')
  assert.equal(r.api.cachedWidgetUsage().data.month,null);assert.equal(r.api.cachedDashboardOverview().month,null)
  const next=await r.api.loadUsage();assert.equal(next.data.month,null);assert.equal(next.data.today,null)
}
async function ordering(backend){
  const r=runtime(),gate=deferred();r.configure(backend);r.api.saveStatisticsSource(backend)
  r.handler(u=>u.includes('/wham/')?quota():gate.promise)
  const pending=r.api.loadUsage();await flush()
  r.api.saveSource(backend);await r.tick(200)
  r.handler(u=>u.includes('/stats')?response(backend,34):u.includes('/channels?')?ok({data:[],meta:{page:1,hasNext:false}}):ok({code:0,data:{items:[],pages:1}}))
  const fresh=(await r.api.loadUsage()).data;assert.equal(fresh.today.requests,34)
  await r.tick(200);gate.resolve(response(backend,12));await pending
  const overview=r.api.cachedDashboardOverview();assert.equal(overview.today.requests,34);assert.equal(overview.statsFetchedAt,fresh.statistics.fetchedAt)
}
async function switching(){
  for(const mode of ['logout','stats']){
    const r=runtime(),gate=deferred();r.configure('parrot');r.configure('sub2api')
    r.handler(u=>u.includes('/stats/summary')?(mode==='logout'?gate.promise:response('parrot',41)):(mode==='stats'?gate.promise:quota()))
    const job=r.widget.run();await flush()
    if(mode==='logout'){
      assert.equal(r.api.cachedAccounts().length,1);r.api.logoutOfficial('account:user');r.api.requestLocalWidgetProjection('official');gate.resolve(response('parrot',41))
    }else{
      assert.equal(r.api.cachedDashboardOverview().today.requests,41);r.api.saveStatisticsSource('sub2api');gate.resolve(quota())
    }
    await job;const x=r.presented[0].tree
    if(mode==='logout')assert.ok(!JSON.stringify(r.expand(x)).includes('Codex'))
    else assert.equal(x.props.data?.today??null,null)
  }
}
async function profiles(){
  for(const damaged of ['sub2api','parrot']){
    const healthy=damaged==='parrot'?'sub2api':'parrot', r=runtime();r.configure(healthy);r.api.saveStatisticsSource(healthy)
    const key=`ai_usage_${damaged}_connection_v2`;r.kc.set(key,'{broken')
    const get=r.ctx.Keychain.get;r.ctx.Keychain.get=k=>{if(k===key)throw Error('unselected');return get(k)}
    r.handler(u=>u.includes('/wham/')?quota():response(healthy,33))
    const live=await r.api.loadUsage();assert.equal(live.data.today.requests,33);assert.equal(live.data.accounts[0].fiveHour.remainingPercent,85)
    assert.ok((await r.api.refreshAccount('account:user','official')).account)
    r.ctx.Keychain.get=get
    const read=()=>damaged==='parrot'?r.api.getConfig():r.api.getSub2APIConfig()
    assert.equal(read().damaged,true);r.api.saveStatisticsSource(damaged)
    const bad=await r.api.loadUsage();assert.equal(bad.data.today,null);assert.equal(bad.data.accounts[0].fiveHour.remainingPercent,85)
    r.api.saveWidgetName('one','old',damaged);r.configure(damaged);assert.ok(read().baseUrl);assert.equal(r.api.getWidgetName('one',damaged),'')
    r.kc.set(key,'{broken');if(damaged==='parrot')r.api.clearConfig();else r.api.clearSub2APIConfig()
    assert.ok(!r.kc.has(key));assert.equal(r.api.officialAccounts().length,1)
  }
  for(const broken of [codexKey,claudeKey]){
    const r=runtime();r.kc.set(claudeKey,JSON.stringify([{id:'claude:C:O',accountId:'C',organizationId:'O',email:'c@example.test',access:'fixture',refresh:'fixture',expiresAt:r.now()+86400000,scope:'user:profile'}]));r.kc.set(broken,'{broken')
    r.handler(u=>u.includes('/wham/')?quota():ok({five_hour:{utilization:15},cedar_ember:{eligible:true,grants:[]}}))
    const result=await r.api.loadUsage();assert.ok(result.partialRefresh);assert.match(result.error,broken===codexKey?/Codex/:/Claude/)
    assert.equal(result.data.accounts.length,1);assert.equal(result.data.accounts[0].fiveHour.remainingPercent,85);assert.equal(r.kc.get(broken),'{broken')
  }
  const r=runtime();r.cache();r.handler(fail);await r.api.loadOfficialUsage();const k='ai_usage_official_cache_v1'
  assert.ok(r.store.get(k).providerErrors.length);r.api.logoutOfficial('account:user');assert.ok(!r.store.get(k).providerErrors?.length)
}
async function main(){
  await periods('parrot','Asia/Shanghai','2027-01-15T15:59:00Z');await periods('sub2api','America/New_York','2027-01-16T04:59:00Z')
  for(const b of ['parrot','sub2api'])await ordering(b)
  await switching();await profiles();console.log('PASS calendar rollover, late statistics, deleted and switched identities, damaged connections, service isolation and logout summaries')
}
require('./finish')(main())
