// Cross-refresh regressions. Use the same offline host as the timeline budget suite.
const assert = require('node:assert/strict')
const { runtime, ok, deferred, flush } = require('./widget-deadline.cjs')
const creds = 'ai_usage_official_oauth_v1', ds = 'ai_usage_deepseek_credentials_v1'
const fail = () => ({ status: 503, json: async () => ({}) })
const reset = 1800086400
const quota = (used, dual = false) => ok({rate_limit:{
  primary_window:{limit_window_seconds:604800, used_percent:used, reset_at:reset},
  ...(dual ? { secondary_window:{limit_window_seconds:18000, used_percent:10, reset_at:1800003600} } : {})
}, rate_limit_reset_credits:{available_count:0}})
function second(r) {
  const [a] = JSON.parse(r.kc.get(creds))
  r.kc.set(creds,JSON.stringify([a,{...a,id:'b',accountId:'b',access:'second-fixture',email:'b@example.test'}]))
}
function connections() {
  for (const source of ['parrot','sub2api']) {
    const r=runtime(source), api=r.api, parrot=source==='parrot', id='sub2api:1'
    const read=()=>parrot?api.getConfig():api.getSub2APIConfig()
    const save=(url,key)=>parrot?api.saveConfig(url,key):api.saveSub2APIConfig(url,key,'Asia/Shanghai')
    const original=read(), profile=`ai_usage_${source}_connection_v2`, other='https://replacement.invalid'
    api.saveWidgetName(id,'old alias');api.saveAccountOrder(['second',id]);r.cache()
    const {set,get}=r.ctx.Keychain
    for(const mode of ['false','throw','readback']) {
      const before=JSON.stringify([...r.store]);const session=r.kc.get('parrot_session_credential');let verify=false
      r.ctx.Keychain.set=(k,v)=>{
        if (k===profile && JSON.parse(v).url===other) {
          if(mode==='throw')throw Error('fixture write error')
          if(mode==='false')return false
          verify=true
        }
        return set(k,v)
      }
      r.ctx.Keychain.get=k=>{if(verify&&k===profile){verify=false;return null}return get(k)}
      assert.throws(()=>save(other,'new-fixture'),/保存失败/)
      Object.assign(r.ctx.Keychain,{get,set});assert.deepEqual(read(),original)
      assert.equal(r.kc.get('parrot_session_credential'),session);assert.equal(JSON.stringify([...r.store]),before)
    }
    save(original.baseUrl,'rotated-fixture');assert.equal(api.getWidgetName(id),'old alias')
    save(other,'new-fixture');assert.equal(api.getWidgetName(id),'')
    const order=()=>Array.from(api.sortAccounts([{id},{id:'second'}]),a=>a.id)
    assert.deepEqual(order(),[id,'second']);api.saveWidgetName(id,'new alias')
    save(original.baseUrl,'rotated-fixture');assert.equal(api.getWidgetName(id),'old alias');assert.deepEqual(order(),['second',id])
    save(other,'new-fixture');assert.equal(api.getWidgetName(id),'new alias')
    assert.doesNotMatch(JSON.stringify([...r.store]),/replacement.invalid|new-fixture|rotated-fixture/)
    assert.equal(r.calls.length,0)
  }
  for(const mode of ['throw','json','object','row']) {
    const r=runtime(), old=mode==='json'?'{broken':mode==='row'?'[{}]':mode==='object'?'{}':JSON.stringify([{id:'deepseek:A',name:'A',mode:'api',token:'fixture'}])
    r.kc.set(ds,old);const get=r.ctx.Keychain.get
    if(mode==='throw')r.ctx.Keychain.get=k=>{if(k===ds)throw Error('fixture');return get(k)}
    r.ctx.Crypto={generateSymmetricKey:()=>({toHexString:()=> 'f'.repeat(64)})}
    assert.throws(()=>r.api.addDeepSeekAccount('B','api','fixture2'),/读取失败/)
    assert.throws(()=>r.api.logoutOfficial('deepseek:A'),/读取失败/);assert.equal(r.kc.get(ds),old)
  }
}
async function snapshots() {
  for(const first of ['full','detail']) {
    const r=runtime(),wait=deferred();r.cache();let count=0
    r.handler(()=>++count===1?wait.promise:quota(12))
    const full=()=>r.api.loadOfficialUsage(), detail=()=>r.api.refreshAccount('account:user','official')
    const pending=first==='full'?full():detail();await flush()
    await (first==='full'?detail():full());wait.resolve(quota(10));await pending
    assert.equal(r.api.officialCached().accounts[0].sevenDay.usedPercent,12)
  }
  for(const extra of [false,true]) {
    const r=runtime();second(r);let offline=false
    if(extra)r.kc.set(ds,JSON.stringify([{id:'deepseek:d',name:'D',mode:'api',token:'fixture'}]))
    r.handler((u,o)=>u.endsWith('/balance')?ok({is_available:true,balance_infos:[{currency:'USD',total_balance:'1'}]}):
      offline&&o.headers['ChatGPT-Account-ID']==='b'?fail():quota(offline?40:10))
    const start=r.now();await r.api.loadOfficialUsage();await r.tick(60000);offline=true
    const result=await r.api.loadOfficialUsage(),[fresh,old]=result.data.accounts
    assert.ok(result.stale&&result.partialRefresh);assert.equal(fresh.sevenDay.usedPercent,40);assert.equal(old.sevenDay.usedPercent,10)
    assert.equal(old.quotaAt,start);assert.equal(fresh.quotaAt,r.now());assert.ok(old.readError&&old.quotaStale)
    offline=false;await r.api.loadOfficialUsage();assert.ok(!r.api.officialCached().accounts[1].quotaStale)
  }
}
async function forecasts() {
  for(const dual of [false,true]) {
    const r=runtime();second(r);r.configure('parrot');let used=10,down=false
    const rows=()=>['fixture@example.test','b@example.test'].map((identity,i)=>({identity,provider:'openai',accountId:String(i),card:{
      usageSections:[{id:'windows',items:[{label:'7 天',usedPercent:used,resetsAt:new Date(reset*1000).toISOString()}]}],weeklyProjection:{tokens:1000000}}}))
    r.handler(u=>u.includes('/oauth/accounts?')?(down?fail():ok({data:{items:rows()}})):
      u.includes('/oauth/accounts/')?ok({data:{account:rows()[Number(u.split('/').at(-1))]}}):
      u.includes('/stats/summary')?ok({data:{overall:{total:1}}}):quota(used,dual))
    const res=await r.api.loadUsage();await r.api.refreshAppForecasts(res.data.accounts,'official',()=>true)
    const status=()=>Array.from(r.api.managementAccounts(),a=>r.api.quotaForecast(a)?.used)
    assert.deepEqual(status(),[10,10]);await r.tick(16000);r.scripting.Widget.parameter='1';used=11;await r.widget.run()
    assert.deepEqual(status(),[11,11]);r.scripting.Widget.family='accessoryInline';used=12;down=true;await r.widget.run()
    assert.deepEqual(status(),[undefined,undefined]);down=false;await r.widget.run();assert.deepEqual(status(),[12,12])
    const n=r.calls.length;await r.widget.run();assert.ok(!r.calls.slice(n).some(c=>c.url.includes('/oauth/accounts?')))
  }
  const r=runtime('sub2api'),wait=deferred(),row={id:1,name:'A',platform:'openai',type:'oauth',status:'active'}
  let i=0,used=10,offline=false
  const usage=()=>ok({code:0,data:{seven_day:{resets_at:new Date(reset*1000).toISOString(),window_stats:{tokens:1000}}}})
  r.handler(u=>u.includes('/accounts?lite')?ok({code:0,data:{items:[row],pages:1}}):u.endsWith('/quota')?(offline?fail():ok({code:0,data:{rate_limit:{primary_window:{limit_window_seconds:604800,used_percent:used,reset_at:reset}}}})):u.endsWith('/usage')?(++i===1?wait.promise:usage()):fail())
  const pull=async()=>{const res=await r.api.loadUsage();await r.api.refreshAppForecasts(res.data.accounts,'sub2api',()=>true)}
  const pending=pull();await flush();used=11;await pull();wait.resolve(usage());await pending
  assert.equal(r.api.quotaForecast(r.api.cachedAccounts()[0]).used,11)
  await r.tick(16000);offline=true;await r.widget.run();const a=r.api.cachedAccounts()[0]
  assert.equal(a.sevenDay.remainingPercent,89);assert.ok(a.readError&&a.quotaStale)
  assert.match(JSON.stringify(r.expand(r.presented.at(-1).tree)),/缓存 /)
  offline=false;await r.widget.run();assert.ok(!r.api.cachedAccounts()[0].readError)
}
async function directoryAndStats() {
  const r=runtime('parrot');r.cache();let pages=0,malformed=true
  const items=Array.from({length:50},(_,i)=>({accountId:String(i),provider:'openai'}))
  r.handler(u=>u.includes('/stats/summary')?ok({data:{overall:{total:12}}}):u.includes('/oauth/accounts?')?(++pages<=3?ok({data:malformed?{}:{items}}):fail()):fail())
  const res=await r.api.loadUsage();assert.ok(res.stale);assert.equal(res.data.accounts.length,1)
  const m=res.data.today;assert.equal(m.requests,12);assert.equal(m.costUsd,null);assert.equal(r.api.fmtUsd(m.costUsd),'--')
  assert.equal(m.totalTokens,null);assert.equal(r.api.cacheTokens(m),null);assert.equal(r.api.cacheRateText(m),'--')
  malformed=false;pages=0;assert.ok((await r.api.loadUsage()).stale);assert.equal(pages,2)
  assert.deepEqual([0,0.2,19.9,19.99,20,49.8,50,79.8,80,100].map(r.api.fmtPct),['0%','<1%','19.9%','<20%','20%','49.8%','50%','79.8%','80%','100%'])
}
async function main(){connections();await snapshots();await forecasts();await directoryAndStats();console.log('PASS profile rollback / deployment isolation / safe writes / row ordering / partial errors / forecast recovery / directory / metrics / thresholds')}
main().catch(e=>{console.error(e);process.exitCode=1})
