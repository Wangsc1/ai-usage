const modern = require('./modern-foreach.js')
// Offline execution of the production TS/TSX. All tokens, cookies and accounts are synthetic fixtures.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict')
const ts=require(process.env.TYPESCRIPT_PATH||'typescript'),root=path.resolve(__dirname,'..')
let now=1800000000000,loadedURL,handler,failSave=false,calls=[],timers=new Map(),seq=1,states=[],hook=0,effects=[],browserClosed=0,disposed=0,closeBrowser
const kc=new Map(),store=new Map(),modules={}
class Clock extends Date {constructor(...a){super(...(a.length?a:[now]))}static now(){return now}}
const scripting=new Proxy({Widget:{family:'systemLarge',parameter:'',displaySize:{width:360,height:380},reloadAll:async()=>{},preview:async()=>{}},Navigation:{useDismiss:()=>()=>{},present:async()=>{}},useState:initial=>{const i=hook++;if(!(i in states))states[i]=initial;return[states[i],v=>states[i]=typeof v==='function'?v(states[i]):v]},useEffect:fn=>effects.push(fn),useObservable:initial=>({value:typeof initial==='function'?initial():initial,setValue(v){this.value=v}}),modifiers:()=>{const m=new Proxy({},{get:()=>()=>m});return m},AppIntentProtocol:{AppIntent:0},AppIntentManager:{register:()=>()=>({})}},{get:(o,k)=>k in o?o[k]:k})
const context=vm.createContext({console,Date:Clock,Map,Set,Math,Promise,AbortController,
 setTimeout:(fn,ms)=>{const id=seq++;timers.set(id,{fn,at:now+ms});return id},clearTimeout:id=>timers.delete(id),
 Keychain:{get:k=>kc.get(k)||null,set:(k,v)=>{if(failSave&&k==='ai_usage_workbuddy_cn_cli_v1')return false;kc.set(k,v);return true},remove:k=>kc.delete(k)},
 Storage:{get:k=>store.has(k)?JSON.parse(JSON.stringify(store.get(k))):null,set:(k,v)=>store.set(k,JSON.parse(JSON.stringify(v))),remove:k=>store.delete(k)},
 Data:{fromBase64String:s=>({toRawString:()=>Buffer.from(s,'base64').toString()})},
 UIImage:{fromBase64String:base64=>{const png=Buffer.from(base64,'base64');assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');const sha=require('node:crypto').createHash('sha256').update(png).digest('hex');assert.ok(['120x120','1110x402','171x42','82x21'].includes(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`));return {base64,sha}}},
 WebViewController:class{constructor(o){assert.equal(o.ephemeral,true)}loadURL(url){loadedURL=url;closeBrowser=()=>render().find(n=>n?.type==='Form'&&n.props.navigationDestination).props.navigationDestination.onChanged(false);return Promise.resolve(true)}present(){throw Error("modal forbidden")}dismiss(){throw Error("modal forbidden")}dispose(){browserClosed++;disposed++}},
 fetch:async(u,o)=>{if(u.startsWith("https://www.codebuddy.cn/v2/billing/"))assert.ok(["/v2/billing/meter/get-user-resource","/v2/billing/meter/checkin-activity-status","/v2/billing/meter/checkin-status"].includes(new URL(u).pathname),"all billing calls must be explicitly read-only");calls.push({u,o});return handler(u,o)} })
function load(name){if(modules[name])return modules[name].exports;let s=fs.readFileSync(path.join(root,name),'utf8');if(name==='widget.tsx')s=s.replace(/\nrun\(\)\s*$/,'\nexport { Root, ProviderIcon, CreditsRows }');if(name==='index.tsx')s=s.replace(/\nrun\(\)\s*$/,'\nexport { SettingsView, AccountLine, AccountOrderPage, WidgetNamePage, AccountDashboardMeta, AccountCacheSections, AccountHeaderLine }');const out=ts.transpileModule(s,{fileName:name,compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,jsxImportSource:'scripting'},reportDiagnostics:true});assert.equal(out.diagnostics.filter(x=>x.category===ts.DiagnosticCategory.Error).length,0);const m=modules[name]={exports:{}};const req=n=>n==='scripting'?scripting:n==='scripting/jsx-runtime'?{jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props}),Fragment:'Fragment'}:load(n.replace('./','')+(fs.existsSync(path.join(root,n.replace('./','')+'.tsx'))?'.tsx':'.ts'));vm.runInContext(`(function(require,module,exports){${out.outputText}\n})`,context)(req,m,m.exports);return m.exports}
const api=load('api.ts'),widget=load('widget.tsx'),app=load('index.tsx'),KEY='ai_usage_workbuddy_cn_cli_v1'
const response=(status,data,extra={})=>({status,json:async()=>data,...extra}),ok=data=>response(200,{code:0,data}),flush=async(n=30)=>{for(let i=0;i<n;i++)await Promise.resolve()}
async function tick(ms){now+=ms;const due=[...timers].filter(([id,t])=>t.at<=now);for(const[id,t]of due){timers.delete(id);t.fn()}await flush()}
function reset(){kc.clear();store.clear();calls=[];timers.clear();states=[];effects=[];failSave=false;browserClosed=disposed=0;api.saveSource('official')}
function loginHandler({uid='fixture-user',pending=0,expires=3600,dom='www.codebuddy.cn',enterprise=''}={}){let polls=0;return async(u,o)=>{assert.equal(await o.handleRedirect({url:'https://untrusted.example/'}),null);assert.ok(['copilot.tencent.com','www.codebuddy.cn'].includes(new URL(u).hostname));if(u.includes('/auth/state?')){assert.equal(o.method,'POST');assert.ok(u.endsWith('platform=CLI'));assert.equal(o.headers.Authorization,undefined);assert.equal(o.headers.Cookie,undefined);return response(200,{code:0,data:{state:'fixture-state',authUrl:'https://www.codebuddy.cn/login?state=fixture-state'}},{cookies:[{name:'flow',value:'fixture-cookie'}]})}if(u.includes('/auth/token?')){assert.equal(o.method,'GET');assert.equal(o.headers.Cookie,'flow=fixture-cookie');return polls++<pending?response(200,{code:11217,msg:'login ing'}):ok({accessToken:'FIXTURE-ACCESS',refreshToken:'FIXTURE-REFRESH-'+uid,expiresIn:expires,domain:dom})}if(u.includes('/login/account?')){assert.equal(o.headers.Authorization,'Bearer FIXTURE-ACCESS');return ok({uid,nickname:'WorkBuddy '+uid,enterpriseId:enterprise})}throw Error('unexpected login URL') }}
async function login(opts={}){handler=loginHandler(opts);const d=await api.beginWorkBuddyLogin(()=>true);await api.finishWorkBuddyLogin(d,()=>true);return api.officialAccounts().find(x=>x.id==='workbuddy:cn:cli:'+encodeURIComponent(opts.uid||'fixture-user'))}
const pkg=(id,extra={})=>({AccountId:'package-'+id,PackageName:'Resource '+id,CapacitySizePrecise:'500.75',CapacityRemainPrecise:'412.5',CapacityUsedPrecise:'88.25',CapacitySize:500,CapacityRemain:412,CapacityUsed:88,PackageEndTime:'2028-01-01 12:00:00',CycleEndTime:'2027-12-01 12:00:00',...extra})
const resource=(rows,total=rows?.length)=>ok({Response:{Data:{TotalCount:total,Accounts:rows}}})
async function usage(fn=()=>resource([pkg(1)])){handler=async(u,o)=>{assert.equal(new URL(u).hostname,'www.codebuddy.cn');assert.equal(o.headers.Cookie,undefined);assert.equal(o.headers.Authorization,'Bearer FIXTURE-ACCESS');const b=JSON.parse(o.body);if(u.endsWith('/checkin-activity-status')){assert.equal(o.method,'POST');assert.equal(o.body,'{}');return ok({active:true,todayCheckedIn:true})}assert.ok(u.endsWith('/get-user-resource'),'only read-only billing queries');assert.equal(b.ProductCode,'p_tcaca');assert.equal(b.PageSize,100);assert.deepEqual(b.Status,[0,3]);assert.equal(await o.handleRedirect({url:'https://untrusted.example/'}),null);return fn(b,u,o)};return api.loadOfficialUsage()}
function walk(v,out=[]){if(v==null||v===false)return out;if(Array.isArray(v)){v.forEach(x=>walk(x,out));return out}if(typeof v!=='object'){out.push(v);return out}if(typeof v.type==='function')return walk(v.type(v.props),out);out.push(v);if(v.props?.toolbar?.topBarTrailing)walk(v.props.toolbar.topBarTrailing.props.destination,out);if(v.type==='GeometryReader'&&typeof v.props.children==='function')walk(v.props.children({size:scripting.Widget.displaySize}),out);else walk(v.props?.children,out);if(v.type==='ForEach')for(const row of modern.rows(v.props))walk(row,out);if(v.type==='ReorderableForEach'&&v.props.builder){const data=Array.isArray(v.props.data)?v.props.data:v.props.data.value;for(let i=0;i<data.length;i++)walk(v.props.builder(data[i],i),out);}for(const k of ['label','currentValueLabel','header','destination'])if(v.props?.[k])walk(v.props[k],out);return out}
function render(){hook=0;return walk(app.SettingsView())}
function button(tree,title){const n=tree.find(x=>x?.type==='Button'&&x.props.title===title);assert.ok(n,title);return n}
const credential=()=>JSON.parse(kc.get(KEY))[0]
// Exercise both providers with the same isolated-browser / polling harness.
async function openDesignCases(){
 reset()
 const apiURL='https://amr-api.open-design.ai/api/v1',device='/cli/device-authorizations',key='ai_usage_opendesign_v1'
 const user={id:'fixture',email:'fixture@example.test'},id='opendesign:fixture'
 const ws={workspaceId:'personal-id',workspaceMemberId:'member',workspaceType:'personal',memberStatus:'active',lifecycleState:'active'}
 const activation={deviceId:'dev',deviceSecret:'OD-secret',userCode:'ABC-DE',activationUrl:'https://open-design.ai/cloud/device?code=ABC-DE',expiresAt:new Date(now+600000).toISOString(),pollIntervalSeconds:1}
 const makeWindow=(durationSeconds,left)=>({durationSeconds,limitCredits:'1000',remainingCredits:String(left),usedCredits:String(1000-left),resetsAt:new Date(now+durationSeconds*1000).toISOString()})
 const plan={workspaceId:ws.workspaceId,eligible:true,tier:'go',windows:[makeWindow(604800,789),makeWindow(18000,345)]}
 const data={schemaVersion:1,workspaceId:ws.workspaceId,workspaceMemberId:ws.workspaceMemberId,codingPlan:plan}
 const cardPath='/reset-cards?tab=available&limit=100',expiry=new Date(now+7200000).toISOString()
 const card={id:'OD-private-card',expiresAt:expiry},next={id:'OD-next',expiresAt:new Date(now+3600000).toISOString()}
 let summary=()=>response(503,{})
 let inventory=path=>path===cardPath?response(200,{items:[card],nextCursor:'OD-page+/='}):response(200,{items:[card,next,{id:'expired',expiresAt:new Date(now-1).toISOString()}]})
 let polls=0,invalid=false,deny=false
 handler=async(u,o)=>{
  assert.equal(await o.handleRedirect({url:'https://invalid.test'}),null)
  assert.ok(u.startsWith(apiURL+'/'),u)
  const path=u.slice(apiURL.length)
  if(path===device)return response(200,activation)
  if(path===device+'/dev/token'){
   assert.deepEqual(JSON.parse(o.body),{deviceSecret:'OD-secret'})
   if(!polls++)return response(200,{status:'pending'})
   return response(200,{status:'approved',user,controlKey:'OD-control',runtimeKey:'OD-runtime'})
  }
  assert.equal(o.method,'GET');assert.equal(o.headers.Authorization,'Bearer OD-control')
  if(path.startsWith(cardPath))return inventory(path)
  if(path==='/referrals/me')return summary()
  if(path==='/me')return response(200,invalid?{...user,id:'other'}:user)
  if(path==='/workspaces')return response(200,{items:[{...ws,workspaceType:'team',workspaceId:'other'},ws]})
  assert.equal(path,'/workspaces/personal-id/billing/preflight');return deny?response(401,{message:'OD-secret'}):response(200,data)
 }
 const logo=api.openDesignIcon(false)
 assert.equal(require('node:crypto').createHash('sha256').update(logo.light).digest('hex'),'12194544e2eff68abdaf0121b0ec516d2aece4edcbbc0961c62e799d851f7d29')
 assert.equal(logo.dark,logo.light.replaceAll('#202020','#FFFFFF'))
 for(const muted of [false,true]){
  const props={provider:'opendesign',size:17,name:'Fixture',muted}
  const icon=widget.ProviderIcon(props),row=walk(app.AccountLine(props)).find(x=>x?.type==='SVG')
  assert.equal(icon.type,'SVG');assert.deepEqual(row.props.code,icon.props.code)
  for(const mode of ['light','dark'])assert.equal(icon.props.code[mode],muted?logo.light.replaceAll('#202020',api.tide.secondary[mode]):logo[mode])
 }
 const picker=render().find(x=>x?.type==='Picker'&&x.props.title==='')
 assert.ok(picker.props.children.some(n=>n.props.tag==='opendesign'&&n.props.children==='OpenDesign'))
 picker.props.onChanged('opendesign');await button(render(),'添加账号').props.action()
 const ready=render()
 assert.ok(!ready.some(s=>typeof s==='string'&&/ABC-DE|设备码|授权码/.test(s)))
 button(ready,'取消登录')
 const task=button(render(),'点击登录').props.action();await flush();await tick(1000);assert.equal(kc.has(key),false)
 assert.equal(loadedURL,activation.activationUrl)
 await tick(1000);await task;assert.equal(timers.size,0);assert.equal(disposed,1)
 assert.ok(kc.get(key).includes('OD-control'));assert.doesNotMatch(kc.get(key),/OD-secret|OD-runtime/)
 assert.equal(api.officialAccounts().length,1);assert.equal(api.officialAccounts()[0].id,id)
 assert.ok(calls.every(({u})=>u.startsWith(apiURL+'/')));assert.ok(calls.filter(({o})=>o.method==='POST').every(({u})=>u.startsWith(apiURL+device)))
 assert.doesNotMatch(JSON.stringify([...store]),/OD-/)
 const acc=api.managementAccounts()[0];assert.equal(api.accountPlan(acc),'Go');assert.equal(acc.fiveHour.remainingPercent,34.5);assert.equal(acc.sevenDay.remainingPercent,78.9)
 assert.equal(acc.fiveHour.resetsAt,plan.windows[1].resetsAt);assert.equal(acc.resetCredits,2)
 assert.deepEqual(Array.from(acc.resetExpiries,x=>x.at),[Date.parse(next.expiresAt),Date.parse(expiry)])
 assert.ok(acc.resetUnsupported&&acc.resetExpiries.every(x=>!x.usable&&!x.fingerprint))
 assert.equal(api.cachedLocalWidgetProjection().data.accounts[0].resetCredits,2)
 await tick(30001);assert.equal(api.cachedLocalWidgetProjection(),null)
 const reads=calls.filter(({u})=>u.includes('/reset-cards'))
 assert.deepEqual(reads.map(({u})=>u.slice(apiURL.length)),[cardPath,cardPath+'&cursor=OD-page%2B%2F%3D'])
 assert.ok(reads.every(({o})=>o.method==='GET'&&o.headers.Authorization==='Bearer OD-control'&&!o.body&&o.timeout<=3))
 assert.doesNotMatch(JSON.stringify([...store]),/OD-private-card|OD-page|OD-next/)
 states=[];hook=0;let opened='';context.Safari={openURL:url=>{opened=url}}
 const page=()=>{hook=0;return app.WidgetNamePage({account:acc,source:'official',onSaved(){}})}
 const detail=walk(page());assert.ok(detail.includes('OpenDesign')&&detail.includes('Go'))
 const header=account=>walk(app.AccountHeaderLine({provider:account.provider,name:account.name,acc:account}))
 const badge=account=>header(account).find(x=>x?.props?.accessibilityLabel?.startsWith('重置卡'))
 const noBadge=account=>{assert.equal(badge(account),undefined);assert.ok(!header(account).some(x=>x?.props?.systemName==='ticket'))}
 assert.equal(badge(acc).props.children,'2');assert.ok(detail.includes('可用')&&detail.includes('2 张'))
 assert.ok(!detail.some(t=>typeof t==='string'&&/可用重置卡|请在官网核对账号并确认使用/.test(t)))
 const times=detail.filter(x=>typeof x==='string'&&x.endsWith(' 到期'))
 assert.equal(times.length,2);assert.ok(times[0]<times[1]);assert.ok(!detail.includes('使用'))
 for(const [v,label] of [[null,'--'],[0,'0%'],[0.4,'<1%'],[19.8,'20%'],[34.5,'35%'],[49.9,'50%'],[79.7,'80%'],[99.9,'100%'],[100,'100%']])assert.equal(api.fmtPct(v,'opendesign'),label)
 assert.equal(api.fmtPct(79.7,'claude'),'79.7%')
 const edge={...acc,fiveHour:{...acc.fiveHour,remainingPercent:19.8},sevenDay:{...acc.sevenDay,remainingPercent:79.7}}
 const home=walk(app.AccountDashboardMeta({acc:edge})),info=walk(app.AccountCacheSections({account:edge,source:'official'}))
 assert.ok(home.includes('20%')&&home.includes('80%'))
 assert.ok(info.includes('剩余额度 20%')&&info.includes('剩余额度 80%'))
 for(const family of ['systemSmall','systemMedium','systemLarge','systemExtraLarge','accessoryRectangular','accessoryInline','accessoryCircular']){
  scripting.Widget.family=family
  const tree=walk(widget.Root({data:{accounts:[edge],fetchedAt:now,today:null,month:null},error:null}))
  const text=tree.filter(x=>typeof x==='string').join(' ')
  assert.doesNotMatch(text,/\d+\.\d+%/,family);assert.match(text,/20%/,family)
  if(family==='accessoryCircular')assert.equal(tree.find(x=>x?.type==='Gauge').props.value,19.8/100)
  else assert.match(text,/80%/,family)
 }
 assert.equal(edge.fiveHour.remainingPercent,19.8);assert.equal(edge.sevenDay.remainingPercent,79.7)
 scripting.Widget.family='systemLarge'
 const n=calls.length;await button(detail,'在 OpenDesign 官网管理重置卡').props.action();assert.equal(opened,'https://open-design.ai/cloud/dashboard#quota-reset');assert.equal(calls.length,n)
 // The home list read succeeds; the widget then receives fresh quota but a failed card lookup.
 inventory=()=>response(200,{items:[card]})
 const fresh=(await api.loadOfficialUsage()).data.accounts[0]
 assert.equal(badge(fresh).props.children,'1')
 const widgetBadge=account=>{
  const previous=scripting.Widget.family,size=scripting.Widget.displaySize
  scripting.Widget.family='systemMedium';scripting.Widget.displaySize={width:358,height:164}
  const mixed=['a','b','c'].map(id=>({...account,id,provider:'openai',resetCredits:null}))
  const tree=walk(widget.Root({data:{accounts:[...mixed,account],fetchedAt:now,today:null,month:null},error:null}))
  scripting.Widget.family=previous;scripting.Widget.displaySize=size
  const label=tree.find(x=>x?.props?.accessibilityLabel?.startsWith('重置卡'))
  assert.equal(tree.some(x=>x?.props?.systemName==='clock'),!!label?.props.accessibilityLabel.includes('缓存'))
  return label
 }
 assert.equal(widgetBadge(fresh).props.children,'1')
 inventory=()=>response(503,{})
 const fallback=(await api.loadOfficialUsage()).data.accounts[0]
 assert.equal(fallback.resetCredits,1);assert.equal(fallback.quotaStale,undefined)
 assert.ok(walk(page()).includes('可用（缓存）')&&walk(page()).includes('1 张'))
 assert.ok(walk(page()).includes(times[1]))
 assert.match(widgetBadge(api.cachedWidgetUsage().data.accounts[0]).props.accessibilityLabel,/缓存/)
 assert.match(badge(api.managementAccounts()[0]).props.accessibilityLabel,/缓存/)
 summary=()=>response(200,{accountId:user.id,availableCardCount:1,inviteCode:'OD-secret'})
 const counted=(await api.refreshAccount(id,'official')).account
 assert.equal(counted.resetCredits,1);assert.equal(counted.resetExpiries,undefined);assert.equal(counted.openDesignCardError,undefined)
 assert.ok(walk(page()).includes('1 张')&&!walk(page()).includes('未知')&&!walk(page()).includes(times[1]))
 assert.equal(widgetBadge(api.cachedLocalWidgetProjection().data.accounts[0]).props.children,'1')
 assert.doesNotMatch(JSON.stringify([...store]),/OD-private-card|OD-secret|OD-control/)
 summary=()=>response(200,{availableCardCount:0})
 const none=(await api.refreshAccount(id,'official')).account
 assert.equal(none.resetCredits,0);noBadge(none);assert.equal(widgetBadge(none),undefined)
 summary=()=>response(503,{})
 const beforeEmpty=calls.length
 inventory=()=>response(200,{items:[]})
 plan.windows.pop();plan.tier='pro';await page().props.toolbar.primaryAction.props.action();assert.equal(calls.length,beforeEmpty+2)
 assert.deepEqual(calls.slice(beforeEmpty).map(({u})=>u.slice(apiURL.length)).sort(),[cardPath,'/workspaces/personal-id/billing/preflight'])
 const weekly=api.managementAccounts()[0];assert.equal(api.accountPlan(weekly),'Go Pro');assert.ok(api.isWeeklyOnly(weekly));assert.ok(!walk(page()).includes('5 h'))
 for(const family of ['systemSmall','systemMedium','systemLarge','systemExtraLarge','accessoryRectangular','accessoryInline']){
  scripting.Widget.family=family
  const tree=walk(widget.Root({data:{accounts:[weekly],fetchedAt:now,today:null,month:null},error:null}))
  assert.ok(!tree.includes('5h')&&tree.some(x=>typeof x==='string'&&x.includes('7d')),family)
 }
 scripting.Widget.family='systemLarge'
 noBadge(weekly);assert.ok(walk(page()).includes('0 张'))
 assert.equal(weekly.resetCredits,0);assert.equal(weekly.resetExpiries.length,0)
 for(const failure of [()=>response(403,{message:'OD-secret'}),()=>response(200,{items:[card],nextCursor:'repeat'}),()=>response(200,{items:[{}]}),()=>response(200,{items:[card],accountId:'other'}),()=>{throw Error('OD-secret')},()=>response(200,{})]){
  inventory=failure
  const refreshed=await api.refreshAccount(id,'official');assert.equal(refreshed.error,null)
  assert.equal(refreshed.account.sevenDay.remainingPercent,78.9);assert.equal(refreshed.account.resetCredits,null)
  noBadge(refreshed.account);const unavailable=walk(page())
  assert.ok(unavailable.includes('未知')&&unavailable.includes(refreshed.account.openDesignCardError)&&!unavailable.includes('0 张'))
  button(unavailable,'在 OpenDesign 官网管理重置卡')
  assert.ok(refreshed.account.openDesignCardError);assert.doesNotMatch(JSON.stringify(refreshed),/OD-secret/)
 }
 const oneCard=async()=>{
  inventory=()=>response(200,{items:[card]})
  const result=await api.refreshAccount(id,'official');assert.equal(result.account.resetCredits,1)
  assert.equal(result.account.openDesignCardError,undefined)
  return result.account.openDesignCardsAt
 }
 for(const denied of [()=>response(403,{}),()=>response(200,{items:[{...card,accountId:'other'}]})]){
  await oneCard();inventory=denied;const start=calls.length
  const account=(await api.refreshAccount(id,'official')).account
  assert.equal(calls.length,start+2);assert.equal(account.resetCredits,null);noBadge(account);assert.equal(widgetBadge(account),undefined)
 }
 await oneCard();inventory=()=>response(503,{})
 summary=()=>response(200,{accountId:'other',availableCardCount:1})
 assert.equal((await api.refreshAccount(id,'official')).account.resetCredits,null)
 for(const value of [null,-1,1.5,'1',false]){
  summary=()=>response(200,{availableCardCount:value})
  assert.equal((await api.refreshAccount(id,'official')).account.resetCredits,null)
 }
 const verified=await oneCard();summary=()=>response(503,{});inventory=()=>response(429,{})
 await tick(29*60000);const start=calls.length
 const delayed=(await api.refreshAccount(id,'official')).account
 assert.equal(calls.length,start+2);assert.equal(delayed.openDesignCardsAt,verified);assert.equal(delayed.resetCredits,1)
 await tick(60000);assert.equal(api.managementAccounts()[0].resetCredits,null);assert.equal(widgetBadge(api.cachedWidgetUsage().data.accounts[0]),undefined)
 assert.equal((await api.loadOfficialUsage()).data.accounts[0].resetCredits,null)
 inventory=()=>response(200,{items:[{id:'cached-expiring',expiresAt:new Date(now+500).toISOString()}]})
 await api.refreshAccount(id,'official');inventory=()=>response(503,{})
 assert.equal((await api.refreshAccount(id,'official')).account.resetCredits,1)
 await tick(501);assert.equal(api.managementAccounts()[0].resetCredits,null)
 inventory=()=>response(200,{items:[{id:'temporary',expiresAt:new Date(now+500).toISOString()}]})
 const recovered=await api.refreshAccount(id,'official');assert.equal(recovered.account.resetCredits,1);assert.equal(recovered.account.openDesignCardError,undefined)
 await tick(501);assert.equal(api.managementAccounts()[0].resetCredits,0)
 inventory=()=>response(200,{items:[]})
 data.workspaceMemberId='other';const mismatch=await api.refreshAccount(id,'official');assert.ok(mismatch.error);assert.equal(api.managementAccounts()[0].sevenDay.remainingPercent,78.9);data.workspaceMemberId='member'
 deny=true;const bad=await api.loadOfficialUsage();assert.ok(bad.stale&&bad.data.accounts[0].quotaStale);assert.doesNotMatch(JSON.stringify(bad),/OD-secret|OD-control/);deny=false
 const valid=()=>true
 activation.expiresAt=new Date(now+600000).toISOString()
 const retry=async()=>{const d=await api.beginOpenDesignLogin(valid);const job=api.finishOpenDesignLogin(d,valid);await tick(1000);await job}
 await retry();assert.equal(api.officialAccounts().length,1)
 invalid=true;await assert.rejects(retry(),/核对登录账号/);invalid=false
 const d=await api.beginOpenDesignLogin(valid);const pending=api.finishOpenDesignLogin(d,valid);api.cancelOpenDesignLogin(d);await assert.rejects(pending,/取消/);assert.equal(timers.size,0);assert.equal(d.secret,'')
 activation.activationUrl='https://open-design.ai.invalid.test/cloud/';await assert.rejects(api.beginOpenDesignLogin(valid),/设备授权页/)
 api.logoutOfficial(id);assert.equal(api.officialAccounts().length,0);assert.equal(api.managementAccounts().length,0);assert.equal(kc.get(key),'[]')
 reset();console.log('PASS OpenDesign: device login, personal preflight, dual/week, read-only card pages, counts, expiry, failure fallback, widget, web-only reset, deduplication and cancellation')
}
async function openCodeCases(){
 reset()
 const host='https://opencode.ai',device='/console/auth/device/',key='ai_usage_opencode_v1',id='opencode:usr:org1'
 const code={device_code:'OC-device',user_code:'TEST-2345',expires_in:600,interval:1,verification_uri_complete:'/console/device?user_code=TEST-2345&client_id=opencode-cli'}
 const meter=(percent,h)=>({status:'ok',percent,resetsAt:new Date(now+h*3600000).toISOString()})
 const usage={rolling:meter(11,2),weekly:meter(22,99),monthly:meter(33,480)}
 let org='org1',polls=0,rotations=0,status=200,deny=false,hold,release
 handler=async(u,o)=>{
  assert.equal(await o.handleRedirect({url:'https://invalid.test'}),null);assert.ok(u.startsWith(host+'/'))
  const path=u.slice(host.length)
  if(path.startsWith(device)){
   assert.equal(o.method,'POST');assert.equal(o.headers.Authorization,undefined);assert.equal(o.headers['Content-Type'],'application/json')
   const body=JSON.parse(o.body);assert.equal(body.client_id,'opencode-cli')
   if(path===device+'code'){assert.equal(body.supports_org_scope,true);return response(200,code)}
   assert.equal(path,device+'token')
   if(body.grant_type==='refresh_token'){
    assert.equal(body.refresh_token,'OC-refresh'+rotations);rotations++
    if(hold)await new Promise(r=>release=r)
   }else{
    assert.equal(body.grant_type,'urn:ietf:params:oauth:grant-type:device_code');assert.equal(body.device_code,code.device_code)
    if(deny)return response(400,{error:'access_denied'})
    if(++polls===1)return response(400,{error:'authorization_pending'})
    if(polls===2)return response(400,{error:'slow_down'})
   }
   return response(200,{access_token:'OC-access'+rotations,refresh_token:'OC-refresh'+rotations,org_id:org,expires_in:120})
  }
  assert.equal(o.method,'GET');assert.equal(o.headers.Authorization,'Bearer OC-access'+rotations)
  if(path==='/console/api/user')return response(200,{id:'usr',email:'tester@example.test'})
  if(path==='/console/api/orgs')return response(200,[{id:'org2',name:'Other'},{id:'org1',name:'Primary'}])
  assert.equal(path,'/zen/go/v1/usage');assert.equal(o.headers['x-opencode-org-id'],org)
  if(status===401){status=200;return response(401,{})}
  return response(status,{usage})
 }
 const picker=render().find(x=>x?.type==='Picker'&&x.props.title==='')
 assert.ok(picker.props.children.some(n=>n.props.tag==='opencode'&&n.props.children==='OpenCode'))
 picker.props.onChanged('opencode');await button(render(),'添加账号').props.action()
 assert.ok(render().some(s=>typeof s==='string'&&s.includes(code.user_code)))
 const login=button(render(),'点击登录').props.action();await flush();assert.equal(loadedURL,host+code.verification_uri_complete)
 await tick(1000);await tick(1000);await tick(5999);assert.equal(polls,2);assert.ok(!kc.has(key));await tick(1);await login
 assert.equal(disposed,1);assert.equal(timers.size,0);assert.equal(api.officialAccounts()[0].id,id)
 assert.doesNotMatch(kc.get(key),/OC-device|TEST-2345/);assert.doesNotMatch(JSON.stringify([...store]),/OC-access|OC-refresh|OC-device|TEST-2345/)
 const a=api.managementAccounts()[0];assert.equal(a.name,'tester@example.test');assert.equal(a.openCode.workspace,'Primary')
 assert.deepEqual([a.fiveHour.remainingPercent,a.sevenDay.remainingPercent,a.openCode.monthly.remainingPercent],[89,78,67]);assert.equal(api.accountPlan(a),'Go')
 const home=walk(app.AccountDashboardMeta({acc:a}));assert.ok(home.includes('89%')&&home.includes('78%'))
 const detail=walk(app.AccountCacheSections({account:a,source:'official'}));assert.ok(detail.includes('剩余额度 67%')&&detail.includes('Primary')&&!detail.includes('重置卡'))
 assert.equal(api.weeklyForecastLabel({...a,sevenDay:{...a.sevenDay,usedPercent:0,remainingPercent:100}}),undefined)
 const families=['systemSmall','systemMedium','systemLarge','systemExtraLarge','accessoryRectangular','accessoryInline','accessoryCircular']
 const screen=(family,account)=>{scripting.Widget.family=family;return walk(widget.Root({data:{accounts:[account],fetchedAt:now,today:null,month:null},error:null})).filter(x=>typeof x==='string').join(' ')}
 for(const family of families){const text=screen(family,a);assert.match(text,/89%/,family);if(family!=='accessoryCircular')assert.match(text,/78%/,family)}
 status=401;const renewed=await api.refreshAccount(id,'official');assert.equal(renewed.error,null);assert.equal(rotations,1);assert.ok(kc.get(key).includes('OC-refresh1'))
 now+=65000;await Promise.all([api.loadOfficialUsage(),api.loadOfficialUsage()]);assert.equal(rotations,2)
 usage.weekly.percent=120;const failed=await api.loadOfficialUsage();assert.ok(failed.stale);assert.equal(failed.data.accounts[0].sevenDay.remainingPercent,78);usage.weekly.percent=22
 status=403;const noGo=(await api.refreshAccount(id,'official')).account;assert.equal(noGo.fiveHour.remainingPercent,null);assert.equal(api.accountPlan(noGo),'')
 for(const family of families)assert.match(screen(family,noGo),/未提供 Go 额度/,family)
 scripting.Widget.family='systemLarge';status=200
 const valid=()=>true,again=async()=>{const d=await api.beginOpenCodeLogin(valid);const task=api.finishOpenCodeLogin(d,valid);await tick(1000);await task}
 await again();assert.equal(api.officialAccounts().length,1);org='org2';await again();assert.equal(api.officialAccounts().length,2)
 api.logoutOfficial('opencode:usr:org2');assert.equal(api.officialAccounts()[0].id,id)
 org=null;await assert.rejects(again(),/工作区/);org='org1';deny=true;await assert.rejects(again(),/未通过/);deny=false
 const d=await api.beginOpenCodeLogin(valid),cancelled=api.finishOpenCodeLogin(d,valid);api.cancelOpenCodeLogin(d);await assert.rejects(cancelled,/取消/);assert.equal(d.device,'');assert.equal(timers.size,0)
 code.verification_uri_complete='https://opencode.ai.invalid.test/console/device?user_code=TEST-2345';await assert.rejects(api.beginOpenCodeLogin(valid),/授权地址/)
 hold=true;now+=65000;const late=api.refreshAccount(id,'official');await flush();assert.ok(release);api.logoutOfficial(id);release();await late
 assert.equal(api.officialAccounts().length,0);assert.equal(kc.get(key),'[]');assert.equal(api.managementAccounts().length,0)
 assert.ok(calls.every(({u,o})=>u.startsWith(host+'/')&&[device+'code',device+'token','/console/api/user','/console/api/orgs','/zen/go/v1/usage'].includes(u.slice(host.length))&&(o.method==='GET'||u.startsWith(host+device))))
 reset();console.log('PASS OpenCode: device flow, backoff, org selection, three meters, 7 widgets, no Go, refresh rotation, concurrency, stale fallback, cancellation, logout and no token in Storage')
}
async function internationalCases(){
 reset();const cn=await login({uid:'shared'}),cnSaved=kc.get(KEY);calls=[]
 const key='ai_usage_workbuddy_global_cli_v1',id='workbuddy:global:cli:shared',host='https://www.workbuddy.ai'
 let domain='www.workbuddy.ai',loginURL=host+'/login?state=global-flow',uid='shared',pending=true,profiles=0,refreshes=0,denied=false
 const valid=()=>true
 const summaryPath='/billing/meter/get-user-resource-summary'
 let summary=()=>ok({TotalCredits:'472.75'}),resourceOverride
 const globalHandler=async(u,o)=>{
  assert.equal(await o.handleRedirect({url:'https://invalid.test'}),null);assert.ok(u.startsWith(host+'/'))
  const path=u.slice(host.length),h=o.headers;assert.equal(h['X-Product'],'SaaS');assert.equal(h['X-IDE-Type'],'CLI')
  if(path==='/v2/plugin/auth/state?platform=CLI'){
   assert.equal(h['X-Domain'],'www.workbuddy.ai');assert.equal(h.Authorization,undefined);assert.equal(h.Cookie,undefined)
   return response(200,{code:0,data:{authUrl:loginURL,state:'global-flow'}},{cookies:[{name:'stateid',value:'global-only'}]})
  }
  if(path==='/v2/plugin/auth/token?state=global-flow'){
   assert.equal(h.Cookie,'stateid=global-only');assert.equal(h.Authorization,undefined);assert.equal(h['X-Domain'],undefined)
   return ok({accessToken:'INT-ACCESS',refreshToken:'INT-REFRESH',domain,expiresIn:7200})
  }
  if(path==='/v2/plugin/login/account?state=global-flow'){
   assert.equal(h.Authorization,'Bearer INT-ACCESS');assert.equal(h.Cookie,'stateid=global-only');assert.equal(h['X-No-Authorization'],undefined)
   profiles++;if(pending){pending=false;return response(200,{code:12151})}
   return ok({uid,nickname:'International fixture'})
  }
  assert.equal(h.Cookie,undefined);assert.equal(h['X-User-Id'],uid)
  if(path==='/v2/plugin/auth/token/refresh'){
   refreshes++;assert.equal(h.Authorization,undefined);assert.equal(h['X-Auth-Refresh-Source'],'plugin');assert.equal(h['X-Refresh-Token'],'INT-REFRESH');assert.equal(o.body,'{}')
   return ok({accessToken:'INT-NEW',refreshToken:'INT-ROTATED',domain,expiresIn:7200})
  }
  if(path===summaryPath){
   assert.equal(h.Authorization,refreshes?'Bearer INT-NEW':'Bearer INT-ACCESS');assert.equal(h.Origin,host)
   assert.equal(o.body,'{}');assert.equal(o.method,'POST');assert.equal(o.timeout,4);return summary()
  }
  assert.equal(path,'/v2/billing/meter/get-user-resource');assert.equal(h.Origin,host);assert.equal(h.Authorization,refreshes?'Bearer INT-NEW':'Bearer INT-ACCESS')
  const body=JSON.parse(o.body);assert.equal(body.PackageEndTimeRangeBegin,new Date(now).toISOString().slice(0,19).replace('T',' '));assert.equal(body.ProductCode,'p_tcaca')
  if(denied){denied=false;return response(401,{})}
  if(resourceOverride)return resourceOverride()
  return resource([pkg(1,{PackageEndTime:'2030-01-02T03:04:05Z'}),pkg(2,{CapacityType:4,SlicePeriodUsageDetails:[{SlicePeriodCapacitySizePrecise:'100',SlicePeriodCapacityRemainPrecise:'60.25'}]})])
 }
 handler=globalHandler
 const d=await api.beginWorkBuddyLogin(valid,'global');const job=api.finishWorkBuddyLogin(d,valid);await flush();await tick(2000);await job
 assert.equal(profiles,2);assert.equal(calls.filter(x=>x.u.includes('/auth/token?')).length,1);assert.equal(d.state,'')
 assert.equal(JSON.parse(kc.get(key))[0].id,id);assert.equal(kc.get(KEY),cnSaved);assert.equal(api.officialAccounts().length,2)
 denied=true;const result=await api.refreshAccount(id,'official');assert.equal(result.error,null);const a=result.account
 assert.equal(refreshes,1);assert.equal(a.credits.remaining,472.75);assert.equal(a.credits.checkin,undefined);assert.equal(a.credits.packages[1].expiresAt,null)
 assert.equal(a.credits.packages[0].expiresAt,'2030-01-02T03:04:05.000Z');assert.ok(kc.get(key).includes('INT-ROTATED'))
 assert.equal(kc.get(KEY),cnSaved);assert.ok(calls.every(({u})=>u.startsWith(host+'/')&&!/checkin|trial|payment/.test(u)))
 assert.doesNotMatch(JSON.stringify([...store]),/INT-ACCESS|INT-REFRESH|INT-ROTATED|global-only|INT-NEW/)
 const cnAccount=api.managementAccounts().find(x=>x.id===cn.id)
 for(const [acc,title] of [[cnAccount,'WorkBuddy国内'],[a,'WorkBuddy国际']]){
  const header=walk(app.AccountHeaderLine({provider:acc.provider,name:acc.name,alias:'Custom',acc}))
  assert.ok(header.includes('WorkBuddy')&&!header.includes(title)&&header.includes('Custom')&&header.includes(acc===a?'INTL':'CN'))
  const regional=walk(app.AccountHeaderLine({provider:acc.provider,name:acc.name,alias:acc===a?'':'CN',acc,privacy:true}))
  const tag=regional.find(n=>n?.type==='Text'&&n.props.children===(acc===a?'INTL':'CN'))
  for(const alias of ['Example','EXAMPLE','example@domain.test','主号-example']){
   const hidden=walk(app.AccountHeaderLine({provider:acc.provider,name:'example@domain.test',alias,acc,privacy:true}))
   assert.ok(hidden.includes(acc===a?'INTL':'CN'));assert.ok(hidden.includes('ex****le@****.test'))
   assert.ok(!hidden.some(x=>typeof x==='string'&&/example|@domain\.test/i.test(x)))
  }
  assert.equal(regional.filter(x=>x===(acc===a?'INTL':'CN')).length,1);assert.ok(regional.includes('WorkBuddy')&&!regional.includes(title))
  assert.ok(tag);assert.equal(tag.props.font,11);assert.ok(tag.props.background);assert.ok(!regional.includes(acc.name))
  states=[];hook=0;const detail=walk(app.WidgetNamePage({account:acc,source:'official',onSaved(){}}))
  assert.ok(detail.includes(title));assert.equal(detail.includes('签到状态'),acc===cnAccount)
 }
 assert.ok(!walk(app.AccountDashboardMeta({acc:a})).some(x=>typeof x==='string'&&x.includes('签到')))
 for(const family of ['systemSmall','systemMedium','systemLarge','systemExtraLarge','accessoryRectangular','accessoryCircular','accessoryInline']){
  scripting.Widget.family=family
  const text=walk(widget.Root({data:{accounts:[a],fetchedAt:now,today:null,month:null},error:null})).filter(x=>typeof x==='string').join(' ')
  assert.match(text,/WorkBuddy国际/,family);assert.doesNotMatch(text,/签到|中国区|WorkBuddy国内/,family)
 }
 scripting.Widget.family='systemLarge'
 const remote=api.mapWorkBuddySnapshot({realm:'global',status:'known',complete:true,credits:{reliable:true,remaining:12}})
 assert.equal(api.workBuddyTitle({provider:'workbuddy',id:'remote1',credits:remote}),'WorkBuddy国际')
 domain='www.codebuddy.cn';const rejected=await api.beginWorkBuddyLogin(valid,'global');await assert.rejects(api.finishWorkBuddyLogin(rejected,valid),/域名/);assert.equal(profiles,2)
 loginURL='https://www.workbuddy.cn/login';await assert.rejects(api.beginWorkBuddyLogin(valid,'global'),/授权地址/)
 loginURL=host+'/login';domain='www.workbuddy.ai';const cancel=await api.beginWorkBuddyLogin(valid,'global');api.cancelWorkBuddyLogin(cancel);await assert.rejects(api.finishWorkBuddyLogin(cancel,valid),/取消/)
 const intSaved=kc.get(key),before=calls.length
 kc.set(key,cnSaved);assert.deepEqual(Array.from(api.officialAccounts(),a=>a.id),[cn.id]);kc.set(key,intSaved)
 kc.set(KEY,intSaved);assert.deepEqual(Array.from(api.officialAccounts(),a=>a.id),[id]);kc.set(KEY,cnSaved)
 assert.equal(calls.length,before,'wrong-region records cannot send requests')
 api.logoutOfficial(id);assert.equal(kc.get(key),'[]');assert.equal(kc.get(KEY),cnSaved);assert.equal(api.officialAccounts()[0].id,cn.id)
 reset();handler=globalHandler;refreshes=0
 const picker=render().find(x=>x?.type==='Picker'&&x.props.title==='')
 assert.ok(picker.props.children.some(x=>x.props.tag==='workbuddy'&&x.props.children==='WorkBuddy国内'))
 assert.ok(picker.props.children.some(x=>x.props.tag==='workbuddy-global'&&x.props.children==='WorkBuddy国际'))
 picker.props.onChanged('workbuddy-global');await button(render(),'添加账号').props.action();await button(render(),'点击登录').props.action()
 assert.equal(loadedURL,loginURL);assert.equal(api.managementAccounts()[0].credits.remaining,472.75);assert.equal(kc.has(KEY),false)
 assert.ok(calls.every(({u})=>u.startsWith(host+'/')&&!/checkin|trial|payment/.test(u)))
 const display=acc=>walk(app.AccountDashboardMeta({acc})).filter(x=>typeof x==='string').join(' ')
 const read=async()=>{const result=await api.refreshAccount(id,'official');assert.equal(result.error,null);return result.account}
 resourceOverride=()=>resource(null,0);summary=()=>ok({TotalCredits:'167.256'})
 const full=await read();assert.equal(full.credits.remaining,167.256);assert.equal(full.credits.capacity,null);assert.equal(full.credits.used,null)
 assert.match(display(full),/剩余积分 167.26/);assert.ok(walk(widget.CreditsRows({acc:full})).includes('剩余积分 167.26'))
 const group=(Kind,total,left)=>({Kind,CycleTotalCapacity:String(total),CycleRemainCapacity:String(left),CycleUsedCapacity:String(total-left)})
 const progress=async(payload,expected)=>{
  summary=()=>ok(payload);const acc=await read(),c=acc.credits
  assert.equal(c.capacity,expected);assert.equal(c.used,expected==null?null:expected-c.remaining)
  const bars=account=>[walk(app.AccountDashboardMeta({acc:account})),walk(app.AccountCacheSections({account,source:'official'}))]
   .map(tree=>tree.filter(n=>n?.type==='RoundedRectangle'&&n.props.frame?.maxWidth==='infinity').map(n=>[n.props.fill,n.props.frame.height]))
  const [home,detail]=bars(acc)
  if(expected==null){assert.equal(home.length,0);assert.equal(detail.length,0);return}
  assert.equal(home.length,10);assert.equal(detail.length,20)
  assert.deepEqual([home,detail],bars({...acc,id:cn.id,credits:{...c,realm:'cn'}}))
  const pct=100*c.remaining/expected
  for(const [segments,height] of [[home,4],[detail,5]])for(const [i,[fill,h]] of segments.entries()){
   assert.equal(h,height);assert.deepEqual(fill,api.quotaSegment(i,Math.round(pct/100*segments.length),pct,c.remaining===0))
  }
 }
 const groups=[group('plan_base',100,70),group('plan_bonus',50,10),group('addon',50,20),group('benefit',50,0)]
 await progress({TotalCredits:'100',CreditGroups:groups,Packages:groups},250)
 await progress({TotalCredits:0,CreditGroups:[group('plan_base',500,0)]},500)
 await progress({TotalCredits:'20.25',Packages:[{CycleRemainCapacity:20.25,CycleUsedCapacity:4.75}]},25)
 await progress({TotalCredits:100,CreditGroups:[group('addon',200,90)],Packages:[group('a',125,100)]},125)
 await progress({TotalCredits:100,CreditGroups:[group('addon',200,90)]},null)
 await progress({TotalCredits:100,CreditGroups:[group('addon',100,50),group('addon',100,50)]},null)
 await progress({TotalCredits:100,CreditGroups:[{...group('addon',200,100),CycleUsedCapacity:45}]},null)
 await progress({TotalCredits:100,CreditGroups:[{...group('addon',200,100),CycleTotalCapacity:'bad'}]},null)
 await progress({TotalCredits:100,CreditGroups:[{Kind:'addon',CycleRemainCapacity:100}]},null)
 console.log('PASS INTL progress: CN-identical 10 and 20 segments, colors, heights, zero, grouped and package totals, no double count or false ratio')
 summary=()=>ok({TotalCredits:0});const zero=await read();assert.equal(zero.credits.remaining,0);assert.equal(zero.credits.reliable,true);assert.match(display(zero),/剩余积分 0.00/)
 resourceOverride=()=>resource([pkg(3)]);summary=()=>response(403,{code:1001,msg:'private'})
 const fromPackages=await read();assert.equal(fromPackages.credits.remaining,412.5);assert.equal(fromPackages.credits.reliable,true)
 const keyCache='ai_usage_official_cache_v1';store.delete(keyCache);resourceOverride=()=>resource([],0)
 const empty=await read();assert.equal(empty.credits.remaining,null);assert.equal(empty.credits.reliable,false);assert.equal(display(empty),'未返回积分资源包')
 assert.match(empty.credits.summaryNote,/HTTP 403/);assert.doesNotMatch(JSON.stringify(empty),/private/)
 summary=()=>ok({TotalCredits:''});resourceOverride=()=>resource([pkg(1,{CapacityRemainPrecise:null})])
 const partial=await read();assert.match(display(partial),/积分明细不完整/);assert.equal(partial.credits.reliable,false)
 summary=()=>ok({TotalCredits:'300.25'});const corrected=await read();assert.equal(corrected.credits.remaining,300.25);assert.equal(corrected.credits.capacity,null)
 assert.ok(calls.filter(({u})=>u.endsWith(summaryPath)).length>=6);assert.ok(calls.every(({u})=>u.startsWith(host+'/')&&!/checkin|trial|payment/.test(u)))
 console.log('PASS INTL summary: no packages, numeric and zero balance, inconsistent packages, missing summary, denied read, no guessed zero or total')
 reset();console.log('PASS WorkBuddy International: same UID isolated, identity-pending without token replay, region and cookie boundaries, precise credits, UTC, refresh, no checkin or trial, independent logout')
}
async function main(){
 await internationalCases()
 await openCodeCases()
 await openDesignCases()
 reset();handler=loginHandler({pending:1});const d=await api.beginWorkBuddyLogin(()=>true);const p=api.finishWorkBuddyLogin(d,()=>true);await flush();assert.equal(kc.has(KEY),false);assert.equal(timers.size,1);await tick(2000);await p;assert.equal(timers.size,0);assert.equal(d.cancelled,true);assert.deepEqual(Object.keys(d.cookies),[]);assert.equal(api.officialAccounts().length,1);assert.equal(credential().domain,'www.codebuddy.cn');assert.ok(!kc.get(KEY).includes('cookie'));assert.ok(!kc.get(KEY).includes('fixture-state'))
 await login();assert.equal(api.officialAccounts().length,1);await login({uid:'second'});assert.equal(api.officialAccounts().length,2);api.saveAccountOrder(['workbuddy:cn:cli:second','workbuddy:cn:cli:fixture-user'],'official');api.saveWidgetName('workbuddy:cn:cli:second','🦜 私人','official');assert.equal(api.managementAccounts()[0].id,'workbuddy:cn:cli:second');api.logoutOfficial('workbuddy:cn:cli:fixture-user');assert.equal(api.officialAccounts().length,1);assert.equal(api.getWidgetName('workbuddy:cn:cli:second','official'),'🦜 私人')
 console.log('PASS WorkBuddy full CLI profile/state-cookie/pending/success/dedup/multi-account/order/alias/local logout')
 for(const phase of ['state','token','identity']){reset();let release,valid=true;const base=loginHandler();handler=async(u,o)=>{const r=await base(u,o);if(phase==='state'&&u.includes('/auth/state?')||phase==='token'&&u.includes('/auth/token?')||phase==='identity'&&u.includes('/login/account?'))await new Promise(resolve=>release=resolve);return r};let flow;let task=api.beginWorkBuddyLogin(()=>valid).then(d=>{flow=d;return api.finishWorkBuddyLogin(d,()=>valid)});const outcome=task.then(()=>false,()=>true);await flush();assert.ok(release,phase);valid=false;if(flow)api.cancelWorkBuddyLogin(flow);release();assert.equal(await outcome,true);assert.equal(kc.has(KEY),false);assert.equal(timers.size,0)}
 reset();handler=loginHandler({pending:1000});let f=await api.beginWorkBuddyLogin(()=>true);let cancelled=api.finishWorkBuddyLogin(f,()=>true).then(()=>false,()=>true);await flush();api.cancelWorkBuddyLogin(f);assert.equal(await cancelled,true);assert.equal(timers.size,0)
 reset();handler=loginHandler({pending:1000});f=await api.beginWorkBuddyLogin(()=>true);const timeout=api.finishWorkBuddyLogin(f,()=>true).then(()=>false,e=>e.message);await flush();await tick(10*60000);assert.match(await timeout,/超时/);assert.equal(timers.size,0);assert.equal(kc.has(KEY),false)
 for(const dom of ['evil.example','www.workbuddy.ai','www.codebuddy.cn.evil.example','https://www.codebuddy.cn']){reset();handler=loginHandler({dom});f=await api.beginWorkBuddyLogin(()=>true);await assert.rejects(api.finishWorkBuddyLogin(f,()=>true),/域名/);assert.equal(kc.has(KEY),false);assert.ok(!calls.some(c=>c.u.includes('/login/account?')))}
 reset();handler=loginHandler({enterprise:'enterprise-fixture'});f=await api.beginWorkBuddyLogin(()=>true);await assert.rejects(api.finishWorkBuddyLogin(f,()=>true),/个人/)
 for(const bad of [response(403,{code:11217}),response(200,{code:999,msg:'secret-token'}),response(200,{code:0,data:{state:'fixture',authUrl:'https://www.codebuddy.cn@evil.example/login'}}),response(200,{code:0,data:{state:'fixture',authUrl:'https://www.codebuddy.cn:444/login'}})]){reset();handler=async()=>bad;await assert.rejects(api.beginWorkBuddyLogin(()=>true));assert.equal(kc.has(KEY),false)}
 for(const stage of ['token','identity','save']){reset();const base=loginHandler();handler=async(u,o)=>stage==='token'&&u.includes('/auth/token?')?response(403,{msg:'FIXTURE-SECRET'}):stage==='identity'&&u.includes('/login/account?')?ok({uid:'',nickname:'fixture'}):base(u,o);f=await api.beginWorkBuddyLogin(()=>true);if(stage==='save')failSave=true;await assert.rejects(api.finishWorkBuddyLogin(f,()=>true));assert.equal(kc.has(KEY),false);assert.equal(timers.size,0)}
 console.log('PASS cancellation at state/token/identity, late response suppression, timer cleanup, timeout/failure and fixed CN domain boundary')
 reset();await login();let r=await usage();let a=r.data.accounts[0];assert.equal(a.credits.remaining,412.5);assert.equal(a.credits.capacity,500.75);assert.equal(a.credits.used,88.25);assert.equal(a.credits.reliable,true);assert.equal(a.credits.packages[0].expiresAt,'2028-01-01T04:00:00.000Z');assert.notEqual(a.credits.packages[0].cycleEnd,a.credits.packages[0].expiresAt)
 const oldTime=a.credits.fetchedAt;now+=9000;r=await usage(()=>{throw Error('fixture-secret transport')});a=r.data.accounts[0];assert.equal(a.credits.fetchedAt,oldTime);assert.equal(a.credits.remaining,412.5);assert.match(a.credits.error,/网络/);assert.ok(!a.credits.error.includes('secret'));assert.equal(a.available,true)
 reset();await login();r=await usage(b=>resource(b.PageNumber===1?Array.from({length:100},(_,i)=>pkg(i)):[pkg(100)],101));assert.equal(r.data.accounts[0].credits.remaining,412.5*101);assert.equal(calls.filter(c=>c.u.includes('get-user-resource')).length,2)
 const cases=[['invalid precise',[pkg(1,{CapacityRemainPrecise:null})],1],['inconsistent',[pkg(1,{CapacityRemainPrecise:501})],1],['null zero',null,0],['empty',[],0],['missing count',[pkg(1)],undefined],['short page',[pkg(1)],2],['bad row',[null],1],['negative',[pkg(1,{CapacityRemainPrecise:-1})],1],['nan',[pkg(1,{CapacityRemainPrecise:'NaN'})],1],['hex',[pkg(1,{CapacityRemainPrecise:'0x10'})],1]]
 for(const[label,rows,total]of cases){reset();await login();r=await usage(()=>total===undefined?ok({Response:{Data:{Accounts:rows}}}):resource(rows,total));a=r.data.accounts[0];assert.equal(a.credits.reliable,false,label);if(label==='null zero'||label==='empty')assert.equal(a.credits.remaining,null,label);assert.equal(widget.isQuotaExhausted(a),false,label)}
 for(const kind of ['repeat','duplicate','count-change','page-limit']){reset();await login();r=await usage(b=>resource(Array.from({length:100},(_,i)=>pkg(kind==='repeat'?i:kind==='duplicate'?i+(b.PageNumber===1?0:99):i+(b.PageNumber-1)*100)),kind==='count-change'&&b.PageNumber>1?202:kind==='page-limit'?5001:201));assert.equal(r.data.accounts[0].credits.reliable,false,kind);assert.ok(r.data.accounts[0].readError,kind);assert.ok(calls.filter(c=>c.u.includes('get-user-resource')).length<=50)}
 reset();await login();r=await usage(()=>resource([pkg(1,{CycleCapacitySizePrecise:'0.5',CycleCapacityRemainPrecise:'0',CycleCapacityUsedPrecise:'0.5'})]));assert.equal(r.data.accounts[0].credits.remaining,0);assert.equal(widget.isQuotaExhausted(r.data.accounts[0]),true)
 reset();await login();r=await usage(()=>{now+=60000;return resource([pkg(1)])});assert.equal(r.data.accounts[0].credits.reliable,false);assert.match(r.data.accounts[0].readError,/超时/)
 console.log('PASS precise-first/CycleCapacity/zero/empty/unknown/malformed/count/repeat/duplicate/50-page-cap/deadline, full pagination and preserved real timestamps')
 for(const mode of ['near','401','twice401','network','rotation-save']){reset();await login({expires:mode==='near'||mode==='rotation-save'?100:3600});let renew=0,reads=0;const original=credential();handler=async(u,o)=>{assert.equal(await o.handleRedirect({url:'https://evil.example'}),null);if(u.endsWith('/auth/token/refresh')){renew++;assert.equal(new URL(u).hostname,'copilot.tencent.com');assert.equal(o.headers['X-Refresh-Token'],original.refresh);assert.equal(o.headers.Authorization,undefined);assert.equal(o.headers.Cookie,undefined);if(mode==='network')throw Error('fixture-network');return ok({accessToken:'ROTATED',refreshToken:'ROTATED-REFRESH',expiresIn:3600,domain:'www.codebuddy.cn'})}reads++;if(mode==='401'&&reads===1||mode==='twice401'||mode==='network')return response(401,{});assert.equal(o.headers.Authorization,'Bearer '+(renew?'ROTATED':'FIXTURE-ACCESS'));return resource([pkg(1)])};if(mode==='rotation-save')failSave=true;r=await api.loadOfficialUsage();assert.equal(renew,1,mode);if(mode==='network'){assert.equal(r.data.accounts[0].available,true);assert.equal(credential().refresh,original.refresh)}else if(mode==='twice401'){assert.equal(reads,2);assert.equal(r.data.accounts[0].available,false);assert.match(r.data.accounts[0].readError,/凭据失效.*重新登录/)}else if(mode==='rotation-save'){assert.equal(credential().refresh,original.refresh);failSave=false;r=await api.loadOfficialUsage();assert.equal(renew,1,'retry SAVE not old RT');assert.equal(credential().refresh,'ROTATED-REFRESH');assert.equal(r.data.accounts[0].credits.reliable,true)}else{assert.equal(credential().refresh,'ROTATED-REFRESH');assert.equal(r.data.accounts[0].credits.reliable,true)}}
 reset();await login({expires:100});let renew=0;handler=async u=>{if(u.endsWith('/refresh')){renew++;return ok({accessToken:'ROTATED',refreshToken:'ROTATED-REFRESH',expiresIn:3600,domain:'www.workbuddy.ai'})}throw Error('must not bill')};r=await api.loadOfficialUsage();assert.equal(renew,1);assert.equal(credential().access,'FIXTURE-ACCESS');assert.match(r.data.accounts[0].readError,/域名/)
 reset();await login({expires:100});let release;handler=async u=>{if(u.endsWith('/refresh')){await new Promise(resolve=>release=resolve);return ok({accessToken:'ROTATED',refreshToken:'ROTATED-REFRESH',expiresIn:3600})}throw Error('must not bill')};let loading=api.loadOfficialUsage();await flush();api.logoutOfficial(credential().id);release();r=await loading;assert.equal(api.officialAccounts().length,0);assert.equal(r.data.accounts.length,0)
 reset();await login({expires:100});let rotate=0;handler=async u=>{if(u.endsWith('/refresh')){rotate++;return ok({accessToken:'ROTATED',refreshToken:'ROTATED-REFRESH',expiresIn:10})}throw Error('must not bill')};failSave=true;await api.loadOfficialUsage();now+=11000;failSave=false;r=await api.loadOfficialUsage();assert.equal(rotate,1);assert.equal(r.data.accounts[0].available,false);api.logoutOfficial(credential().id)
 reset();await login({expires:100});let concurrent=0,releaseRefresh;handler=async u=>{if(u.endsWith('/refresh')){concurrent++;await new Promise(resolve=>releaseRefresh=resolve);return ok({accessToken:'ROTATED',refreshToken:'ROTATED-REFRESH',expiresIn:3600})}return resource([pkg(1)])};const load1=api.loadOfficialUsage(),load2=api.loadOfficialUsage();await flush();assert.equal(concurrent,1);releaseRefresh();await Promise.all([load1,load2]);assert.equal(credential().refresh,'ROTATED-REFRESH')
 assert.notEqual(api.fmtWorkBuddyNumber(0.00000001),'0')
 console.log('PASS near-expiry/401 bounded single refresh, rotation/save-only retry/expired candidate/concurrent single-flight, network != invalid credentials, domain boundary, logout during renewal cannot resurrect')
 const snapshot={status:'known',scope:'personal',unit:'credits',complete:true,fetchedAt:now-300000,credits:{scope:'personal',unit:'credits',reliable:true,remaining:12.75,capacity:20,used:7.25},packages:[{name:'fixture',remaining:12.75,expiresAt:'2028-01-01T00:00:00Z',cycleEnd:'2027-12-01T00:00:00Z'}]}
 reset();api.saveSource('parrot');api.saveConfig('https://fixture-parrot.test','FIXTURE-MANAGEMENT');let missing=false,failed=false;handler=async(u,o)=>{if(u.endsWith('/auth/sessions')){assert.equal(o.method,'POST');return response(201,{data:{credential:'FIXTURE-SESSION'}})}assert.equal(o.method,undefined);if(u.includes('/oauth/accounts?pageSize'))return response(200,{data:{items:[{accountId:'wb-parrot',provider:'workbuddy',enabled:true,available:true},{accountId:'claude-parrot',provider:'claude',enabled:true,available:true}]}});if(u.endsWith('/oauth/accounts/wb-parrot'))return failed?response(404,{}):response(200,{data:missing?{}:{workbuddy:snapshot}});if(u.endsWith('/oauth/accounts/claude-parrot'))return response(200,{data:{usageWindows:[{name:'fiveHour',remainingPercent:88}]}});if(u.includes('/channels?'))return response(404,{});if(u.includes('/statistics'))return response(200,{data:{}});throw Error('unexpected Parrot request '+u)}
 r=await api.loadUsage();a=r.data.accounts.find(x=>x.provider==='workbuddy');assert.ok(a);assert.equal(a.credits.remaining,12.75);assert.equal(a.credits.fetchedAt,snapshot.fetchedAt);missing=true;r=await api.loadUsage();a=r.data.accounts.find(x=>x.provider==='workbuddy');assert.equal(a.credits.fetchedAt,snapshot.fetchedAt);assert.match(a.credits.error,/未提供/);failed=true;r=await api.loadUsage();assert.ok(r.data.accounts.some(x=>x.provider==='claude'));assert.equal(r.data.accounts.find(x=>x.provider==='workbuddy').credits.remaining,12.75);assert.ok(calls.every(c=>new URL(c.u).hostname==='fixture-parrot.test'))
 for(const status of ['partial','unknown','empty'])assert.equal(api.mapWorkBuddySnapshot({...snapshot,status}).reliable,false)
 assert.equal(api.mapWorkBuddySnapshot({...snapshot,scope:'enterprise'}).reliable,false);assert.equal(api.mapWorkBuddySnapshot({...snapshot,fetchedAt:9e15}).fetchedAt,null)
 console.log('PASS Parrot existing session grant + GET details only, camelCase credit snapshot, actual timestamp and missing/old/404 fallback without harming Claude')
 reset();api.saveSource('sub2api');api.saveSub2APIConfig('https://fixture-sub.test','FIXTURE-ADMIN','Asia/Shanghai');handler=async(u,o)=>{assert.equal(o.method,undefined);if(u.includes('/accounts?'))return response(200,{code:0,data:{items:[{id:1,platform:'workbuddy',type:'oauth'},{id:2,platform:'openai',type:'apikey',name:'WorkBuddy'}],total:2,pages:1}});return response(200,{code:0,data:{}})};r=await api.loadUsage();assert.equal(r.data.accounts.length,0);assert.ok(calls.every(c=>new URL(c.u).hostname==='fixture-sub.test'))
 console.log('PASS official Sub2API does not mistake WorkBuddy platform or generic OpenAI API channel for support')
 reset();await login();r=await usage();a=r.data.accounts[0];const base={today:null,month:null,todayByFamily:{},monthByFamily:{},fetchedAt:now,accounts:[a]}
 const color=api.workBuddyBrandImage();assert.equal(color.sha,'d754e214fd6fefa8bb3442d9781c4febd55e7bc97f57e201d04ccf351e0d8d5c');assert.equal(widget.ProviderIcon({provider:'workbuddy',size:17}).type,'Image');assert.equal(widget.ProviderIcon({provider:'workbuddy',size:17}).props.image,color);assert.equal(widget.ProviderIcon({provider:'workbuddy',size:17}).props.renderingMode,'original');const gray=api.workBuddyBrandImage(true);assert.equal(gray.light.sha,'7337e79db918d8a96d535e003e6791294082be84b2b3d5e3e447aedf3dd47f21');assert.equal(gray.dark.sha,'bf11a0a54e90d449a6c6e8b701a81a753257c937a3849ebd5fdcfe5ee1a7fef9');assert.equal(widget.ProviderIcon({provider:'workbuddy',size:17,muted:true}).props.image,gray);assert.equal(widget.ProviderIcon({provider:'workbuddy',size:17,muted:true}).props.renderingMode,'original');assert.equal(api.workBuddyBrandImage(),color)
 for(const provider of ['workbuddy','claude','codex','deepseek']){const row=walk(app.AccountLine({index:3,provider,name:'fixture'}));const image=row.find(x=>x?.type==='Image');if(provider==='workbuddy'){assert.ok(image);assert.equal(image.props.image,color);assert.equal(image.props.renderingMode,'original');assert.ok(!row.some(x=>x?.type==='SVG'))}else{assert.ok(!image);assert.ok(row.some(x=>x?.type==='SVG'));}}
 for(const source of ['official','parrot']){api.saveSource(source);if(source==='parrot')store.set('ai_usage_cache_v1',base);states=[];effects=[];const before=calls.length;const rows=render();assert.ok(rows.some(x=>x?.type==='Image'&&x.props.image===color&&x.props.renderingMode==='original'));assert.ok(!rows.some(x=>typeof x==='string'&&x.includes('真实采集时间')));assert.equal(calls.length,before);const order=walk(app.AccountOrderPage({source,onSaved:()=>{}}));assert.ok(order.some(x=>x?.type==='Image'&&x.props.image===color&&x.props.renderingMode==='original'));assert.equal(calls.length,before);const zeroAccount={...a,credits:{...a.credits,remaining:0,used:a.credits.capacity}};store.set(source==='official'?'ai_usage_official_cache_v1':'ai_usage_cache_v1',{...base,accounts:[zeroAccount]});states=[];const zeroRows=render();assert.ok(zeroRows.some(x=>x?.type==='Image'&&x.props.image===color&&x.props.renderingMode==='original'),'account list must stay color even with reliable zero');assert.equal(api.cachedAccounts()[0].credits.fetchedAt,a.credits.fetchedAt);assert.equal(calls.length,before)}api.saveSource('official')
 for(const family of ['systemSmall','systemMedium','systemLarge','accessoryRectangular','accessoryCircular','accessoryInline'])for(const count of [1,2,3,4])for(const mode of ['known','zero','unknown','partial','failed']){scripting.Widget.family=family;scripting.Widget.displaySize=family==='systemSmall'?{width:160,height:160}:family==='systemMedium'?{width:360,height:170}:family==='systemLarge'?{width:360,height:380}:{width:160,height:76};const credits=mode==='zero'?{...a.credits,remaining:0}:mode==='unknown'?undefined:mode==='partial'?{...a.credits,reliable:false,status:'partial'}:mode==='failed'?{...a.credits,error:'fixture failure'}:a.credits;const account={...a,credits};const tree=walk(widget.Root({data:{...base,accounts:Array.from({length:count},(_,i)=>({...account,id:'widget-fixture-'+i}))},stale:false,error:null}));const text=tree.filter(x=>typeof x==='string').join(' ');assert.ok(/积分|未提供/.test(text),family+mode);assert.ok(!text.includes('采集'),family+mode);assert.ok(!/5 h|7 d|5h|周 /.test(text),family+mode);assert.equal(widget.isQuotaExhausted(account),mode==='zero');if(family==='systemSmall'||family==='systemMedium'||family==='systemLarge'||family==='accessoryRectangular'){assert.ok(text.includes(credits?.reliable?'已用':'剩余积分 未提供'));assert.equal(text.includes('已用'),!!credits?.reliable);assert.ok(mode==='unknown'||text.includes('到期'));assert.ok(!text.includes('采集'));assert.ok(tree.some(x=>x?.type==='Image'&&x.props.systemName==='arrow.triangle.2.circlepath')||family==='accessoryRectangular');assert.ok(text.includes(api.fmtTime(base.fetchedAt))||family==='accessoryRectangular');const images=tree.filter(x=>x?.type==='Image'&&x.props.image);for(const image of images){assert.equal(image.props.renderingMode,'original');assert.equal(image.props.image,mode==='zero'?gray:color)}}}
 now+=4000000; // WorkBuddy is expired; merely opening App must still NOT renew.
 for(const source of ['official','parrot','sub2api']){api.saveSource(source);states=[];effects=[];const before=calls.length;const beforeKC=JSON.stringify([...kc]);render();const cleanups=effects.map(fn=>fn()).filter(fn=>typeof fn==='function');await flush();assert.equal(calls.length,before);assert.equal(JSON.stringify([...kc]),beforeKC);cleanups.forEach(fn=>fn())}
 console.log('PASS all six widget families x four account counts x five credit states, dedicated credits/no quota windows, original-mode offline official PNG, reliable zero gray, no widget collection time/App collection time retained, App open zero network')
 reset();handler=loginHandler();let tree=render();tree.find(x=>x?.type==='Picker'&&x.props.title==='').props.onChanged('workbuddy');tree=render();await button(tree,'添加账号').props.action();tree=render();assert.ok(!tree.some(x=>typeof x==='string'&&x.includes('国内个人账号 · 客户端私有协议')));handler=loginHandler();await button(tree,'点击登录').props.action();assert.equal(browserClosed,1);assert.equal(disposed,1);assert.equal(api.officialAccounts().length,1);assert.equal(timers.size,0)
 for(const action of ['cancel','source','provider','exit','browser']){reset();handler=loginHandler();tree=render();tree.find(x=>x?.type==='Picker'&&x.props.title==='').props.onChanged('workbuddy');await button(render(),'添加账号').props.action();let tokenRelease;const baseHandler=handler;handler=async(u,o)=>{if(u.includes('/auth/token?'))await new Promise(resolve=>tokenRelease=resolve);return baseHandler(u,o)};const task=button(render(),'点击登录').props.action();await flush();assert.ok(tokenRelease,action);tree=render();if(action==='cancel')button(tree,'取消登录').props.action();if(action==='source')await tree.find(x=>x?.type==='Picker'&&(x.props.title==='账号来源'||x.props.label?.props?.title==='账号来源')).props.onChanged('sub2api');if(action==='provider')tree.find(x=>x?.type==='Picker'&&x.props.title==='').props.onChanged('deepseek');if(action==='exit'){for(const cleanup of effects.map(fn=>fn()).filter(fn=>typeof fn==='function'))cleanup()}if(action==='browser')closeBrowser();await flush();tokenRelease();await task;await flush();assert.equal(api.officialAccounts().length,0,action);assert.equal(timers.size,0,action);assert.equal(disposed,1,action);if(action==='browser'||action==='cancel'){const nodes=render();assert.ok(!nodes.some(x=>typeof x==='string'&&x.includes('WorkBuddy登录已取消，请重新登录')));assert.ok(!nodes.some(x=>x?.type==='Text'&&x.props.foregroundStyle==='systemRed'));assert.equal(button(nodes,'添加账号').props.disabled,false)}}
 reset();handler=loginHandler();tree=render();tree.find(x=>x?.type==='Picker'&&x.props.title==='').props.onChanged('workbuddy');let stateRelease;const stateHandler=handler;handler=async(u,o)=>{await new Promise(resolve=>stateRelease=resolve);return stateHandler(u,o)};const preparing=button(render(),'添加账号').props.action();await flush();button(render(),'取消登录').props.action();stateRelease();await preparing;assert.equal(api.officialAccounts().length,0);assert.ok(!render().some(x=>x?.type==='Button'&&x.props.title==='点击登录'))
 reset();handler=loginHandler();tree=render();tree.find(x=>x?.type==='Picker'&&x.props.title==='').props.onChanged('workbuddy');await button(render(),'添加账号').props.action();failSave=true;await button(render(),'点击登录').props.action();assert.equal(api.officialAccounts().length,0);assert.equal(browserClosed,1);assert.equal(disposed,1);assert.ok(render().some(x=>typeof x==='string'&&x.includes('钥匙串保存失败')));assert.equal(timers.size,0)
 console.log('PASS actual SettingsView WorkBuddy service choice, success auto dismiss AFTER save; preparation/cancel/source/provider/exit/browser-close suppress late saves; Keychain failure not mistaken for success, resources cleaned')
 // Real upstream read-only status fields, no synthetic endpoint.
 for(const mode of ['yes','no','missing','string','inactive','failure','401','fallback','cross-midnight']){
  reset();await login();let seen=[];if(mode==='cross-midnight')now=Date.parse('2027-01-01T15:59:59.900Z');
  handler=async(u,o)=>{const route=new URL(u).pathname;seen.push(route);assert.equal(o.method,'POST');assert.equal(await o.handleRedirect({url:'https://evil.test'}),null);assert.equal(o.headers.Cookie,undefined);
   if(route.endsWith('/get-user-resource'))return resource([pkg(1)]);
   assert.ok(['/v2/billing/meter/checkin-activity-status','/v2/billing/meter/checkin-status'].includes(route),'never action endpoint');assert.equal(o.body,'{}');
   if(mode==='fallback'&&route.endsWith('/checkin-activity-status'))return response(404,{});
   if(mode==='failure')throw Error('fixture network');if(mode==='401')return response(401,{});
   if(mode==='cross-midnight')now+=200;
   return ok(mode==='missing'?{}:{active:mode!=='inactive',todayCheckedIn:mode==='string'?'false':mode!=='no'});
  };
  const result=await api.loadOfficialUsage(),account=result.data.accounts[0];assert.equal(account.credits.remaining,412.5);assert.equal(account.credits.reliable,true);assert.equal(account.available,true);assert.equal(account.readError,undefined);assert.equal(api.officialAccounts().length,1);
  const label=api.fmtWorkBuddyCheckin(account.credits.checkin);assert.equal(label,mode==='yes'||mode==='fallback'?'已签到':mode==='no'?'未签到':['failure','401','cross-midnight'].includes(mode)?'签到未知（查询失败）':'签到未知');assert.equal(seen.filter(x=>x.endsWith('/checkin-status')).length,mode==='fallback'?1:0);
  if(mode==='yes'||mode==='no'){const before=calls.length;states=[];effects=[];assert.ok(render().includes(label));assert.equal(calls.length,before);now+=86400000;assert.equal(api.fmtWorkBuddyCheckin(account.credits.checkin),'签到未知（旧缓存）');}
 }
 now=Date.parse('2027-01-02T16:00:00Z');assert.equal(api.workBuddyDay(now),'2027-01-03');assert.equal(api.workBuddyDay(now-1),'2027-01-02');
 for(const raw of [{todayCheckedIn:true},{todayCheckedIn:false},{todayCheckedIn:'false'},{},null]){
  const mapped=api.mapWorkBuddySnapshot({...snapshot,checkin:{...raw,observedAt:now,active:true}});assert.equal(api.fmtWorkBuddyCheckin(mapped.checkin),raw?.todayCheckedIn===true?'已签到':raw?.todayCheckedIn===false?'未签到':'签到未知');
 }
 assert.equal(api.fmtWorkBuddyCheckin(api.mapWorkBuddySnapshot({...snapshot,checkin:{todayCheckedIn:true,observedAt:now-86400000}}).checkin),'签到未知（旧缓存）');
 assert.equal(api.fmtWorkBuddyCheckin(api.mapWorkBuddySnapshot({...snapshot,checkin:{todayCheckedIn:true},fetchedAt:now}).checkin),'签到未知');
 assert.equal(api.fmtWorkBuddyCheckin(api.mapWorkBuddySnapshot({...snapshot,checkin:{todayCheckedIn:true,observedAt:now},errors:{checkin:{kind:'network'}}}).checkin),'签到未知（查询失败）');
 assert.equal(api.fmtWorkBuddyCheckin(api.mapWorkBuddySnapshot(snapshot).checkin),'签到未知');
 assert.equal(api.fmtWorkBuddyCheckin(api.workBuddyCheckin({today_checked_in:true},now+1)),'签到未知');
 for(const mode of ['yes','no','old','missing','failed']){
  reset();api.saveSource('parrot');api.saveConfig('https://fixture-parrot.test','FIXTURE-MANAGEMENT');
  handler=async(u,o)=>{assert.equal(new URL(u).hostname,'fixture-parrot.test');if(u.endsWith('/auth/sessions'))return response(201,{data:{credential:'FIXTURE-SESSION'}});assert.equal(o.method,undefined,'Parrot data is GET only');assert.ok(!/refresh-status|checkin|claim/.test(u),'never remote action');if(u.includes('/oauth/accounts?pageSize'))return response(200,{data:{items:[{accountId:'wb',provider:'workbuddy',enabled:true,available:true}]}});if(u.endsWith('/oauth/accounts/wb'))return response(200,{data:{workbuddy:{...snapshot,checkin:mode==='missing'?undefined:{active:true,todayCheckedIn:mode!=='no',observedAt:mode==='old'?now-86400000:now},errors:mode==='failed'?{checkin:{kind:'network'}}:{}}}});if(u.includes('/channels?'))return response(404,{});if(u.includes('/statistics'))return response(200,{data:{}});throw Error('unexpected GET '+u)};
  const account=(await api.loadUsage()).data.accounts[0];assert.equal(account.credits.remaining,12.75);assert.equal(api.fmtWorkBuddyCheckin(account.credits.checkin),mode==='yes'?'已签到':mode==='no'?'未签到':mode==='old'?'签到未知（旧缓存）':mode==='failed'?'签到未知（查询失败）':'签到未知');
  if(mode==='yes'){const original=handler;handler=async(u,o)=>u.endsWith('/oauth/accounts/wb')?response(404,{}):original(u,o);const failedAccount=(await api.loadUsage()).data.accounts[0];assert.equal(failedAccount.credits.remaining,12.75);assert.equal(api.fmtWorkBuddyCheckin(failedAccount.credits.checkin),'签到未知（查询失败）','failed/missing detail must not carry previous checked-in as current');}
 }
 const shape={id:'layout',provider:'workbuddy',name:'Fixture',enabled:true,available:true,fiveHour:{},sevenDay:{},credits:{...snapshot.credits,packages:[],status:'known',complete:true,fetchedAt:now,checkin:api.workBuddyCheckin({todayCheckedIn:true},now)}};
 {
  const sample={...shape,credits:{...shape.credits,reliable:true,remaining:3899.75,used:100.25,capacity:4000}}
  const other={...shape,id:'peer',provider:'openai',credits:undefined}
  for(const realm of ['cn','global'])for(const [family,width,height,max] of [['systemSmall',158,158,2],['systemMedium',349,164,4],['systemLarge',358,376,4],['systemExtraLarge',720,376,4],['accessoryRectangular',158,76,1]]){
   scripting.Widget.family=family;scripting.Widget.displaySize={width,height};scripting.Widget.parameter=''
   for(let count=1;count<=max;count++)for(let slot=0;slot<count;slot++){
    const accounts=Array.from({length:count},(_,i)=>i===slot?{...sample,credits:{...sample.credits,realm}}:{...other,id:'peer-'+i})
    const nodes=walk(widget.Root({data:{accounts,fetchedAt:now},error:null}))
    const points=nodes.filter(n=>n?.type==='Text'&&typeof n.props.children==='string'&&n.props.children.startsWith('剩余积分 '))
    assert.equal(points.length,1);assert.equal(points[0].props.children,'剩余积分 3899.75 · 已用 2.51%')
    assert.equal(points[0].props.lineLimit,1);assert.equal(points[0].props.minScaleFactor,0.65)
    assert.equal(points[0].props.font,family.includes('Large')?11:10)
   }
  }
  const details=walk(app.AccountCacheSections({account:sample,source:'official'}))
  assert.ok(details.includes('已用 2.51%（100.25 / 4,000.00）'))
  assert.equal(api.fmtWorkBuddyUsed(0,100,'percent'),'已用 0.00%')
  for(const [used,total] of [[0,0],[null,100],[2,null],[NaN,100],[-1,100]])assert.equal(api.fmtWorkBuddyUsed(used,total,'percent'),'')
  console.log('PASS WorkBuddy CN/INTL: compact credits in all desktop slots and rectangular lock screen; full usage in details')
 }
 for(const family of ['systemSmall','systemMedium','systemLarge','systemExtraLarge','accessoryRectangular']){
  scripting.Widget.family=family;scripting.Widget.parameter='';scripting.Widget.displaySize={width:358,height:376}
  const credits={...shape.credits,capacity:500,used:200,remaining:300,reliable:true}
  const show=c=>walk(widget.Root({data:{accounts:[{...shape,credits:c}],fetchedAt:now},error:null})).filter(x=>typeof x==='string')
  assert.ok(show(credits).includes('剩余积分 300.00 · 已用 40.00%'),family)
  for(const realm of ['cn','global']){
   const noTotal=show({...credits,realm,capacity:null,used:null})
   assert.ok(noTotal.includes('剩余积分 300.00'));assert.doesNotMatch(noTotal.join(' '),/已用/)
  }
  const conflict={...credits,realm:'global',complete:false,remaining:0,capacity:null,used:null,packages:[{name:'mismatched',remaining:9,expiresAt:'2028-01-08T00:00:00Z'}]}
  const text=show(conflict).join(' ');assert.match(text,/剩余积分 0.00/);assert.doesNotMatch(text,/9.00积分|积分 到期/)
  const detail=walk(app.AccountCacheSections({account:{...shape,credits:conflict},source:'official'})).filter(x=>typeof x==='string').join(' ')
  assert.doesNotMatch(detail,/mismatched|剩余 9.00/)
  assert.match(show({...conflict,complete:true,remaining:9}).join(' '),/9.00积分 到期/)
 }
 for(const state of [true,false,null]){
  const account={...shape,credits:{...shape.credits,checkin:api.workBuddyCheckin({todayCheckedIn:state},now)}};
  const rows=widget.CreditsRows({acc:account});const children=rows.props.children.filter(Boolean);assert.equal(children[0].props.children,'账户: 个人 · 中国区 | '+api.fmtWorkBuddyCheckin(account.credits.checkin));assert.equal(children[1].props.children,`剩余积分 ${account.credits.remaining.toFixed(2)} · 已用 ${(account.credits.used/account.credits.capacity*100).toFixed(2)}%`);assert.equal(children[0].props.font,children[1].props.font);assert.equal(children.filter(x=>String(x.props.children).includes('签到')).length,1);assert.ok(String(children[2].props.children).includes('有效期'));assert.equal(children[2].props.font,children[0].props.font);assert.equal(children[2].props.fontWeight,children[0].props.fontWeight);assert.equal(children[2].props.monospacedDigit,children[0].props.monospacedDigit);assert.ok(!children.some(x=>String(x.props.children).startsWith('已用 ')));assert.equal(rows.props.spacing,6);assert.equal(widget.CreditsRows({acc:account,compact:true}).props.spacing,3);
  for(const family of ['systemSmall','systemMedium','systemLarge','accessoryRectangular']){scripting.Widget.family=family;scripting.Widget.displaySize=family==='systemSmall'?{width:160,height:160}:family==='systemLarge'?{width:360,height:380}:{width:360,height:170};const tree=walk(widget.Root({data:{accounts:[account,{...account,id:'other',credits:{...account.credits,checkin:api.workBuddyCheckin({todayCheckedIn:state===true?false:true},now)}}],fetchedAt:now},stale:false,error:null}));assert.ok(tree.includes('账户: 个人 · 中国区 | '+api.fmtWorkBuddyCheckin(account.credits.checkin)));assert.equal(tree.filter(x=>typeof x==='string'&&x.includes('签到')).length,family==='accessoryRectangular'?1:2);assert.ok(!tree.filter(x=>typeof x==='string').join(' ').includes('采集'));}
 }
 for(const [remaining,expected] of [[3682.890000001,'3682.89'],[12.346,'12.35'],[12.344,'12.34'],[0,'0.00'],[1500,'1500.00']]){const rows=widget.CreditsRows({acc:{...shape,credits:{...shape.credits,reliable:true,remaining}}});assert.ok(rows.props.children.filter(Boolean)[1].props.children.startsWith('剩余积分 '+expected+' · 已用 '));}
 for(const [expRemaining,expected] of [[3682.890000001,'3682.89积分 到期'],[12.346,'12.35积分 到期'],[12.344,'12.34积分 到期'],[1500,'1500.00积分 到期']]){const rows=widget.CreditsRows({acc:{...shape,credits:{...shape.credits,reliable:true,packages:[{name:'pkg',remaining:expRemaining,capacity:expRemaining+1,used:1,expiresAt:'2028-01-08T00:00:00Z',cycleEnd:'2028-01-05T00:00:00Z'}]}}});const expiryText=rows.props.children.filter(Boolean)[2].props.children;assert.ok(expiryText.startsWith(expected),expiryText);}
 for(const family of ['systemLarge','systemExtraLarge']) for(const height of [360,376,380]) {
  scripting.Widget.family=family;scripting.Widget.displaySize={width:358,height};scripting.Widget.parameter='';
  const accounts=[...Array.from({length:3},(_,i)=>({...shape,id:'quota-'+i,provider:i===2?'claude':'openai'})),shape];
  const root=widget.Root({data:{accounts,fetchedAt:now},stale:false,error:null});assert.equal(root.type,'ZStack');assert.equal(root.props.children[0].props.padding.bottom,8);assert.equal(root.props.padding.vertical,12);assert.equal(root.props.children[1].props.children[1].props.offset.x,3);assert.equal(root.props.children[1].props.children[1].props.offset.y,6);
  const tree=walk(root),credits=tree.find(x=>x?.type==='VStack'&&x.props?.frame?.alignment==='leading'&&x.props?.children?.[0]?.props?.children==='账户: 个人 · 中国区 | 已签到');assert.ok(credits);assert.equal(credits.props.frame.maxWidth,'infinity');assert.equal(credits.props.frame.height,43);assert.equal(credits.props.spacing,0);assert.equal(credits.props.children[0].props.font,11);assert.equal(credits.props.children[2].props.font,11);assert.equal(credits.props.children[4].props.frame.height,13);assert.equal(credits.props.children[4].props.children.props.font,11);assert.equal(tree.filter(x=>x?.type==='Button'&&x.props.intent).length,1);
  const quotaRoot=widget.Root({data:{accounts:accounts.slice(0,3),fetchedAt:now},stale:false,error:null});assert.equal(quotaRoot.type,'ZStack');assert.equal(quotaRoot.props.children[0].props.padding.bottom,8);
  const footer=root.props.children[1];for(const other of ['systemSmall','systemMedium']){scripting.Widget.family=other;const otherRoot=widget.Root({data:{accounts,fetchedAt:now},stale:false,error:null});assert.deepEqual(JSON.parse(JSON.stringify(otherRoot.props.children[1])),JSON.parse(JSON.stringify(footer)));}scripting.Widget.family=family;
 }
 console.log('PASS Large/ExtraLarge mixed four-account WorkBuddy full-width leading rows, preserved font, 8pt content reservation + footer tree identical to Small/Medium; same reservation without WorkBuddy; NOT native pixel proof');
 for(const [family,count,shift] of [['systemMedium',4,0],['systemMedium',3,0],['systemMedium',2,0],['systemMedium',1,0],['systemSmall',2,0],['systemSmall',1,0],['systemLarge',4,0]]) {
  scripting.Widget.family=family;scripting.Widget.parameter='';scripting.Widget.displaySize={width:358,height:family==='systemLarge'?376:170};
  const accounts=[...Array.from({length:count-1},(_,i)=>({...shape,id:'align-'+i,provider:'claude'})),shape];const tree=walk(widget.Root({data:{accounts,fetchedAt:now},stale:false,error:null}));
  const expiry=tree.find(x=>x?.type==='Text'&&x.props.children==='有效期未提供');assert.ok(expiry);assert.equal(expiry.props.offset?.y??0,shift);assert.equal(expiry.props.offset?.x??0,0);const points=tree.find(x=>x?.type==='Text'&&typeof x.props.children==='string'&&x.props.children.startsWith('剩余积分 '));const profile=tree.find(x=>x?.type==='Text'&&typeof x.props.children==='string'&&x.props.children.startsWith('账户: 个人'));assert.ok(points);assert.ok(profile);assert.equal(profile.props.offset?.y??0,0);assert.equal(points.props.offset?.y??0,shift/2);assert.equal((points.props.offset?.y??0)-(profile.props.offset?.y??0),(expiry.props.offset?.y??0)-(points.props.offset?.y??0));assert.equal(expiry.props.font,family==='systemLarge'?11:10);assert.equal(tree.filter(x=>x?.type==='Button'&&x.props.intent).length,1);
  if(family==='systemMedium'||family==='systemSmall'){
   const panel=tree.find(x=>x?.type==='VStack'&&x.props.children?.[0]===profile)
   assert.equal(panel.props.frame.height,family==='systemMedium'?41:56.5);assert.equal(panel.props.spacing,0)
   const lines=panel.props.children;assert.equal(lines[1].type,'Spacer');assert.equal(lines[3].type,'Spacer')
   assert.equal(lines[2],points);assert.equal(lines[4].props.children,expiry);assert.equal(lines[4].props.offset.y,5/3)
  }
 }
 console.log('PASS Medium (1–4) equal flexible gaps and shared caption edge; Small (1–2) shares flexible text layout; text font/content, Large and footer preserved; NOT native pixel proof');
 const creditsTree=(family,accounts)=>{scripting.Widget.family=family;scripting.Widget.displaySize=family==='systemSmall'?{width:170,height:170}:{width:358,height:170};scripting.Widget.parameter='';return walk(widget.Root({data:{accounts,fetchedAt:now},stale:false,error:null})).find(x=>x?.type==='VStack'&&x.props.children?.[0]?.props?.children==='账户: 个人 · 中国区 | 已签到')};
 const peer={...shape,id:'small-peer',provider:'claude'};const smallCredits=creditsTree('systemSmall',[shape]);
 for(const accounts of [[shape],[shape,peer],[peer,shape],[shape,{...shape,id:'small-wb2'}]]){
  const small=creditsTree('systemSmall',accounts);assert.deepEqual(JSON.parse(JSON.stringify(small)),JSON.parse(JSON.stringify(smallCredits)))
  const texts=x=>walk(x).filter(t=>t?.type==='Text').map(t=>[t.props.children,t.props.font,t.props.foregroundStyle]);
  assert.deepEqual(texts(small),texts(creditsTree('systemMedium',accounts)))
 }
 console.log('PASS Small single/dual WorkBuddy identical layout and same text, fonts and colours as Medium');
 for(const family of ['systemSmall','systemMedium','systemLarge','systemExtraLarge','accessoryRectangular','accessoryCircular','accessoryInline'])for(const provider of ['claude','openai'])for(const count of [1,2,3,4]){scripting.Widget.family=family;scripting.Widget.parameter='';scripting.Widget.displaySize={width:358,height:family==='systemLarge'?376:170};const quota={...shape,provider,credits:undefined};const strings=walk(widget.Root({data:{accounts:Array.from({length:count},(_,i)=>({...quota,id:'labels-'+i})),fetchedAt:now},stale:false,error:null})).filter(x=>typeof x==='string');assert.ok(strings.some(x=>x.includes('5h')),family);assert.ok(!strings.some(x=>/5 h|7 d/.test(x)),family);if(family!=='accessoryCircular'&&family!=='accessoryInline')assert.ok(strings.includes('7d'),family);}
 console.log('PASS 5h/7d without spaces across all seven widget families, both quota providers and 1-4 accounts');
 for(const family of ['systemSmall','systemMedium','systemLarge','systemExtraLarge','accessoryRectangular'])for(const reset of [null,new Date(now+3600000).toISOString(),new Date(now+31*86400000).toISOString()]){scripting.Widget.family=family;scripting.Widget.parameter='';scripting.Widget.displaySize={width:358,height:376};const account={...shape,provider:'claude',credits:undefined,fiveHour:{remainingPercent:87,resetsAt:reset},sevenDay:{remainingPercent:65,resetsAt:new Date(now+123*86400000).toISOString()}};const headers=walk(widget.Root({data:{accounts:[account],fetchedAt:now},stale:false,error:null})).filter(x=>x?.type==='HStack'&&['5h','7d'].includes(x.props.children?.[0]?.props?.children));assert.equal(headers.length,2);assert.equal(headers[0].props.spacing,headers[1].props.spacing);assert.equal(headers[0].props.spacing,0);for(const h of headers){assert.equal(h.props.children[0].props.frame,undefined);assert.equal(h.props.children[1].props.frame,undefined);}for(const header of headers){const time=header.props.children[1];assert.ok(/^ · [^ ]/.test(time.props.children));assert.ok(/^(5h|7d) · [^ ]/.test(header.props.children[0].props.children+time.props.children));assert.equal(time.props.monospaced,true);assert.equal(time.props.font,header.props.children[0].props.font);assert.equal(time.props.minScaleFactor, family.includes("Large") ? 0.74 : undefined);}}
 console.log('PASS quota label/dot/countdown literal single spaces around dot, no fixed-width padding/layout gap, monospaced unscaled text, missing/short/long countdowns, all row-based widget families');
 for(const family of ['accessoryCircular','accessoryInline']){scripting.Widget.family=family;const text=walk(widget.Root({data:{accounts:[shape],fetchedAt:now},stale:false,error:null})).filter(x=>typeof x==='string').join(' ');assert.ok(text.includes('积分'));assert.ok(!text.includes('签到'),'single-line/circular preserve primary value without pretending multiple rows');}
 console.log('PASS 1.11.2 read-only status yes/no/unknown/failure/401/404 fallback/midnight; Parrot GET snapshots/old server/errors; observation day; final standalone row; App zero network; no actions')
 assert.ok(calls.every(c=>!/(?:refresh-status|trial|claim)/i.test(c.u))); // Unified detail editor: username section always first, only local cache below.
 for(const source of ['official','parrot','sub2api'])for(const provider of ['workbuddy','codex','claude','deepseek'])for(const state of ['known','missing','failed','old']){
  reset();api.saveSource(source);const at=state==='old'?now-86400000:now;
  const account={id:'shared-detail',name:'Remote name',provider,enabled:true,available:true,fiveHour:{usedPercent:12.34,remainingPercent:87.66,resetsAt:'2028-01-02T03:04:05Z'},sevenDay:{usedPercent:35,remainingPercent:65,resetsAt:'2028-01-07T03:04:05Z'},resetCredits:2,
   credits:{remaining:12.75,capacity:20,used:7.25,reliable:true,status:'known',complete:true,fetchedAt:at,packages:[{name:'Real resource',remaining:12.75,capacity:20,used:7.25,expiresAt:'2028-01-08T00:00:00Z',cycleEnd:'2028-01-05T00:00:00Z'}],checkin:api.workBuddyCheckin({todayCheckedIn:true},at)},
   balance:{money:[{currency:'CNY',total:'1.234',toppedUp:'1.000',granted:'0.234',weekCost:'0.006'},{currency:'USD',total:'2.345',toppedUp:null,granted:null,weekCost:null}],fetchedAt:at,auth:'网页Token',available:false,stale:state==='old',weekStale:state==='old',weekFetchedAt:at,error:null}};
  if(state==='missing'){account.fiveHour={usedPercent:null,remainingPercent:null,resetsAt:null};account.sevenDay={...account.fiveHour};account.resetCredits=null;delete account.credits;delete account.balance;}
  if(state==='failed'){account.readError='fixture read failure/previous snapshot';account.credits.error=account.readError;account.credits.checkin=api.workBuddyCheckin(null,null,'fixture');account.balance.error=account.readError;account.balance.stale=true;}
  const cacheKey=source==='official'?'ai_usage_official_cache_v1':source==='sub2api'?'ai_usage_sub2api_quota_v1':'ai_usage_cache_v1';store.set(cacheKey,{accounts:[account],fetchedAt:at});
  let saved=0,dismissed=0,reloaded=0;const originalNav=scripting.Navigation,originalReload=scripting.Widget.reloadAll;scripting.Navigation={...originalNav,useDismiss:()=>()=>{dismissed++}};scripting.Widget.reloadAll=async()=>{reloaded++};
  const before=calls.length;const oldCredential=JSON.stringify([...kc]);const page=()=>{hook=0;return app.WidgetNamePage({account,source,onSaved:()=>{saved++}})};
  let form=page();assert.equal(form.type,'Form');assert.equal(form.props.navigationTitle,'账号详情');
  const {background:paper,toolbarBackground:bar,toolbarBackgroundVisibility:visibility}=form.props
  assert.equal(paper.type,'Rectangle');assert.deepEqual({...paper.props.fill},{light:'#F0F4F6',dark:'#0E161C'})
  assert.deepEqual({...paper.props.ignoresSafeArea},{regions:'container',edges:'vertical'});assert.equal(form.props.ignoresSafeArea,undefined)
  assert.equal(bar.style,paper.props.fill);assert.deepEqual([...bar.bars],['navigationBar'])
  assert.equal(visibility.visibility,'visible');assert.deepEqual([...visibility.bars],['navigationBar'])
  const first=form.props.children[0];assert.equal(first.type,'Section');assert.ok(walk(first).some(x=>x?.type==='TextField'&&x.props.title==='自定义小组件用户名'));assert.equal(walk(first).filter(x=>x?.type==='Button').length,1);
  let tree=walk(form);const text=tree.filter(x=>typeof x==='string').join(' ');assert.deepEqual(tree.filter(x=>x?.type==='Button').map(x=>x.props.title??x.props.accessibilityLabel),['codex','claude'].includes(provider)?['保存','刷新重置卡']:['保存'],'header refresh only for Codex/Claude');assert.equal(calls.length,before);assert.equal(JSON.stringify([...kc]),oldCredential);assert.ok(!text.includes('（本日缓存）'));
  if(provider==='codex'||provider==='claude'){assert.ok(text.includes('5 h')&&text.includes('7 d'));assert.ok(text.includes(state==='missing'?'剩余额度 未提供':'剩余额度 87.66%'));assert.ok(text.includes(state==='missing'?'可用 未提供':'重置卡 · 2 次'));if(state!=='missing')assert.ok(!tree.includes('可用'));assert.doesNotMatch(text,/已用额度|重置时间|2028-01-02 11:04:05/);assert.ok(!text.includes('T03:04:05'));assert.ok(!text.includes('采集时间'));assert.ok(!text.includes('只读本机缓存，不自动刷新。'));assert.ok(!text.includes(provider==='claude'?'Claude额度':'Codex额度'));}
  if(provider==='deepseek'){assert.ok(text.includes(state==='missing'?'余额未提供':'账户余额 ¥ 1.23'));if(state!=='missing'){const d=new Date(at+8*3600000),p=(n,w=2)=>String(n).padStart(w,'0'),cn=`${d.getUTCFullYear()}-${p(d.getUTCMonth()+1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`;assert.ok(text.includes('余额采集时间 '+cn));assert.ok(!/采集时间 \d{4}-\d{2}-\d{2}T/.test(text))&&assert.ok(!/采集时间 [\s\S]*?Z/.test(text));}if(state!=='missing'){assert.ok(text.includes('账户余额 USD 2.345'));assert.ok(text.includes('充值余额 USD 未提供'));assert.ok(text.includes('近7日消费 ¥ 0.01'));assert.ok(text.includes('可用状态 不可用'));if(state==='old')assert.ok(text.includes('此前余额缓存')&&text.includes('此前7日消费缓存'));}}
  if(provider==='workbuddy'){assert.ok(text.includes('积分采集时间 '+(state==='missing'?'未提供':new Date(at+8*3600000).toISOString().slice(0,19).replace('T',' '))));assert.ok(text.includes(state==='missing'?'积分未可靠提供':'剩余积分 12.75'));if(state!=='missing'){assert.ok(text.includes('资源到期 2028-01-08 08:00:00'));assert.ok(text.includes('周期结束 2028-01-05 08:00:00（不等同资源到期）'));assert.ok(text.includes(state==='old'?'签到未知（旧缓存）':state==='failed'?'签到未知（查询失败）':'已签到'));}}
  if(state==='failed')assert.ok(text.includes(account.readError));if(state==='missing')assert.ok(!text.includes('剩余额度 0%')&&!text.includes('可用 0')&&!text.includes('剩余积分 0')&&!text.includes('账户余额 ¥ 0'));
  tree.find(x=>x?.type==='TextField').props.onChanged('  New alias 🐈  ');await walk(page()).find(x=>x?.type==='Button'&&x.props.title==='保存').props.action();assert.equal(api.getWidgetName(account.id,source),'New alias 🐈');for(const other of ['official','parrot','sub2api'].filter(x=>x!==source))assert.equal(api.getWidgetName(account.id,other),'');assert.equal(saved,1);assert.equal(dismissed,1);assert.equal(reloaded,1);assert.equal(calls.length,before);
  walk(page()).find(x=>x?.type==='TextField').props.onChanged('  ');await walk(page()).find(x=>x?.type==='Button').props.action();assert.equal(api.getWidgetName(account.id,source),'');assert.equal(dismissed,2);assert.equal(calls.length,before);scripting.Navigation=originalNav;scripting.Widget.reloadAll=originalReload;
  states=[];effects=[];hook=0;const home=app.SettingsView();const mainForm=home.props.children;assert.equal(mainForm.type,'Form');assert.equal(mainForm.props.toolbar.primaryAction,undefined);assert.equal(typeof mainForm.props.refreshable,'function');assert.equal(mainForm.props.toolbar.cancellationAction.props.title,'完成');const sections=mainForm.props.children.flat().filter(x=>x?.type==='Section');assert.ok(!sections.some(x=>walk(x.props.header).includes('WorkBuddy个人积分')),'no separate homepage credit group');assert.equal(calls.length,before);
  if(source!=='official'){const route=walk(home).find(x=>x?.type==='NavigationLink'&&x.props.destination?.type?.name==='WidgetNamePage'&&x.props.destination.props.account.id===account.id);assert.ok(route,'account row routes to shared detail');assert.equal(route.props.destination.props.source,source);assert.equal(calls.length,before);}
 }
 console.log('PASS 1.11.11 unified detail four providers x three sources x known/missing/failed/old; name section first; real cache; save/blank/source isolation/reload/dismiss; zero network; no duplicate homepage group')
assert.equal(api.fmtWorkBuddyUsed(0.55,4100),'已用 0.01%（0.55 / 4,100.00）');assert.equal(api.fmtWorkBuddyUsed(0,100),'已用 0.00%（0.00 / 100.00）');assert.equal(api.fmtWorkBuddyUsed(null,0),'已用 未提供（未提供 / 0.00）');
console.log('PASS WorkBuddy offline suite complete; no real service/credentials and no side-effect endpoint')
}
require('./finish')(main())
