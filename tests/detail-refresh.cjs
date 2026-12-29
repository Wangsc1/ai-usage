// Real detail Button -> production per-account readers -> atomic cache merge -> all widget entries.
// All credentials/responses/host APIs are synthetic; no native sockets, credentials or external fetch.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict')
const ts=require(process.env.TYPESCRIPT_PATH||'typescript'),root=path.resolve(__dirname,'..')
function runtime(source,provider,mode='oauth'){
 let now=1800000000000,states=[],hook=0,effects=[],handler,reloads=0,saved=0,dismissed=0,hold,release,fail=false,saveFailure=""
 const kc=new Map(),store=new Map(),modules={},calls=[],families=['systemSmall','systemMedium','systemLarge','systemExtraLarge','accessoryRectangular','accessoryCircular','accessoryInline']
 const cacheKey=source==='official'?'ai_usage_official_cache_v1':source==='parrot'?'ai_usage_cache_v1':'ai_usage_sub2api_quota_v1'
 const id=source==='official'?(provider==='openai'?'official-target':provider==='workbuddy'?'workbuddy:cn:cli:target':provider==='claude'?'claude:target:org':provider+':target'):source==='parrot'?(provider==='deepseek'?'parrot:deepseek:target':'target'):'sub2api:1'
 const win={usedPercent:25,remainingPercent:75,resetsAt:'2030-01-01T00:00:00Z'}
 const old={id,name:'target@example.test',provider,enabled:true,available:true,fiveHour:win,sevenDay:win,resetCredits:1}
 const other={...old,id:source==='sub2api'?'sub2api:2':'other',name:'other@example.test',resetCredits:3}
 const metric={requests:9,inputTokens:10,outputTokens:2,cacheReadTokens:1,cacheCreationTokens:0,totalTokens:13,costUsd:1}
 const snapshot={accounts:[other,old],today:metric,month:metric,todayByFamily:{fixture:metric},monthByFamily:{fixture:metric},fetchedAt:now-1000,statistics:{fetchedAt:now-2000,stale:true,error:'fixture-stat-error'},providerErrors:['other:fixture']}
 const scripting=new Proxy({Widget:{family:'systemSmall',parameter:'',displaySize:{width:360,height:380},present:()=>{},reloadAll:async()=>{reloads++;for(const f of families){scripting.Widget.family=f;await widget.runWidget()}}},Navigation:{useDismiss:()=>()=>{dismissed++}},
  useState:initial=>{const i=hook++;if(!(i in states))states[i]=initial;return[states[i],v=>states[i]=typeof v==='function'?v(states[i]):v]},useEffect:fn=>effects.push(fn),
  modifiers:()=>{const p=new Proxy({},{get:()=>()=>p});return p},AppIntentProtocol:{AppIntent:0},AppIntentManager:{register:()=>()=>({})}}, {get:(o,k)=>k in o?o[k]:k})
 const context=vm.createContext({console,Map,Set,Math,Promise,Date:class extends Date{constructor(...a){super(...(a.length?a:[now]))}static now(){return now}},
  setTimeout:()=>1,clearTimeout:()=>{},UIImage:{fromBase64String:s=>({base64:s})},
  Data:{fromBase64String:s=>({toRawString:()=>Buffer.from(s,'base64').toString()})},
  Storage:{get:k=>store.has(k)?JSON.parse(JSON.stringify(store.get(k))):null,set:(k,v)=>store.set(k,JSON.parse(JSON.stringify(v))),remove:k=>store.delete(k)},
  Keychain:{get:k=>kc.get(k)||null,set:(k,v)=>{if(saveFailure&&k===key){if(saveFailure==='throw')throw Error('SECRET-keychain');return false}kc.set(k,v);return true},remove:k=>kc.delete(k)},
  fetch:async(u,o={})=>{calls.push({u,o});if(hold){const pending=hold;hold=null;await pending}if(fail)throw Error('SECRET-fixture-transport');return handler(u,o)}
 })
 function load(name){if(modules[name])return modules[name].exports;let source=fs.readFileSync(path.join(root,name),'utf8');if(name==='index.tsx')source=source.replace(/\nrun\(\)\s*$/,'\nexport { WidgetNamePage, AccountDashboardMeta }');if(name==='widget.tsx')source=source.replace(/\nrun\(\)\s*$/,'\nexport { run as runWidget }');const out=ts.transpileModule(source,{fileName:name,compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,jsxImportSource:'scripting'},reportDiagnostics:true});assert.equal(out.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);const m=modules[name]={exports:{}},jsx=(type,props,key)=>({type,props,key});vm.runInContext(`(function(require,module,exports){${out.outputText}\n})`,context)(n=>n==='scripting'?scripting:n==='scripting/jsx-runtime'?{jsx,jsxs:jsx,Fragment:'Fragment'}:load(n.slice(2)+(fs.existsSync(path.join(root,n.slice(2)+'.tsx'))?'.tsx':'.ts')),m,m.exports);return m.exports}
 const api=load('api.ts'),app=load('index.tsx'),widget=load('widget.tsx')
 api.saveConfig('https://parrot.fixture.invalid','FIXTURE-MGMT');kc.set('parrot_session_credential','FIXTURE-SESSION');api.saveSub2APIConfig('https://sub.fixture.invalid','FIXTURE-ADMIN','Asia/Shanghai');api.saveSource(source)
 const key=provider==='openai'?'ai_usage_official_oauth_v1':provider==='claude'?'ai_usage_claude_oauth_v1':provider==='deepseek'?'ai_usage_deepseek_credentials_v1':provider==='workbuddy'?'ai_usage_workbuddy_cn_cli_v1':'ai_usage_antigravity_oauth_v1'
 const token=()=> 'fixture.'+Buffer.from(JSON.stringify({sub:'target',exp:now/1000+3600,email:'target@example.test','https://api.openai.com/auth':{chatgpt_account_id:'target',chatgpt_user_id:'target'}})).toString('base64url')+'.fixture'
 const credential={id,name:old.name,email:old.name,accountId:'target',subject:'target',organizationId:'org',access:provider==='openai'?token():'FIXTURE-TARGET',refresh:'FIXTURE-REFRESH',expiresAt:now+3600000,scope:'user:profile',token:'FIXTURE-DS',mode:mode==='web'?'web':'api',uid:'target',domain:'www.codebuddy.cn'}
 if(source==='official')kc.set(key,JSON.stringify([credential,{...credential,id:other.id,accountId:'other',uid:'other',access:'FIXTURE-OTHER',refresh:'FIXTURE-OTHER-REFRESH',token:'FIXTURE-OTHER-DS',email:other.name,name:other.name}]))
 store.set(cacheKey,snapshot);api.saveAccountOrder([other.id,id],source);api.saveWidgetName(id,'alias',source)
 store.set('ai_usage_parrot_stats_v1',{...snapshot,accounts:undefined});store.set('ai_usage_sub2api_stats_v1',{...snapshot,accounts:undefined})
 if(source!=='official')store.set(`ai_usage_hidden_${source}_v1`,[other.id])
 const response=(status,b={})=>({status,json:async()=>b}),ok=b=>response(200,b)
 const groups=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/antigravity-argon-summary.json'),'utf8'))
 handler=async(u,o)=>{
  // A list, statistics query, another account's refresh token or other quota is never permitted.
  assert.ok(!/[?&](?:page|lite)=|\/stats|\/channels\?/.test(u),'not a list/statistics endpoint: '+u)
  assert.ok(!String(o.body).includes('FIXTURE-OTHER-REFRESH'));assert.ok(!String(o.headers?.Authorization).includes('FIXTURE-OTHER'))
  if(u.endsWith('/oauth/token')){
   const body=JSON.parse(o.body);assert.equal(body.refresh_token,'FIXTURE-REFRESH');assert.equal(body.grant_type,'refresh_token')
   if(provider==='claude'){assert.equal(o.headers.Accept,'application/json');assert.equal(o.headers['User-Agent'],`ai-usage/${api.VERSION}`);assert.equal(body.scope,'user:profile')}
   return ok({access_token:provider==='openai'?token():'FIXTURE-ROTATED',refresh_token:'FIXTURE-ROTATED-REFRESH',expires_in:3600})
  }
  if(u==='https://oauth2.googleapis.com/token'){assert.equal(new URLSearchParams(o.body).get('refresh_token'),'FIXTURE-REFRESH');return ok({access_token:'FIXTURE-ROTATED',refresh_token:'FIXTURE-ROTATED-REFRESH',expires_in:3600})}
  if(u.endsWith('/auth/token/refresh')){assert.equal(o.headers['X-Refresh-Token'],'FIXTURE-REFRESH');return ok({code:0,data:{accessToken:'FIXTURE-ROTATED',refreshToken:'FIXTURE-ROTATED-REFRESH',expiresIn:3600}})}
  if(source==='parrot'){
   assert.equal(u,'https://parrot.fixture.invalid/api/management/v1/oauth/accounts/target');assert.ok(!o.method||o.method==='GET')
   return ok({data:{usageWindows:[{name:'fiveHour',usedPercent:79,remainingPercent:21,resetsAt:null}],resetCreditCount:8,workbuddy:{scope:'personal',unit:'credits',complete:true,status:'known',fetchedAt:now,personalCredits:{remaining:412.5,capacity:500.75,used:88.25,reliable:true},checkin:{todayCheckedIn:true,observedAt:now}}}})
  }
  if(source==='sub2api'){
   assert.ok(!o.method||o.method==='GET');assert.equal(o.headers['x-api-key'],'FIXTURE-ADMIN')
   if(u.endsWith('/admin/accounts/1'))return ok({code:0,data:{id:1,name:old.name,platform:provider==='claude'?'anthropic':provider,type:mode,status:'active'}})
   if(u.endsWith('/cn-providers/accounts/1/balance'))return ok({code:0,data:{success:true,balances:[{currency:'CNY',balance:'7.88'}],fetched_at:now/1000,available:true}})
   if(u.endsWith('/accounts/1/claude/reset-credits'))return ok({code:0,data:{available_count:8}})
   assert.ok(u.endsWith('/openai/accounts/1/quota')||u.endsWith('/accounts/1/usage'))
   return ok({code:0,data:{five_hour:{utilization:79},rate_limit:{primary_window:{used_percent:79,limit_window_seconds:18000}},rate_limit_reset_credits:{available_count:8},antigravity_quota:{model:{utilization:11.23849}},antigravity_quota_details:{model:{display_name:'Fixture model'}}}})
  }
  if(provider==='openai'){assert.equal(o.headers['ChatGPT-Account-ID'],'target');assert.ok(u.endsWith('/wham/usage'));return ok({rate_limit:{primary_window:{used_percent:79,limit_window_seconds:18000}},rate_limit_reset_credits:{available_count:8}})}
  if(provider==='claude'){assert.equal(o.headers['anthropic-beta'],'oauth-2025-04-20');assert.ok(u.endsWith('/api/oauth/usage'));return ok({five_hour:{utilization:79},cedar_ember:{eligible:true,grants:[{id:'fixture',resets_left:8}]}})}
  if(provider==='antigravity'){
   assert.equal(o.method,'POST');if(u.endsWith(':loadCodeAssist'))return ok({cloudaicompanionProject:'fixture-project',paidTier:{name:'Fixture',availableCredits:[{creditType:'GOOGLE_ONE_AI',creditAmount:3}]}})
   assert.ok(u.startsWith('https://daily-cloudcode-pa.googleapis.com/')&&u.endsWith(':retrieveUserQuotaSummary'));return ok(groups)
  }
  if(provider==='deepseek'){
   assert.equal(o.headers.Authorization,'Bearer FIXTURE-DS')
   if(u.endsWith('/user/balance'))return ok({is_available:true,balance_infos:[{currency:'CNY',total_balance:'7.88',granted_balance:'0',topped_up_balance:'7.88'}]})
   if(u.endsWith('/get_user_summary'))return ok({code:0,data:{biz_data:{normal_wallets:[{currency:'CNY',balance:'7.88'}],bonus_wallets:[]}}})
   assert.ok(u.includes('/usage/by_api_key/cost?'));return ok({code:0,data:{biz_data:{data:[{currency:'CNY',series:[{buckets:[{cost:'0.1'},{cost:'0.2'}]}]}]}}})
  }
  if(provider==='workbuddy'){
   assert.equal(o.method,'POST');assert.equal(o.headers['X-User-Id'],'target')
   if(u.endsWith('/checkin-activity-status'))return ok({code:0,data:{active:true,todayCheckedIn:true}})
   assert.ok(u.endsWith('/get-user-resource'));return ok({code:0,data:{Response:{Data:{TotalCount:1,Accounts:[{AccountId:'target-resource',PackageName:'Fixture',CapacitySizePrecise:'500.75',CapacityRemainPrecise:'412.5',CapacityUsedPrecise:'88.25',PackageEndTime:'2028-01-01 12:00:00'}]}}}})
  }
  throw Error('unexpected fixture request: '+u)
 }
 function walk(n){if(n==null||n===false)return[];if(Array.isArray(n))return n.flatMap(walk);if(typeof n!=='object')return[n];if(typeof n.type==='function')return walk(n.type(n.props));return[n,...walk(n.props?.children),...walk(n.props?.header),...walk(n.props?.toolbar?.primaryAction)]}
 const props={account:old,source,expectedScope:api.accountScope(source),onSaved:()=>saved++}
 const render=()=>{hook=0;return walk(app.WidgetNamePage(props))}
 const button=()=>render().find(n=>n?.type==='Form').props.toolbar.primaryAction
 const meta=acc=>walk(app.AccountDashboardMeta({acc})).filter(n=>typeof n==='string').join(' ')
 return {api,meta,store,kc,key,cacheKey,id,old,other,snapshot,calls,credential,groups,render,button,props,context,response,handler:()=>handler,setHandler:f=>{handler=f},fail:v=>{fail=v},saveFailure:v=>{saveFailure=v},hold:()=>{hold=new Promise(r=>release=r);return()=>release()},counts:()=>({reloads,saved,dismissed}),flush:async()=>{for(let i=0;i<40;i++)await Promise.resolve()},advance:ms=>{now+=ms},unmount:()=>{effects.map(f=>f()).filter(f=>typeof f==='function').forEach(f=>f())},widget,families}
}
const clone=x=>JSON.parse(JSON.stringify(x)),text=r=>r.render().filter(n=>typeof n==='string').join(' ')
async function successful(r){
 const before=clone(r.store.get(r.cacheKey)),preferences=[...r.store].filter(([k])=>/names|order|hidden|stats_v1/.test(k));r.render()
 const b=r.button();assert.equal(b.props.systemImage,'arrow.clockwise');assert.equal(b.props.title,'刷新');assert.equal(b.props.disabled,false)
 await b.props.action()
 assert.equal(r.counts().reloads,1,text(r));assert.equal(r.counts().saved,1);assert.equal(r.counts().dismissed,0)
 const after=r.store.get(r.cacheKey);assert.deepEqual(after.accounts[0],before.accounts[0]);assert.deepEqual(after.accounts.map(a=>a.id),before.accounts.map(a=>a.id));for(const k of Object.keys(before).filter(k=>k!=='accounts'))assert.deepEqual(after[k],before[k],k)
 assert.deepEqual([...r.store].filter(([k])=>/names|order|hidden|stats_v1/.test(k)),preferences)
 const a=after.accounts.find(a=>a.id===r.id)
 if(a.provider==='deepseek'){assert.equal(a.balance.money[0].total,'7.88');assert.ok(text(r).includes('¥ 7.88'))}
 else if(a.provider==='workbuddy'){assert.equal(a.credits.remaining,412.5);assert.ok(text(r).includes('412.5'));assert.ok(text(r).includes('已签到'))}
 else if(a.provider==='antigravity'){assert.ok(a.antigravity?.groups.length||r.props.source==='parrot');if(r.props.source==='official')assert.equal(a.antigravity.groups[2].buckets[0].remainingPercent,88.76151)}
 else {assert.equal(a.fiveHour.remainingPercent,21);assert.ok(text(r).includes('剩余额度 21%'))}
 assert.equal(r.button().props.disabled,false)
 return a
}
async function resetCardCases(){
 const action=(r,title)=>r.render().find(n=>n?.type==='Button'&&n.props.title===title)?.props
 const header=r=>r.render().find(n=>n?.type==='Section'&&n.props.header?.props.children?.[0]?.props?.children==='重置卡')?.props.header
 const refreshCards=r=>header(r)?.props.children[2]?.props
 const query=r=>refreshCards(r).action()
 const cardRows=r=>r.render().filter(n=>n?.type==='Button'&&n.props.accessibilityLabel?.startsWith('重置卡 '))
 const use=(r,i=0)=>cardRows(r)[i].props.action()
 const expires='2028-04-04T20:01:02Z', planUntil='2028-01-01T00:00:00Z'
 function fixture(source,provider){
  const r=runtime(source,provider),base=r.handler(),claude=provider==='claude',p=source==='parrot',sub=source==='sub2api'
  const grant={id:'secret_card',resets_left:2,ends_at:expires,usable_now:true,blocking:[],clears:['five_hour','seven_day']}
  const status={eligible:true,at_limit:true,grants:[grant],next_grant_id:grant.id}
  const credit={id:'secret_card',reset_type:'codex_rate_limits',status:'available',expires_at:expires}
  const config={allow:false,posts:[],dialogs:[],grant,status,credit,result:'reset'}
  const consume=p?(claude?'/claude-reset/execute':'/actions/reset-quota'):sub?(claude?'/accounts/1/claude/reset-credits/redeem':'/openai/accounts/1/reset-quota'):claude?'/api/organizations/org/reset_rate_limits':'/wham/rate-limit-reset-credits/consume'
  r.context.Data.fromRawString=s=>Buffer.from(s)
  r.context.Crypto={sha256:b=>({toBase64String:()=>require('node:crypto').createHash('sha256').update(b).digest('base64')}),generateSymmetricKey:()=>({toHexString:()=> 'abcdef12'.repeat(8)})}
  r.context.Dialog={confirm:async opts=>{config.dialogs.push(opts);return typeof config.allow==='function'?config.allow():config.allow}}
  const ok=data=>r.response(200,p?{data}:sub?{code:0,data}:data)
  r.setHandler(async(u,o)=>{
   if(u.endsWith(consume)){
    config.posts.push({u,o});if(config.hold)await config.hold
    if(config.lost)throw Error('SECRET lost reply')
    const result=config.result
    return ok(claude?(sub?{outcome:result}:{program:'cedar_ember',grantId:grant.id,result}):p?{accountId:r.id,upstreamOutcome:result,status:'reset'}:{code:result,windows_reset:2})
   }
   if(p){
    if(u.endsWith('/oauth/accounts/target'))return ok({account:{accountId:r.id,provider,displayName:r.old.name},plan:{resetCreditCount:1},usageWindows:[{name:'fiveHour',remainingPercent:99,usedPercent:1}]})
    if(u.endsWith('/openai/reset-credits?refresh=true'))return ok({availableCount:2,source:'live',cards:[{creditId:'other_card',status:'available',expiresAt:'2029-01-01T00:00:00Z'},{creditId:credit.id,status:credit.status,expiresAt:credit.expires_at}]})
    if(u.endsWith('/actions/reset-quota-plan'))return ok({accountId:r.id,provider:'openai',creditId:config.mismatch?'wrong':credit.id,planToken:'SECRET_PLAN',expiresAt:planUntil})
    if(u.endsWith('/claude-reset/plans'))return ok({available:true,program:'cedar_ember',grantId:grant.id,planToken:'SECRET_PLAN',expiresAt:planUntil,status:{cedarEmber:{eligible:true,grants:[{id:grant.id,resetsLeft:2,endsAt:expires,clears:grant.clears}]}}})
   }else if(sub){
    if(u.endsWith('/accounts/1/claude/reset-credits'))return ok({eligible:true,available_count:2,credits:[{resets_left:2,redeemable:true,expires_at:expires}]})
    if(u.endsWith('/openai/accounts/1/quota'))return ok({rate_limit_reset_credits:{available_count:2,credits:[{expires_at:expires}]},rate_limit:{primary_window:{used_percent:1,limit_window_seconds:18000}}})
   }else{
    if(u.endsWith('/wham/rate-limit-reset-credits'))return ok({available_count:2,credits:[{...credit,id:'other_card',expires_at:'2029-01-01T00:00:00Z'},credit]})
    if(u.endsWith('/usage?cedar_ember=1&skip_spend=1'))return config.limited?r.response(429):ok({cedar_ember:status})
   }
   return base(u,o)
  })
  return {r,config}
 }
 await inventoryRaceCases(fixture)
 const form=r=>r.render().find(n=>n?.type==='Form').props
 for(const source of ['official','parrot','sub2api'])for(const provider of ['openai','claude']){
  const {r,config:c}=fixture(source,provider),before=clone(r.snapshot)
  const cached=r.store.get(r.cacheKey);cached.accounts[1].resetCredits=0;r.store.set(r.cacheKey,cached)
  const page=form(r);assert.equal(r.calls.length,0,'prebuilding a destination must not query')
  const release=r.hold(),pending=page.onAppear();await r.flush()
  await form(r).onAppear();await query(r);assert.equal(r.calls.length,1);assert.equal(refreshCards(r).disabled,true)
  release();await pending
  const perVisit=source==='official'?1:2
  assert.equal(r.calls.length,perVisit);assert.match(text(r),/2028-04-05 04:01:02/)
  await form(r).onAppear();assert.equal(r.calls.length,perVisit,'rendering updated cards cannot trigger another query')
  form(r).onDisappear();await form(r).onAppear();assert.equal(r.calls.length,2*perVisit,'returning to the same account checks again')
  assert.equal(c.posts.length,0);assert.equal(c.dialogs.length,0);assert.equal(r.counts().reloads,1)
  assert.ok(r.calls.every(({u,o})=>!/(stats|accounts\?|channels|redeem|consume|execute)/.test(u)&&(o.method!=='POST'||u.endsWith('/claude-reset/plans'))))
  const after=r.store.get(r.cacheKey);assert.deepEqual(after.accounts[0],before.accounts[0]);assert.deepEqual(after.accounts[1].fiveHour,before.accounts[1].fiveHour);assert.equal(after.fetchedAt,before.fetchedAt)
 }
 for(const provider of ['workbuddy','deepseek','antigravity']){
  const r=runtime('official',provider);await form(r).onAppear();assert.equal(r.calls.length,0)
 }
 {
  const r=runtime('sub2api','claude','setup-token');r.store.get(r.cacheKey).accounts[1].resetUnsupported=true
  await form(r).onAppear();assert.equal(r.calls.length,0)
 }
 {
  const {r}=fixture('official','openai'),before=clone(r.snapshot),release=r.hold(),pending=form(r).onAppear()
  await r.flush();form(r).onDisappear();release();await pending
  assert.deepEqual(r.store.get(r.cacheKey),before);assert.equal(r.counts().saved,0)
  r.fail(true);await form(r).onAppear();assert.deepEqual(r.store.get(r.cacheKey),before);assert.match(text(r),/失败/)
  r.fail(false);await query(r);assert.match(text(r),/2028-04-05 04:01:02/)
 }
 console.log('PASS detail appearance: six routes auto-query once per visit even at zero, no eager requests, no redemption, no other accounts/stats, skip unsupported, leave/failure/manual retry')
 for(const source of ['official','parrot','sub2api'])for(const provider of ['openai','claude']){
  const {r,config:c}=fixture(source,provider),other=clone(r.other)
  assert.equal(action(r,'查询重置卡'),undefined);assert.equal(action(r,'使用重置卡'),undefined)
  assert.equal(header(r).props.children[1].type,'Spacer');assert.equal(refreshCards(r).accessibilityLabel,'刷新重置卡');assert.equal(refreshCards(r).children.props.systemName,'arrow.clockwise');assert.equal(r.calls.length,0)
  const staleButton=refreshCards(r),releaseRead=r.hold(),reading=form(r).onAppear();await r.flush();assert.ok(refreshCards(r).disabled);assert.ok(r.button().props.disabled)
  const requestCount=r.calls.length;await staleButton.action();await r.button().props.action();assert.equal(r.calls.length,requestCount);releaseRead();await reading;assert.equal(refreshCards(r).disabled,false)
  assert.ok(text(r).includes('重置卡 1'));assert.ok(!r.render().includes('可用'),'cards replace the count row');assert.ok(!text(r).includes('卡片信息已更新'));assert.equal(c.dialogs.length,0);assert.equal(c.posts.length,0);assert.equal(r.counts().reloads,1)
  await query(r);assert.equal(r.counts().reloads,1,'unchanged manual query does not reload');assert.equal(r.counts().saved,1);assert.equal(c.dialogs.length,0);assert.equal(c.posts.length,0);assert.ok(text(r).includes('2028-04-05 04:01:02'),source+provider+text(r));assert.ok(!text(r).includes('2028-01-01'))
  await use(r);assert.equal(c.dialogs.length,1,text(r));assert.ok(c.dialogs[0].message.includes('不可撤销'));assert.ok(c.dialogs[0].message.includes('target@example.test'));assert.equal(c.posts.length,0);assert.ok(text(r).includes('已取消'))
  c.allow=true;let release;c.hold=new Promise(done=>release=done);const row=cardRows(r)[0];const pending=row.props.action();await r.flush();assert.equal(refreshCards(r).disabled,true);assert.equal(r.button().props.disabled,true);await row.props.action();release();await pending
  assert.equal(c.posts.length,1,text(r));const {u,o}=c.posts[0];assert.equal(o.method,'POST');assert.equal(o.handleRedirect(),null);assert.equal(o.timeout,90)
  if(source==='parrot'){
   assert.deepEqual(JSON.parse(o.body),{planToken:'SECRET_PLAN'});assert.equal(o.headers.Authorization,'Bearer FIXTURE-SESSION');assert.ok(u.includes('/oauth/accounts/target/'))
   if(provider==='openai')assert.equal(JSON.parse(r.calls.find(x=>x.u.endsWith('/actions/reset-quota-plan')).o.body).creditId,'secret_card')
  }else if(source==='sub2api'){
   assert.equal(o.headers['x-api-key'],'FIXTURE-ADMIN');assert.equal(o.body,undefined);if(provider==='claude')assert.equal(o.headers['Idempotency-Key'].length,36)
  }else{
   const body=JSON.parse(o.body);if(provider==='claude'){assert.equal(body.grant_id,'secret_card');assert.equal(body.request_id.length,36);assert.equal(body.program,'cedar_ember')}else{assert.equal(body.credit_id,'secret_card');assert.equal(body.redeem_request_id.length,36);assert.equal(o.headers['ChatGPT-Account-ID'],'target')}
  }
  assert.ok(text(r).includes('额度已重置'),text(r));assert.equal(r.counts().reloads,2);assert.deepEqual(r.store.get(r.cacheKey).accounts[0],other);assert.equal(r.store.get(r.cacheKey).fetchedAt,r.snapshot.fetchedAt)
  assert.ok(!r.calls.some(x=>/\/stats|\/channels|accounts\?/.test(x.u)));assert.ok(!/SECRET_PLAN|secret_card|FIXTURE-ADMIN|FIXTURE-SESSION|FIXTURE-TARGET/.test(JSON.stringify([...r.store])+text(r)))
 }
 for(const condition of ['stale','unmounted','timeout','expired','blocked','cooldown','no','lost','mismatch','unknown','refreshFail']){
  const {r,config:c}=fixture(condition==='mismatch'?'parrot':'official',condition==='mismatch'?'openai':'claude')
  await form(r).onAppear()
  if(condition==='expired')c.grant.ends_at='2025-01-01T00:00:00Z'
  if(condition==='blocked')c.grant.blocking=['five_hour']
  if(condition==='cooldown')c.limited=true
  if(condition==='no')c.result='not_limited'
  if(condition==='lost')c.lost=true
  if(condition==='mismatch')c.mismatch=true
  if(condition==='unknown')c.result='weird SECRET'
  if(condition==='refreshFail'){const base=r.handler();r.setHandler((u,o)=>u.endsWith('/oauth/usage')?r.response(503):base(u,o))}
  c.allow=()=>{if(condition==='stale'){r.api.saveSource('parrot');r.api.saveSource('official')}if(condition==='timeout')r.advance(61000);if(condition==='unmounted')r.unmount();return true}
  await use(r)
  if(condition==='lost'||condition==='unknown'){
   assert.ok(text(r).includes('结果未确认'));await use(r);assert.equal(c.posts.length,1);assert.equal(c.dialogs.length,1);assert.ok(!text(r).includes('SECRET'))
  }else if(condition==='no'){assert.equal(c.posts.length,1);assert.ok(text(r).includes('没有需要重置'))}
  else if(condition==='refreshFail'){assert.equal(c.posts.length,1);assert.ok(text(r).includes('用量同步失败'));assert.equal(r.store.get(r.cacheKey).accounts[1].resetCredits,null)}
  else{assert.equal(c.posts.length,0,condition);if(condition==='cooldown'){const n=r.calls.length;await query(r);assert.equal(r.calls.length,n);assert.ok(text(r).includes('冷却'))}}
 }
 // Closing an unresolved notice is not another redemption. It is bound to the exact pending request.
 for(const source of ['official','parrot','sub2api']){
  const {r,config:c}=fixture(source,'openai');await form(r).onAppear();c.lost=true;c.allow=true;await use(r)
  const key=[...r.store.keys()].find(k=>k.startsWith('ai_usage_reset_pending_v1:')), stamp=r.store.get(key)
  assert.ok(stamp);await query(r);assert.match(text(r),/库存查询成功/);assert.match(text(r),/上次重置结果未确认/)
  const close=()=>action(r,'我已核实').action(), before=r.calls.length
  await close();assert.equal(r.store.get(key),stamp);assert.match(text(r),/保护期/)
  r.advance(121000);c.allow=false;await close();assert.equal(r.store.get(key),stamp)
  c.allow=true;await close();assert.ok(!r.store.has(key));assert.match(text(r),/已关闭本机提示/)
  assert.equal(action(r,'我已核实'),undefined);assert.equal(c.posts.length,1);assert.equal(r.calls.length,before)
  r.store.set(key,stamp);await query(r);c.allow=()=>{r.store.set(key,stamp+1000);return true};await close()
  assert.equal(r.store.get(key),stamp+1000);assert.equal(c.posts.length,1)
 }
 // The number may be identical but expiry details can change.
 {
  const {r,config:c}=fixture('official','openai');await form(r).onAppear();assert.equal(r.counts().reloads,1)
  c.credit.expires_at='2028-06-07T04:05:06Z';await query(r)
  assert.match(text(r),/2028-06-07 12:05:06/);assert.equal(r.counts().reloads,2);assert.equal(r.counts().saved,2)
  await query(r);assert.equal(r.counts().reloads,2);assert.equal(r.calls.length,3,'no network via immediate widget reload')
 }
 // A claim that was already submitted must publish a committed result once even
 // after the visit is detached. A later source or login must not receive it.
 for(const change of ['leave','unmount','logout','source']){
  const {r,config:c}=fixture('official','openai');await form(r).onAppear();c.allow=true
  let release;c.hold=new Promise(done=>release=done);const old=use(r);await r.flush();assert.equal(c.posts.length,1)
  form(r).onDisappear();if(change==='unmount')r.unmount()
  if(change==='logout')r.api.logoutOfficial(r.id)
  if(change==='source')r.api.saveSource('parrot')
  const before=r.counts();release();await old
  const valid=change==='leave'||change==='unmount'
  if(valid)assert.equal(r.store.get(r.cacheKey).accounts[1].fiveHour.remainingPercent,21)
  assert.equal(r.counts().reloads-before.reloads,Number(valid),change);assert.equal(r.counts().saved-before.saved,Number(valid),change)
  assert.equal(c.posts.length,1);assert.doesNotMatch(text(r),/额度已重置/)
 }
 // Quota commit precedes optional forecast completion. A disappeared page cannot
 // set its own notice, but its committed cache still needs global notification.
 for(const change of ['leave','logout','source']){
  const {r}=fixture('official','openai');await form(r).onAppear();let resume
  r.api.refreshAppForecasts=()=>new Promise(resolve=>resume=resolve)
  const before=r.counts(),job=r.button().props.action();await r.flush();assert.ok(resume)
  assert.equal(r.store.get(r.cacheKey).accounts[1].fiveHour.remainingPercent,21)
  form(r).onDisappear();if(change==='logout')r.api.logoutOfficial(r.id)
  if(change==='source')r.api.saveSource('parrot')
  resume();await job
  assert.equal(r.counts().saved-before.saved,Number(change==='leave'));assert.equal(r.counts().reloads-before.reloads,Number(change==='leave'))
 }
 // The exact confirmation target must survive until the irreversible dispatch.
 for(const source of ['official','parrot','sub2api']){
  const {r,config:c}=fixture(source,'openai')
  await form(r).onAppear()
  c.allow=()=>{
   if(source==='official')r.api.logoutOfficial(r.id)
   if(source==='parrot')r.api.saveConfig('https://new.invalid','CHANGED')
   if(source==='sub2api')r.api.hideAccount(r.id,source)
   return true
  }
  await use(r);assert.equal(c.dialogs.length,1);assert.equal(c.posts.length,0);assert.equal(r.counts().reloads,1)
 }
 {
  const {r,config:c}=fixture('official','openai');c.credit.expires_at=null
  await form(r).onAppear();assert.ok(text(r).includes('到期时间未提供'));assert.ok(!text(r).includes('1970-01-01'))
  c.allow=true;c.lost=true;await use(r);assert.equal(c.posts.length,1);assert.ok(text(r).includes('结果未确认'))
 }
 {
  const r=runtime('sub2api','claude','setup-token');await r.button().props.action();assert.ok(text(r).includes('SetupToken 不支持重置卡'));assert.equal(refreshCards(r),undefined)
 }
 {
  const {r}=fixture('official','openai');let raw={available_count:0,credits:[]}
  r.setHandler((u,o)=>{assert.ok(u.endsWith('/wham/rate-limit-reset-credits'));assert.equal(o.method,'GET');return r.response(200,raw)})
  await form(r).onAppear();assert.equal(r.store.get(r.cacheKey).accounts[1].resetCredits,0);assert.ok(text(r).includes('可用 0'))
  assert.ok(!/暂无|到期时间|重置卡 1|已更新/.test(text(r)),text(r));assert.ok(!refreshCards(r).disabled)
  raw={available_count:2,credits:[{id:'a',status:'available',expires_at:'2029-01-01T00:00:00Z'},{id:'b',status:'available',expires_at:expires}]}
  await query(r);assert.ok(text(r).includes('重置卡 1 2028-04-05 04:01:02 到期 使用 重置卡 2 2029-01-01 08:00:00 到期'),text(r))
  assert.equal(r.counts().reloads,2);r.fail(true);await query(r);assert.equal(r.counts().reloads,2);assert.ok(text(r).includes('失败'));assert.ok(text(r).includes('2028-04-05 04:01:02'))
  r.fail(false);raw={available_count:0,credits:[]};await query(r);assert.ok(!/暂无|到期|失败|重置卡 1/.test(text(r)));assert.ok(text(r).includes('可用 0'))
  assert.equal(r.calls.length,4);assert.equal(r.counts().reloads,3)
 }
 for(const source of ['official','parrot']){
  const {r,config:c}=fixture(source,'openai');await form(r).onAppear();assert.equal(cardRows(r).length,2)
  const base=r.handler();r.setHandler((u,o)=>u.endsWith('/actions/reset-quota-plan')?r.response(200,{data:{accountId:r.id,provider:'openai',creditId:JSON.parse(o.body).creditId,planToken:'SECRET_PLAN',expiresAt:planUntil}}):base(u,o))
  c.allow=true;await use(r,1);assert.equal(c.posts.length,1);assert.match(c.dialogs[0].message,/2029-01-01/)
  if(source==='official')assert.equal(JSON.parse(c.posts[0].o.body).credit_id,'other_card')
  else assert.equal(JSON.parse(r.calls.find(x=>x.u.endsWith('/actions/reset-quota-plan')).o.body).creditId,'other_card')
 }
 {
  const {r,config:c}=fixture('official','openai');await form(r).onAppear();c.allow=true;c.credit.id='replacement_same_expiry';await use(r)
  assert.equal(c.posts.length,0);assert.equal(c.dialogs.length,0);assert.match(text(r),/重新选择/)
 }
 {
  const {r,config:c}=fixture('parrot','claude'),base=r.handler();c.allow=true
  r.setHandler((u,o)=>{
   if(u.endsWith('/claude-reset/plans'))return r.response(200,{data:{available:true,program:'cedar_ember',grantId:JSON.parse(o.body).grantId||'first',planToken:'SECRET_PLAN',expiresAt:planUntil,status:{cedarEmber:{eligible:true,grants:[{id:'first',resetsLeft:1,endsAt:expires},{id:'second',resetsLeft:1,endsAt:'2029-01-01T00:00:00Z',usableNow:true,useRequiresLimit:false}]}}}})
   if(u.endsWith('/claude-reset/execute')){c.posts.push(o);return r.response(200,{data:{program:'cedar_ember',grantId:'second',result:'reset'}})}
   return base(u,o)
  })
  await form(r).onAppear();await use(r,1);assert.equal(c.posts.length,1);assert.match(c.dialogs[0].message,/2029-01-01/);assert.match(text(r),/额度已重置/)
 }
 // A disappearing page is not necessarily unmounted. A delayed confirmation
 // must not regain authority just because the very same page appeared again.
 for(const reopen of [false,true]){
  const {r,config:c}=fixture('official','openai');await form(r).onAppear()
  let accept;c.allow=()=>new Promise(done=>accept=done)
  const old=cardRows(r)[0].props.action,job=old();await r.flush();assert.ok(accept)
  form(r).onDisappear();if(reopen)await form(r).onAppear()
  accept(true);await job;await old();assert.equal(c.dialogs.length,1);assert.equal(c.posts.length,0);assert.equal(r.counts().reloads,1)
 }
 {
  const {r,config:c}=fixture('official','openai'),base=r.handler();let releaseOld,releaseNew,reads=0
  r.setHandler(async(u,o)=>{
   if(!u.endsWith('/wham/rate-limit-reset-credits'))return base(u,o)
   const first=++reads===1
   await new Promise(resolve=>{if(first)releaseOld=resolve;else releaseNew=resolve})
   return first?r.response(200,{available_count:0,credits:[]}):base(u,o)
  })
  const old=form(r).onAppear();await r.flush();form(r).onDisappear();const current=form(r).onAppear();await r.flush()
  assert.equal(reads,2);releaseOld();await old;assert.equal(r.counts().saved,0);assert.ok(refreshCards(r).disabled)
  releaseNew();await current;assert.equal(cardRows(r).length,2);assert.equal(r.counts().saved,1);assert.equal(c.posts.length,0)
 }
 {
  const {r,config:c}=fixture('official','openai');await form(r).onAppear();c.allow=true
  let release;c.hold=new Promise(done=>release=done);const old=use(r);await r.flush();assert.equal(c.posts.length,1)
  form(r).onDisappear();const current=form(r).onAppear();await r.flush();assert.ok(refreshCards(r).disabled)
  release();await old;await current;assert.equal(c.posts.length,1);assert.equal(c.dialogs.length,1);assert.equal(refreshCards(r).disabled,false);assert.doesNotMatch(text(r),/额度已重置/)
 }
 for(const status of [403,429]){
  const {r}=fixture('official','claude'),base=r.handler(),key='ai_usage_claude_reset_cards_v1'
  let limited=true
  r.setHandler((u,o)=>limited&&u.includes('?cedar_ember')?{...r.response(status),headers:{get:()=> '120'}}:base(u,o))
  await form(r).onAppear();const deadline=r.store.get(key)[r.id].until;assert.equal(deadline,1800000120000)
  limited=false;await r.button().props.action();assert.equal(r.store.get(key)[r.id].until,deadline);assert.equal(r.store.get(key)[r.id].count,8)
  const n=r.calls.length;await query(r);assert.equal(r.calls.length,n);assert.match(text(r),/冷却/)
  r.advance(120001);await query(r);assert.equal(r.calls.length,n+1);assert.equal(cardRows(r).length,1);assert.equal(r.store.get(key)[r.id].until,undefined)
 }
 {
  const {r,config:c}=fixture('sub2api','claude'),base=r.handler()
  r.setHandler((u,o)=>u.endsWith('/claude/reset-credits')?r.response(200,{code:0,data:{eligible:true,available_count:0,credits:[{resets_left:1,expires_at:expires,redeemable:false}]}}):base(u,o))
  await form(r).onAppear();assert.match(text(r),/重置卡 1 2028-04-05 04:01:02 到期 暂不可用/);assert.doesNotMatch(text(r),/可用 0/)
  assert.equal(cardRows(r).length,0);assert.equal(r.store.get(r.cacheKey).accounts[1].resetCredits,0);assert.equal(c.posts.length,0)
  await r.button().props.action();assert.match(text(r),/暂不可用/);assert.equal(cardRows(r).length,0)
 }
 for(const reason of ['blocked','notUsable','expired','cooldown']){
  const {r,config:c}=fixture('official','claude')
  if(reason==='blocked')c.grant.blocking=['five_hour']
  if(reason==='notUsable')c.grant.usable_now=false
  if(reason==='expired')c.grant.ends_at='2025-01-01T00:00:00Z'
  if(reason==='cooldown')c.status.cooldown_until=expires
  await form(r).onAppear();assert.match(text(r),reason==='expired'?/已到期/:/暂不可用/);assert.equal(cardRows(r).length,0);assert.equal(c.dialogs.length,0)
 }
 for(const provider of ['openai','claude'])for(const twice of [false,true]){
  const {r,config:c}=fixture('official',provider),base=r.handler();let gets=0
  r.advance(1000)
  r.setHandler((u,o)=>{if(!u.endsWith('/oauth/token')&&(++gets===1||twice))return r.response(401);return base(u,o)})
  await form(r).onAppear();assert.equal(gets,2,text(r));assert.equal(r.calls.length,3);assert.ok(r.calls[1].u.endsWith('/oauth/token'))
  assert.equal(r.calls[0].u,r.calls[2].u);assert.equal(r.calls[2].o.method,'GET');assert.notEqual(r.calls[0].o.headers.Authorization,r.calls[2].o.headers.Authorization)
  if(twice)assert.match(text(r),/401/);else assert.ok(cardRows(r).length)
  assert.equal(c.posts.length,0);assert.equal(c.dialogs.length,0)
 }
 {
  // The optional Claude selector used by an ordinary quota refresh is also a read-only GET.
  const {r}=fixture('official','claude'),base=r.handler();let cards=0
  r.setHandler((u,o)=>{
   if(u.endsWith('/oauth/usage'))return r.response(200,{five_hour:{utilization:65}})
   if(u.includes('?cedar_ember')&&++cards===1)return r.response(401)
   return base(u,o)
  })
  await r.button().props.action();assert.equal(cards,2);assert.equal(r.calls.filter(x=>x.u.endsWith('/oauth/token')).length,1)
  assert.equal(r.store.get(r.cacheKey).accounts[1].resetCredits,2);assert.equal(r.calls.at(-1).o.headers.Authorization,'Bearer FIXTURE-ROTATED')
 }
 for(const provider of ['openai','claude']){
  const {r,config:c}=fixture('official',provider),base=r.handler();c.allow=true
  r.setHandler((u,o)=>o.method==='POST'?r.response(401):base(u,o))
  await form(r).onAppear();await use(r);assert.equal(r.calls.filter(x=>x.o.method==='POST').length,1);assert.match(text(r),/结果未确认/)
  assert.ok(!r.calls.some(x=>x.u.endsWith('/oauth/token')))
 }
 for(const source of ['official','parrot'])for(const fail of [false,true]){
  const {r,config:c}=fixture(source,'openai'),base=r.handler();c.allow=true
  r.setHandler((u,o)=>{
   if(!c.posts.length)return base(u,o)
   if(u.endsWith('/wham/usage'))return r.response(200,{rate_limit:{primary_window:{used_percent:0,limit_window_seconds:18000}},rate_limit_reset_credits:{available_count:1}})
   if(u.endsWith('/wham/rate-limit-reset-credits')||u.endsWith('/openai/reset-credits?refresh=true')){
    if(fail)return r.response(503)
    const card={status:'available',id:'other_card',expires_at:'2029-01-01T00:00:00Z'}
    return r.response(200,source==='official'?{available_count:1,credits:[card]}:{data:{source:'live',availableCount:1,cards:[{status:card.status,creditId:card.id,expiresAt:card.expires_at}]}})
   }
   return base(u,o)
  })
  await form(r).onAppear();await use(r);assert.equal(c.posts.length,1);assert.equal(r.counts().reloads,2);assert.match(text(r),/额度已重置/)
  assert.equal(r.store.get(r.cacheKey).accounts[1].resetCredits,1);assert.doesNotMatch(text(r),/2028-04-05/)
  if(fail){assert.match(text(r),/剩余卡片未同步/);assert.equal(cardRows(r).length,0)}
  else{assert.equal(cardRows(r).length,1);assert.match(text(r),/2029-01-01 08:00:00/)}
 }
 console.log('PASS 1.92: detached confirmations, overlapping visits and submitted claim isolation, cooldown merging, held and disabled cards, read-only 401 retry, 2->1 card sync and partial failure')
 console.log('PASS reset card UI: six read-only header refresh routes, zero/multiple, expiry order, failed reads, row selection & confirmation, same-expiry replacement blocked, one-shot and unknown result safeguards')
}
// Inventory has an independent clock: a newer card-only GET must survive an older
// batch or detail merge without making older quota windows look newly collected.
async function inventoryRaceCases(fixture){
 const claudeCards='ai_usage_claude_reset_cards_v1',subCards='ai_usage_sub2api_cards_v1'
 const row=r=>r.store.get(r.cacheKey).accounts.find(a=>a.id===r.id)
 const single=r=>r.kc.set(r.key,JSON.stringify([{...r.credential,expiresAt:r.context.Date.now()+86400000}]))
 const inspect=(r,confirm)=>r.api.inspectResetCards(row(r),r.props.source,r.api.accountScope(),r.api.accountIdentityRevision(r.id),()=>true,
   confirm?{card:row(r).resetExpiries[0],confirm}:undefined)
 const grants=n=>({eligible:true,grants:[{id:'one',resets_left:n}]})
 const usage=(n,p=50)=>({five_hour:{utilization:p},...(n==null?{}:{cedar_ember:grants(n)})})
 for(const source of ['parrot','sub2api']){
  const {r,config:c}=fixture(source,'claude'),sub=source==='sub2api',base=r.handler()
  const url=(sub?r.api.getSub2APIConfig():r.api.getConfig()).baseUrl
  const swap=(deployment,key)=>{
   if(sub)r.api.saveSub2APIConfig(deployment,key,'Asia/Shanghai')
   else{r.api.saveConfig(deployment,key);r.kc.set('parrot_session_credential','new-session')}
   r.store.set(r.cacheKey,clone(r.snapshot)) // same account ID in both deployment directories
  }
  r.setHandler((u,o)=>sub&&u.endsWith('/accounts/1')?r.response(200,{code:0,data:{id:1,platform:'anthropic',type:'oauth'}}):base(u,o))
  // Recreate the pre-upgrade profile and the exact legacy pending key, prior to any new inspection.
  const profileKey=`ai_usage_${source}_connection_v2`,profile=JSON.parse(r.kc.get(profileKey));delete profile.resetScopes;r.kc.set(profileKey,JSON.stringify(profile))
  const key='ai_usage_reset_pending_v1:'+JSON.stringify([source,r.api.accountScope(),r.id]),stamp=r.context.Date.now()
  r.store.set(key,stamp);swap(url,'rotated-fixture')
  assert.equal((await inspect(r)).pendingAt,stamp)
  let prompts=0;const confirm=async()=>{prompts++;return true}
  assert.match((await inspect(r,confirm)).message,/待核实/);assert.equal(prompts,0)
  swap('https://replacement.invalid','other-key');assert.equal((await inspect(r)).pendingAt,undefined)
  swap(url,'another-key');r.advance(120001);assert.equal((await inspect(r)).pendingAt,stamp)
  assert.ok(r.api.acknowledgeReset(r.id,source,r.api.accountScope(),0,stamp).success);assert.ok(!r.store.has(key))
  c.lost=true;await inspect(r,confirm);assert.equal(c.posts.length,1)
  swap(url,'rotated-again');assert.ok((await inspect(r)).pendingAt);await inspect(r,confirm)
  assert.equal(c.posts.length,1);assert.equal(prompts,1)
  assert.doesNotMatch(JSON.stringify([...r.store]),/replacement.invalid|fixture.invalid|rotated-again|other-key/)
 }
 for(const detail of [false,true]){
  const {r}=fixture('official','openai');single(r);const base=r.handler()
  r.setHandler((u,o)=>u.endsWith('/usage')?r.response(200,{rate_limit:{primary_window:{used_percent:17}},rate_limit_reset_credits:{available_count:1}}):base(u,o))
  const release=r.hold(),old=detail?r.api.refreshAccount(r.id,'official'):r.api.loadOfficialUsage();await r.flush()
  assert.equal((await inspect(r)).changed,true);const stamp=row(r).cardVersion
  r.advance(1);assert.equal((await inspect(r)).changed,false);assert.ok(row(r).cardVersion>stamp)
  release();await old;assert.equal(row(r).resetCredits,2);assert.equal(row(r).fiveHour.remainingPercent,83)
 }
 for(const detail of [false,true]){
  const {r}=fixture('sub2api','claude');r.api.clearConfig();const base=r.handler()
  let release,first=true
  r.setHandler((u,o)=>{
   if(u.includes('/accounts?lite'))return r.response(200,{code:0,data:{items:[{id:1,platform:'anthropic',type:'oauth'}],pages:1}})
   if(first&&u.endsWith('/claude/reset-credits')){first=false;return new Promise(done=>release=()=>done(r.response(200,{code:0,data:{available_count:8}})))}
   return base(u,o)
  })
  const old=detail?r.api.refreshAccount(r.id,'sub2api'):r.api.loadUsage();await r.flush();assert.ok(release)
  assert.equal((await inspect(r)).changed,true);r.advance(50);release();await old
  assert.equal(row(r).resetCredits,2);assert.equal(r.store.get(subCards)[r.id].count,2)
  await r.api.refreshAccount(r.id,'sub2api');assert.equal(row(r).resetCredits,2)
 }
 for(const selectorFails of [false,true]){
  const {r,config:c}=fixture('official','claude');single(r);await inspect(r);const base=r.handler();let release,first=true
  r.setHandler((u,o)=>{
   if(u.endsWith('/usage')){
    if(first){first=false;return new Promise(done=>release=()=>done(r.response(200,usage(2))))}
    return r.response(200,usage(!selectorFails&&c.posts.length===1?1:null))
   }
   return c.posts.length&&u.includes('?cedar_ember')?r.response(503):base(u,o)
  })
  const old=r.api.loadOfficialUsage();await r.flush();assert.ok(release)
  const result=await inspect(r,async()=>true);assert.ok(result.success&&result.changed);assert.equal(c.posts.length,1)
  if(selectorFails)assert.match(result.message,/剩余卡片未同步/)
  const count=selectorFails?null:1;assert.equal(row(r).resetCredits,count)
  release();await old;assert.equal(r.store.get(claudeCards)[r.id].count,count);assert.equal(row(r).resetCredits,count)
  r.setHandler(u=>u.endsWith('/usage')?r.response(200,usage(null)):r.response(503))
  await r.api.loadOfficialUsage();assert.equal(row(r).resetCredits,count);assert.equal(c.posts.length,1)
 }
 console.log('PASS inventory versions: pending across rotation and upgrade, distinct deployments, no-op inventory, Codex and Sub2API late batch/detail, Claude post-claim clear and partial sync')
 for(const status of [200,429]){
  const r=runtime('official','claude');single(r);r.setHandler(()=>r.response(status,usage(8)))
  const release=r.hold(),job=r.api.loadOfficialUsage();await r.flush();r.api.logoutOfficial(r.id);release();await job
  for(const key of [claudeCards,'ai_usage_claude_usage_cooldown_v1'])assert.equal(r.store.get(key)?.[r.id],undefined)
 }
 {
  const r=runtime('official','claude');single(r);let requests=0,release
  r.setHandler(u=>u.endsWith('/oauth/token')?r.response(200,{access_token:'new',refresh_token:'new',expires_in:7200}):
   u.endsWith('/profile')?r.response(200,{account:{uuid:'target'},organization:{uuid:'org'}}):
   ++requests===1?new Promise(done=>release=()=>done(r.response(200,usage(8,90)))):r.response(200,usage(2,10)))
  const old=r.api.loadOfficialUsage();await r.flush();assert.ok(release);r.api.logoutOfficial(r.id)
  await r.api.finishClaudeLogin({code:'x',state:'x',verifier:'x',redirect:'x',expiresAt:r.context.Date.now()+60000,manual:false,consumed:false,cancelled:false,server:null,timer:null,progress:''})
  const fresh=r.api.loadOfficialUsage();await r.flush();assert.equal(requests,2);release();await Promise.all([old,fresh])
  assert.equal(row(r).fiveHour.remainingPercent,90);assert.equal(row(r).resetCredits,2);assert.equal(r.store.get(claudeCards)[r.id].count,2)
 }
 for(const provider of ['openai','claude']){
  const {r}=fixture('official',provider);single(r);await inspect(r);const at=row(r).resetCardsAt,claude=provider==='claude'
  r.advance(3600001);let selectors=0,status=claude?200:503
  r.setHandler(u=>{
   if(u.endsWith('/usage'))return r.response(200,claude?usage(null,65):{rate_limit:{primary_window:{used_percent:65}}})
   selectors++;return r.response(status,{})
  })
  const detail=await r.api.refreshAccount(r.id,'official');assert.match(detail.error,/重置卡/)
  assert.equal(row(r).fiveHour.remainingPercent,35);assert.equal(row(r).resetCredits,2);assert.ok(row(r).resetCardCached)
  await r.api.loadOfficialUsage();assert.equal(selectors,2);assert.equal(row(r).resetCardsAt,at);assert.equal(row(r).resetCredits,2)
  if(claude)assert.equal(r.store.get(claudeCards)[r.id].at,at)
  r.advance(3599999);assert.equal(r.api.officialCached().accounts[0].resetCredits,null)
  await r.api.loadOfficialUsage();assert.equal(row(r).resetCredits,null)
  status=403;const fresh=provider==='openai'?{rate_limit_reset_credits:{available_count:2}}:usage(2)
  const failed=r.handler();r.setHandler(()=>r.response(200,fresh));await r.api.loadOfficialUsage();assert.equal(row(r).resetCredits,2)
  r.advance(3600001);r.setHandler(failed);await r.api.loadOfficialUsage();assert.equal(row(r).resetCredits,null);assert.ok(!row(r).resetCardCached)
  if(claude)assert.equal(r.store.get(claudeCards)[r.id].count,null)
 }
 {
  const r=runtime('official','claude');single(r);const before=r.snapshot.fetchedAt
  for(const bad of [{},{five_hour:{}},{error:'failure',seven_day:null}]){
   r.setHandler(()=>r.response(200,bad));const full=await r.api.loadOfficialUsage();assert.ok(full.stale&&full.error)
   assert.equal(full.data.fetchedAt,before);assert.equal(row(r).fiveHour.remainingPercent,75)
   const detail=await r.api.refreshAccount(r.id,'official');assert.ok(!detail.account&&detail.error)
  }
  r.setHandler(()=>r.response(200,{five_hour:null,seven_day:null,cedar_ember:grants(0)}))
  const result=await r.api.loadOfficialUsage();assert.ok(!result.stale);assert.equal(row(r).resetCredits,0);assert.equal(row(r).fiveHour.remainingPercent,null)
 }
 console.log('PASS Claude logout/late 200 and 429, same identity re-login, malformed and explicit empty windows; official transient inventories bounded and marked; denial removes old inventory')
}
async function codexDiagnosticCases(){
 const r=runtime('official','openai'),main=(seconds,used)=>({limit_window_seconds:seconds,used_percent:used}),
  extra={limit_name:'SECRET-LABEL',metered_feature:'SECRET-ID',rate_limit:{primary_window:main(900,42),secondary_window:main(604800,0)}}
 // Isolate upstream diagnostics from optional manager forecasts.
 r.api.clearConfig()
 const cached=()=>r.store.get(r.cacheKey).accounts[1]
 async function refresh(raw){
  const n=r.calls.length
  r.setHandler(()=>r.response(200,{access_token:'SECRET-ACCESS',error:'SECRET-ERROR',rate_limit_reset_credits:{available_count:0},...raw}))
  await r.button().props.action()
  assert.equal(r.calls.length,n+1);assert.ok(r.calls[n].u.endsWith('/wham/usage'))
  assert.equal(r.calls[n].o.headers['ChatGPT-Account-ID'],'target')
  assert.deepEqual(r.store.get(r.cacheKey).accounts[0],r.other)
  assert.doesNotMatch(JSON.stringify([...r.store]) + text(r),/SECRET/)
  return text(r)
 }
 assert.doesNotMatch(text(r),/额度诊断/)
 let screen=await refresh({plan_type:'prolite',rate_limit:null,additional_rate_limits:[extra]})
 assert.match(screen,/额度诊断/);assert.match(screen,/接口套餐 prolite/);assert.match(screen,/接口未返回主额度/)
 assert.match(screen,/额外额度 1 · 主窗口 15 分钟 · 已用 42%/);assert.match(screen,/额外额度 1 · 次窗口 7 天 · 已用 0%/)
 assert.equal(cached().fiveHour.remainingPercent,null);assert.equal(cached().sevenDay.remainingPercent,null)
 const last=clone(cached().codexDiagnostic);assert.equal(last.at,1800000000000)
 r.advance(60000);r.fail(true);await r.button().props.action();assert.match(text(r),/失败/);assert.deepEqual(cached().codexDiagnostic,last);r.fail(false)
 screen=await refresh({plan_type:'promax',rate_limit:{primary_window:main(2592000,53),secondary_window:main(7200,10)}})
 assert.match(screen,/接口套餐 promax/);assert.match(screen,/周期不匹配/);assert.match(screen,/主额度 · 主窗口 30 天 · 已用 53%/)
 assert.match(screen,/主额度 · 次窗口 2 小时 · 已用 10%/);assert.doesNotMatch(screen,/额外额度/)
 screen=await refresh({plan_type:'SECRET-PLAN',rate_limit:{primary_window:main(18000,'SECRET-USED'),secondary_window:main('SECRET-WINDOW',null)}})
 assert.match(screen,/接口套餐 未识别/);assert.match(screen,/未能解析出有效的已用比例/);assert.match(screen,/5 小时 · 已用比例为文本/);assert.match(screen,/周期为文本 · 未提供已用比例/)
 screen=await refresh({rate_limit:{},additional_rate_limits:Array(15).fill(extra)})
 assert.match(screen,/接口套餐 未提供/);assert.match(screen,/主额度未提供主窗口或次窗口/);assert.match(screen,/共 15 组/);assert.equal(cached().codexDiagnostic.windows.length,24)
 // Pro Lite: a valid weekly primary followed by a null secondary must survive the detail cache merge.
 const weekly={...main(604800,2),reset_at:1800200000}
 screen=await refresh({plan_type:'prolite',rate_limit:{primary_window:weekly,secondary_window:null}})
 assert.equal(cached().fiveHour.remainingPercent,null);assert.equal(cached().sevenDay.remainingPercent,98)
 assert.equal(cached().sevenDay.resetsAt,new Date(weekly.reset_at*1000).toISOString())
 assert.doesNotMatch(screen,/5 h/);assert.match(screen,/7 d 剩余额度 98% 2d 7h 32m/);assert.doesNotMatch(screen,/已用额度|重置时间/)
 const claude=runtime('official','claude')
 claude.setHandler(()=>claude.response(200,{five_hour:null,seven_day:{utilization:30},cedar_ember:{eligible:true,grants:[]}}))
 await claude.button().props.action();assert.doesNotMatch(text(claude),/5 h/);assert.match(text(claude),/7 d 剩余额度 70%/)
 claude.setHandler(()=>claude.response(200,{five_hour:{utilization:100},seven_day:{utilization:30},cedar_ember:{eligible:true,grants:[]}}))
 await claude.button().props.action();assert.match(text(claude),/5 h 剩余额度 0%/);assert.match(text(claude),/7 d 剩余额度 70%/)
 assert.doesNotMatch(screen,/额度诊断/);assert.ok(!('codexDiagnostic' in cached()))
 for(const plan_type of ['pro','prolite','promax']){
  screen=await refresh({plan_type,rate_limit:{secondary_window:main(18000,100)},additional_rate_limits:[extra]})
  assert.match(screen,/剩余额度 0%/);assert.doesNotMatch(screen,/额度诊断|额外额度/);assert.ok(!('codexDiagnostic' in cached()))
 }
 console.log('PASS 1.94 Codex diagnosis: missing, custom, malformed and extra windows, plan whitelist, no raw strings, offline error retention, recovered zero and no new requests')
}
async function planCases(){
 for(const source of ['official','parrot','sub2api']){
  const r=runtime(source,'openai'),base=r.handler();let plan='prolite'
  r.setHandler(async(u,o)=>{
   const raw=await (await base(u,o)).json()
   if(source==='official')raw.plan_type=plan
   if(source==='parrot')raw.data.planType=plan
   if(source==='sub2api'&&u.endsWith('/quota'))raw.data.plan_type=plan
   return r.response(200,raw)
  })
  const input=()=>r.render().find(n=>n?.type==='TextField').props
  const cached=()=>r.store.get(r.cacheKey).accounts[1]
  await r.button().props.action();assert.equal(cached().planName,'Pro 100');assert.equal(input().value,'alias');assert.equal(input().prompt,'Pro 100')
  plan='team';await r.button().props.action();assert.equal(input().prompt,'Business');assert.equal(input().value,'alias')
  const n=r.calls.length;input().onChanged('   ');await r.render().find(n=>n?.type==='Button'&&n.props.title==='保存').props.action()
  assert.equal(r.api.getWidgetName(r.id,source),'');assert.equal(cached().planName,'Business');assert.equal(cached().name,r.old.name);assert.equal(r.calls.length,n)
  assert.deepEqual(r.store.get(r.cacheKey).accounts[0],r.other)
 }
 for(const [provider,fields,expected] of [
  ['openai',{plan:{label:'Business'}},'Business'],['openai',{planType:'business',plan:{label:'Business'}},'Enterprise'],
  ['openai',{plan:{label:'Pro 200'}},'Pro 200'],['openai',{plan:{label:'Pro 500'}},'Pro 500'],
  ['claude',{plan:{label:'claude_max (Max 20x)'}},'Ultra'],['claude',{plan:{label:'claude_max (Max 5x)'}},'Max'],
  ['claude',{plan:{label:'claude_team (Max 20x)'}},'Team'],['antigravity',{plan:{tier:'g1-ultra-tier'}},'Google AI Ultra']]){
  const r=runtime('parrot',provider)
  r.setHandler(()=>r.response(200,{data:{...fields,usageWindows:[]}}));await r.button().props.action()
  assert.equal(r.render().find(n=>n?.type==='TextField').props.prompt,expected);assert.equal(r.calls.length,1)
 }
 console.log('PASS plan refresh: three sources, real input override survives plan change, blank save returns to latest plan without network')
}
async function forecastCases(){
 const now=1800000000000,iso=t=>new Date(t).toISOString(),five=iso(now+3600000),week=iso(now+604800000-5100000)
 const stats={promptTokens:92300000,cacheReadTokens:92000000,cacheCreationTokens:0,inputTokens:300000,outputTokens:78900,costTicks:827640000000,averageTokensPerSecond:33.9}
 const windows=[{name:'fiveHour',usedPercent:20,remainingPercent:80,resetsAt:five},{name:'sevenDay',usedPercent:8,remainingPercent:92,resetsAt:week}]
 const card={windowStats:{fiveHour:{stats:{...stats,promptTokens:10000,cacheReadTokens:5000,outputTokens:500,costTicks:0}},sevenDay:{since:iso(now-5100000),stats}},
  usageSections:[{id:'windows',items:windows.map((w,i)=>({...w,label:i?'7 天':'5 小时'}))}],weeklyProjection:{tokens:1154736250,costTicks:10345500000000}}
 const usage={five_hour:{utilization:20,resets_at:five,window_stats:{tokens:4200,cost:0.36}},seven_day:{utilization:8,resets_at:week,window_stats:{tokens:92378900,cost:82.764,user_cost:999}}}
 const official={rate_limit:{primary_window:{limit_window_seconds:604800,used_percent:8,reset_at:Date.parse(week)/1000}},rate_limit_reset_credits:{available_count:0}}
 const bar=r=>r.meta(r.api.managementAccounts().find(a=>a.id===r.id))
 const sample='周额度预估 1.2B · $1,034.55'
 const parrotDetails=r=>{
  assert.ok(bar(r).includes(sample),bar(r));assert.ok(text(r).includes(sample),text(r))
  assert.doesNotMatch(bar(r),/缓存 |t\/s|↑|↓/)
  for(const field of ['输入 92.3M','输出 78.9K','缓存 92.0M','缓存率 99.7%','速度 33.9 t/s','$82.76'])assert.ok(text(r).includes(field),text(r))
 }
 {
  const r=runtime('parrot','claude');r.api.saveStatisticsSource('sub2api')
  const detail={...clone(card),usageWindows:clone(windows),localStats:{promptTokens:999999999},resetCreditCount:0}
  r.setHandler(()=>r.response(200,{data:detail}));await r.button().props.action();assert.equal(r.calls.length,1);parrotDetails(r)
  assert.doesNotMatch(bar(r)+text(r),/5h 额度预测|52.5K|输入 10.0K|\$0.00/);assert.match(text(r),/5 h 剩余额度 80%/)
  detail.usageWindows[0].usedPercent=0;detail.usageWindows[0].remainingPercent=100;detail.windowStats.sevenDay.statsLoading=true
  await r.button().props.action();assert.doesNotMatch(text(r)+bar(r),/周额度预估|额度预测/)
  detail.windowStats.sevenDay.statsLoading=false;detail.windowStats.sevenDay.since=iso(now-4000000)
  await r.button().props.action();assert.doesNotMatch(text(r)+bar(r),/周额度预估|额度预测/)
 }
 // The directory may have a cached card from the first few requests, even
 // with statsLoading=false and a valid weeklyProjection. Only detail is authoritative.
 {
  const r=runtime('official','openai');r.api.saveStatisticsSource('parrot')
  const row={provider:'openai',accountId:'openai:remote',identity:r.old.name,card:clone(card)}
  const quota=clone(official);quota.rate_limit.primary_window.used_percent=16
  const oldStats={promptTokens:1200000,outputTokens:3000,cacheReadTokens:1100000,costTicks:12000000000,averageTokensPerSecond:31}
  Object.assign(row.card.windowStats.sevenDay,{stats:oldStats,statsLoading:false})
  Object.assign(row.card.usageSections[0].items[1],{usedPercent:15,remainingPercent:85})
  row.card.weeklyProjection={tokens:8020000,costTicks:80000000000}
  const detail={account:clone(row)}
  detail.account.card.windowStats.sevenDay.stats={promptTokens:18000000,outputTokens:45000,cacheReadTokens:17100000,costTicks:180000000000,averageTokensPerSecond:51.5}
  detail.account.card.weeklyProjection={tokens:120300000,costTicks:1200000000000}
  r.setHandler(u=>u.endsWith('/wham/usage')?r.response(200,quota):u.includes('pageSize=50')?r.response(200,{data:{items:[row]}}):
   u.endsWith('/oauth/accounts/openai%3Aremote')?r.response(200,{data:detail}):r.response(404))
  await r.button().props.action()
  const expected='周额度预估 120.3M · $120.00'
  assert.doesNotMatch(bar(r),/\$18\.00/);assert.doesNotMatch(text(r),/\$120\.00 \|/)
  assert.ok(bar(r).includes(expected),bar(r))
  for(const field of [expected,'剩余额度 84%','输入 18.0M','输出 45.0K','缓存 17.1M','缓存率 95.0%','速度 51.5 t/s','等值费用 $18.00'])assert.ok(text(r).includes(field),text(r))
  assert.doesNotMatch(text(r),/7\.5M|\$7\.50|\$1\.20/)
  delete detail.account.card.weeklyProjection
  await r.button().props.action();assert.ok(bar(r).includes(expected),'use detail percentage, not official, for fallback')
  detail.account.card.usageSections[0].items[1].usedPercent=0
  await r.button().props.action();assert.doesNotMatch(text(r),/周额度预估/)
  detail.account.card.usageSections[0].items[1].usedPercent=15
  detail.account.accountId='other'
  await r.button().props.action();assert.doesNotMatch(text(r),/周额度预估/)
  detail.account.accountId=row.accountId;detail.account.identity='other@example.test'
  await r.button().props.action();assert.doesNotMatch(text(r),/周额度预估/)
  detail.account.identity=row.identity;detail.account.card.windowStats.sevenDay.statsLoading=true
  await r.button().props.action();assert.doesNotMatch(text(r),/周额度预估/)
 }
 for(const backend of ['parrot','sub2api']){
  const r=runtime('official','openai');r.api.saveStatisticsSource(backend)
  const row=backend==='parrot'?{provider:'openai',accountId:'openai:remote',identity:'TARGET@example.test',card:clone(card)}:{platform:'openai',type:'oauth',id:71,credentials:{email:r.old.name,access_token:'SECRET-NO-CACHE'}}
  let items=[row],fail=false,remote=clone(usage)
  r.setHandler((u,o)=>{
   if(u.endsWith('/wham/usage'))return r.response(200,official)
   if(fail)return r.response(503)
   if(u.includes('pageSize=50'))return r.response(200,{data:{items}})
   if(u.endsWith('/oauth/accounts/openai%3Aremote'))return r.response(200,{data:{account:row}})
   if(u.includes('lite=true'))return r.response(200,{code:0,data:{items,pages:1}})
   if(u.endsWith('/accounts/71/usage'))return r.response(200,{code:0,data:remote})
   throw Error('unmatched URL')
  })
  await r.button().props.action();assert.ok(bar(r).includes(sample),bar(r));assert.doesNotMatch(text(r)+bar(r),/5h 额度预测/)
  assert.equal(r.calls.length,3);assert.doesNotMatch(JSON.stringify([...r.store]),/SECRET-NO-CACHE/)
  assert.doesNotMatch(JSON.stringify(r.calls.slice(1)),/target@|Bearer fixture\.|ChatGPT-Account-ID|FIXTURE-TARGET|FIXTURE-REFRESH/)
  if(backend==='parrot')parrotDetails(r);else{assert.match(text(r),/已用 Token 92\.4M/);assert.doesNotMatch(text(r),/999\.00|速度 |输入 |输出 /)}
  const a=r.api.cachedAccounts().find(a=>a.id===r.id);assert.equal(r.api.quotaForecast({...a,sevenDay:{...a.sevenDay,usedPercent:9,remainingPercent:91}}),undefined)
  r.api.saveStatisticsSource(backend==='parrot'?'sub2api':'parrot');assert.doesNotMatch(bar(r),/周额度预估|额度预测/);r.api.saveStatisticsSource(backend)
  items=[row,{...row,accountId:'openai:other',id:72}];const n=r.calls.length;await r.button().props.action();assert.equal(r.calls.length,n+2);assert.doesNotMatch(text(r)+bar(r),/周额度预估|额度预测/)
  items=[row];if(backend==='parrot'){row.card.usageSections[0].items[1].resetsAt=five;row.card.windowStats.sevenDay.since=iso(now-6000000)}else remote.seven_day.resets_at=five
  await r.button().props.action();assert.doesNotMatch(text(r)+bar(r),/周额度预估|额度预测/)
  fail=true;await r.button().props.action();assert.match(text(r),/剩余额度 92%/);assert.doesNotMatch(text(r),/周额度预估|额度预测|读取失败/)
 }
 for(const provider of ['openai','claude']){
  const r=runtime('sub2api',provider),base=r.handler();r.setHandler((u,o)=>u.endsWith('/1/usage')?r.response(200,{code:0,data:usage}):u.endsWith('/1/quota')?r.response(200,{code:0,data:official}):base(u,o))
  await r.button().props.action();assert.ok(text(r).includes(sample),text(r));assert.ok(bar(r).includes(sample));assert.equal(r.calls.filter(x=>x.u.endsWith('/1/usage')).length,1)
  if(provider==='claude')assert.doesNotMatch(bar(r)+text(r),/5h 额度预测|21.0K|已用 Token 4.2K/)
  r.advance(604800000);assert.doesNotMatch(bar(r)+text(r),/周额度预估|额度预测/)
 }
 // Full app refresh: one directory, same mailbox across providers, no alias matching,
 // a differing upstream percentage does not replace the matched Parrot projection.
 {
  const r=runtime('official','openai'),a={...r.old,sevenDay:{...windows[1],usedPercent:16,remainingPercent:84},fiveHour:{...windows[0]}}
  r.store.get(r.cacheKey).accounts[1]=a
  const items=[{accountId:'wrong',provider:'claude',identity:a.name,card},{accountId:'x',identity:'DIFFERENT@example.test',provider:'openai',displayName:a.name,card},{accountId:'right',identity:a.name,provider:'openai',card}]
  r.setHandler(u=>r.response(200,{data:u.endsWith('/oauth/accounts/right')?{account:items[2]}:{items}}))
  await r.api.refreshAppForecasts([{...a,sevenDay:{usedPercent:0,remainingPercent:100,resetsAt:week}}],'official',()=>true)
  assert.equal(r.calls.length,0,'5h alone must not trigger forecast queries')
  await r.api.refreshAppForecasts([a,r.other],'official',()=>true)
  assert.equal(r.calls.length,2);assert.doesNotMatch(bar(r),/5h 额度预测/);assert.ok(bar(r).includes(sample),bar(r))
  const release=r.hold(),pending=r.api.refreshAppForecasts([a],'official',()=>true)
  r.api.saveConfig('https://new.fixture.invalid','other');release();await pending
  assert.doesNotMatch(bar(r),/周额度预估|额度预测/);assert.ok(!r.store.has('ai_usage_forecast_official_v1'))
 }
 {
  const r=runtime('official','antigravity'),names=['Gemini Models','Claude and GPT models']
  const a={...r.old,antigravity:{groups:names.map((name,i)=>({name,buckets:[{window:'weekly',remainingPercent:i?96:92,resetsAt:week}]}))}}
  const agCard={weeklyProjection:{tokens:9876543210},usageSections:names.map((title,i)=>({id:`antigravityGroup${i}`,title,items:[{...windows[1],label:'7 天',local:stats}]}))}
  r.store.get(r.cacheKey).accounts[1]=a
  const account={accountId:'ag',provider:'antigravity',identity:a.name,card:agCard}
  r.setHandler(u=>r.response(200,{data:u.endsWith('/oauth/accounts/ag')?{account}:{items:[account]}}))
  await r.api.refreshAppForecasts([r.api.projectAntigravityAccount(a,'official')],'official',()=>true)
  assert.ok(bar(r).includes(sample),bar(r));r.api.saveAntigravityMode(a.id,'claude_gpt','official');assert.doesNotMatch(bar(r),/周额度预估|额度预测/)
 }
 console.log('PASS 2.02: account bar and detail, screenshot amounts, Parrot and Sub2API native + official lookup, no duplicate accounts, rollover, missing stats or credential copies')
}
async function main(){
 await forecastCases()
 await planCases()
 await codexDiagnosticCases()
 await resetCardCases()
 const matrix=[['official','openai'],['official','claude'],['official','antigravity'],['official','deepseek','api'],['official','deepseek','web'],['official','workbuddy'],['parrot','openai'],['parrot','claude'],['parrot','antigravity'],['parrot','workbuddy'],['sub2api','openai'],['sub2api','claude'],['sub2api','claude','setup-token'],['sub2api','deepseek'],['sub2api','antigravity']]
 for(const args of matrix){const r=runtime(...args);const cards=args[0]==='sub2api'?'ai_usage_sub2api_cards_v1':'ai_usage_claude_reset_cards_v1';r.store.set(cards,{[r.other.id]:{count:99,at:1800000000000}});await successful(r);assert.equal(r.store.get(cards)[r.other.id].count,99);const count=r.calls.length;assert.equal(count,args[0]==='sub2api'?(args[1]==='claude'&&args[2]!=='setup-token'?3:2):args[0]==='official'&&['antigravity','workbuddy'].includes(args[1])||args[2]==='web'?2:1);console.log('PASS detail Button '+args.join('/')+': '+count+' target-only requests, seven widget reload entries zero extra requests, immediate detail update and untouched other account/statistics/preferences')}
 {
  const r=runtime('parrot','deepseek'),before=clone(r.store.get(r.cacheKey));await r.button().props.action();assert.equal(r.calls.length,0);assert.deepEqual(r.store.get(r.cacheKey),before);assert.ok(text(r).includes('无法安全单账号刷新'));assert.equal(r.counts().reloads,0)
 }
 for(const args of matrix){const r=runtime(...args),before=clone(r.store.get(r.cacheKey));r.fail(true);await r.button().props.action();assert.deepEqual(r.store.get(r.cacheKey),before);assert.equal(r.counts().reloads,0);assert.ok(/失败|HTTP/.test(text(r)));assert.ok(!text(r).includes('SECRET'));assert.equal(r.button().props.disabled,false)}
 {
  const r=runtime('official','openai'),release=r.hold(),b=r.button(),pending=b.props.action();await r.flush();assert.equal(r.button().props.disabled,true);await b.props.action();assert.equal(r.calls.length,1)
  const current=r.store.get(r.cacheKey);current.accounts[0].resetCredits=99;current.today.requests=42;r.store.set(r.cacheKey,current)
  release();await pending;assert.equal(r.store.get(r.cacheKey).accounts[0].resetCredits,99);assert.equal(r.store.get(r.cacheKey).today.requests,42);assert.equal(r.calls.length,1)
 }
 for(const source of ['official','parrot','sub2api'])for(const change of ['source','deployment','credential','logout','unmount']){
  if(source!=='official'&&['credential','logout'].includes(change)||source==='official'&&change==='deployment')continue
  const r=runtime(source,'openai'),release=r.hold(),pending=r.button().props.action();await r.flush()
  if(change==='source'){r.api.saveSource(source==='official'?'parrot':'official');r.api.saveSource(source)}
  if(change==='deployment'){if(source==='parrot'){r.api.saveConfig('https://new.fixture.invalid','NEW');r.api.saveConfig('https://parrot.fixture.invalid','FIXTURE-MGMT')}else{r.api.saveSub2APIConfig('https://new.fixture.invalid','NEW','Asia/Shanghai');r.api.saveSub2APIConfig('https://sub.fixture.invalid','FIXTURE-ADMIN','Asia/Shanghai')}}
  if(change==='credential'){const rows=JSON.parse(r.kc.get(r.key));rows[0].access='NEW-FIXTURE';r.kc.set(r.key,JSON.stringify(rows))}
  if(change==='logout')r.api.logoutOfficial(r.id)
  if(change==='unmount')r.unmount()
  const expected=clone(r.store.get(r.cacheKey)??null);release();await pending;assert.deepEqual(r.store.get(r.cacheKey)??null,expected,source+'/'+change);assert.equal(r.counts().reloads,0)
 }
 {
  const r=runtime('official','antigravity'),release=r.hold(),pending=r.button().props.action();await r.flush()
  const picker=r.render().find(n=>n?.type==='Picker'&&n.props.title==='显示额度');await picker.props.onChanged('gemini');assert.equal(r.calls.length,1,'mode change does not fetch');release();await pending
  assert.equal(r.api.getAntigravityMode(r.id,'official'),'gemini');assert.ok(text(r).includes('剩余额度 100%'));assert.equal(r.store.get(r.cacheKey).accounts.find(a=>a.id===r.id).antigravity.groups[2].buckets[0].remainingPercent,88.76151)
 }
 {
  const r=runtime('parrot','openai'),release=r.hold(),pending=r.button().props.action();await r.flush();r.render().find(n=>n?.type==='TextField').props.onChanged(' New Alias ')
  await r.render().find(n=>n?.type==='Button'&&n.props.title==='保存').props.action();assert.equal(r.calls.length,1,'alias sync does not fetch');release();await pending;assert.equal(r.api.getWidgetName(r.id,'parrot'),'New Alias');assert.equal(r.counts().dismissed,1)
 }
 for(const provider of ['openai','claude','antigravity','workbuddy']){
  const r=runtime('official',provider),rows=JSON.parse(r.kc.get(r.key));rows[0].expiresAt=1;r.kc.set(r.key,JSON.stringify(rows));await successful(r);assert.equal(r.calls.filter(c=>c.u.endsWith('/oauth/token')||c.u==='https://oauth2.googleapis.com/token'||c.u.endsWith('/auth/token/refresh')).length,1);assert.equal(JSON.parse(r.kc.get(r.key))[1].refresh,'FIXTURE-OTHER-REFRESH')
 }
 for(const provider of ['openai','claude','antigravity','deepseek','workbuddy'])for(const change of ['credential','logout-aba']){
  const r=runtime('official',provider),release=r.hold(),pending=r.button().props.action();await r.flush()
  if(change==='credential'){const rows=JSON.parse(r.kc.get(r.key));rows[0][provider==='deepseek'?'token':'access']='CHANGED-FIXTURE';r.kc.set(r.key,JSON.stringify(rows))}
  else {const rows=r.kc.get(r.key);r.api.logoutOfficial(r.id);r.kc.set(r.key,rows)}
  const expected=clone(r.store.get(r.cacheKey));release();await pending;assert.deepEqual(r.store.get(r.cacheKey),expected,provider+'/'+change);assert.equal(r.counts().reloads,0)
 }
 for(const provider of ['openai','claude','antigravity','workbuddy']){
  const r=runtime('official',provider),base=r.handler();let denied=false
  r.setHandler((u,o)=>{const usage=provider==='openai'?u.endsWith('/wham/usage'):provider==='claude'?u.endsWith('/api/oauth/usage'):provider==='antigravity'?u.endsWith(':loadCodeAssist'):u.endsWith('/get-user-resource');if(usage&&!denied){denied=true;return r.response(401)}return base(u,o)})
  await successful(r);assert.equal(r.calls.filter(c=>c.u.endsWith('/oauth/token')||c.u==='https://oauth2.googleapis.com/token'||c.u.endsWith('/auth/token/refresh')).length,1)
 }
 {
  const r=runtime('parrot','openai'),base=r.handler();let denied=false
  r.setHandler((u,o)=>{if(u.endsWith('/auth/sessions')){assert.equal(JSON.parse(o.body).managementKey,'FIXTURE-MGMT');return r.response(201,{data:{credential:'FIXTURE-NEW-SESSION'}})}if(!denied){denied=true;return r.response(401)}return base(u,o)})
  await successful(r);assert.equal(r.calls.length,3)
 }
 for(const provider of ['openai','claude'])for(const fail of ['false','throw']){
  const r=runtime('official',provider),rows=JSON.parse(r.kc.get(r.key));rows[0].expiresAt=1;r.kc.set(r.key,JSON.stringify(rows));r.saveFailure(fail)
  const before=clone(r.store.get(r.cacheKey));for(let n=0;n<2;n++){await r.button().props.action();assert.ok(text(r).includes('保存失败'));assert.ok(!text(r).includes('SECRET'));assert.deepEqual(r.store.get(r.cacheKey),before)}
  assert.equal(r.calls.length,1,'retry saves candidate without replaying old refresh token');r.saveFailure('');await successful(r);assert.equal(r.calls.length,2,'save recovery followed by one target usage')
 }
 {
  const r=runtime('official','deepseek','web'),base=r.handler();await successful(r);const old=r.store.get(r.cacheKey).accounts.find(a=>a.id===r.id).balance.money[0].weekCost
  r.setHandler((u,o)=>u.includes('/usage/by_api_key/cost?')?r.response(503):base(u,o));await r.button().props.action();assert.equal(r.store.get(r.cacheKey).accounts.find(a=>a.id===r.id).balance.money[0].weekCost,old);assert.ok(text(r).includes('读取失败'))
 }
 {
  const r=runtime('official','antigravity'),base=r.handler()
  r.setHandler((u,o)=>u.endsWith(':loadCodeAssist')?r.response(200,{paidTier:{name:'NoProjectTier',availableCredits:[{creditType:'GOOGLE_ONE_AI',creditAmount:5}]}}):base(u,o))
  await r.button().props.action()
  const savedAcc=r.store.get(r.cacheKey).accounts.find(a=>a.id===r.id)
  assert.equal(savedAcc.antigravity.tier,'NoProjectTier');assert.equal(savedAcc.antigravity.creditAmount,5)
  assert.ok(savedAcc.antigravity.groups.length>0);assert.ok(text(r).includes('未返回 project'))
 }
 {
  const r=runtime('official','claude'),base=r.handler();r.setHandler((u,o)=>u.endsWith('/api/oauth/usage')?{status:429,headers:{get:()=> '60'},json:async()=>({})}:base(u,o));await r.button().props.action();const count=r.calls.length;await r.button().props.action();assert.equal(r.calls.length,count);assert.ok(text(r).includes('冷却'));assert.equal(r.counts().reloads,0)
 }
 {
  const r=runtime('official','openai');await r.button().props.action();const count=r.calls.length;r.api.clearSub2APIConfig();r.api.clearConfig();r.setHandler(u=>{assert.ok(u.endsWith('/wham/usage'));return r.response(200,{rate_limit_reset_credits:{available_count:8}})});const full=await r.api.loadUsage();assert.ok(full.data&&!full.stale);assert.equal(r.calls.length,count+2,'explicit whole refresh reads both accounts despite local projection');r.advance(61*60000);await r.widget.runWidget();assert.equal(r.calls.length,count+4,'scheduled widget resumes both requests after local-only projection deadline')
 }
 console.log('PASS target failure preserves old cache; synchronous duplicate-click guard; source/deployment ABA, credentials/logout/unmount discard late writes; concurrent other-account/stat/alias/mode merge; provider renewal and Claude backoff; explicit/scheduled whole refresh not swallowed')
}
require('./finish')(main())
