const modern = require('./modern-foreach.js')
// Source-local visibility/list regression. Executes production TS/TSX; synthetic data only.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict')
const ts=require(process.env.TYPESCRIPT_PATH||'typescript'),root=path.resolve(__dirname,'..')
let now=1800000000000,handler,calls=[],states=[],hook=0,effects=[],timers=new Map(),seq=1,servers=[],failSave=false,closeBrowser,disposed=0
const kc=new Map(),store=new Map(),modules={};let native=true
class Clock extends Date{constructor(...a){super(...(a.length?a:[now]))}static now(){return now}}
const data=b=>({bytes:Buffer.from(b),toBase64String:()=>Buffer.from(b).toString('base64'),toRawString:()=>Buffer.from(b).toString()})
const scripting=new Proxy({Widget:{family:'systemLarge',parameter:'',displaySize:{width:360,height:380},reloadAll:async()=>{}},Navigation:{useDismiss:()=>()=>{}},useState:initial=>{const i=hook++;if(!(i in states))states[i]=initial;return[states[i],v=>states[i]=typeof v==='function'?v(states[i]):v]},useEffect:fn=>{if(!modern.effect(fn))effects.push(fn)},useObservable:initial=>{const i=hook++;if(!(i in states))states[i]=modern.observable(initial);return states[i]},modifiers:()=>{const m=new Proxy({},{get:()=>()=>m});return m},AppIntentProtocol:{AppIntent:0},AppIntentManager:{register:()=>()=>({})}},{get:(o,k)=>!native&&(k==="EditButton"||k==="ForEach")?undefined:k in o?o[k]:k})
const context=vm.createContext({console,Date:Clock,Map,Set,Math,Promise,
 setTimeout:(fn,ms)=>{const id=seq++;timers.set(id,{fn,ms});return id},clearTimeout:id=>timers.delete(id),
 Keychain:{get:k=>kc.get(k)||null,set:(k,v)=>{if(failSave&&k==='ai_usage_antigravity_oauth_v1')return false;kc.set(k,v);return true},remove:k=>kc.delete(k)},
 Storage:{get:k=>store.has(k)?JSON.parse(JSON.stringify(store.get(k))):null,set:(k,v)=>store.set(k,JSON.parse(JSON.stringify(v))),remove:k=>store.delete(k)},
 Data:{fromRawString:s=>data(s),fromBase64String:s=>data(Buffer.from(s,'base64'))},Crypto:{generateSymmetricKey:bits=>data(crypto.randomBytes(bits/8)),sha256:d=>data(crypto.createHash('sha256').update(d.bytes).digest())},
 HttpServer:class{constructor(){this.handlers={};servers.push(this)}registerHandler(p,h){this.handlers[p]=h}start(o){assert.equal(this.listenAddressIPv4,'127.0.0.1');assert.equal(o.forceIPv4,true);this.port=o.port;return null}stop(){this.port=null}},HttpResponse:{ok:b=>b},HttpResponseBody:{html:s=>s},
 UIImage:{fromBase64String:s=>({base64:s})},
 WebViewController:class{constructor(o){assert.equal(o.ephemeral,true)}loadURL(){return Promise.resolve(true)}present(){return new Promise(r=>closeBrowser=r)}dismiss(){closeBrowser?.()}dispose(){disposed++}},
 fetch:async(u,o)=>{calls.push({u,o});if(!handler)throw Error('unmocked request');return handler(u,o)}
})
function load(name){if(modules[name])return modules[name].exports;let s=fs.readFileSync(path.join(root,name),'utf8');if(name==='index.tsx')s=s.replace(/\nrun\(\)\s*$/,'\nexport { maskedHomeName, SettingsView, AccountLine, AccountCacheSections, WidgetNamePage, AccountOrderPage, run as runApp }');if(name==='widget.tsx')s=s.replace(/\nrun\(\)\s*$/,'\nexport { Root, ProviderIcon, run as runWidget }');const out=ts.transpileModule(s,{fileName:name,compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,jsxImportSource:'scripting'},reportDiagnostics:true});assert.equal(out.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,name);const m=modules[name]={exports:{}};const jsx=(type,props,key)=>({type,props,key});const req=n=>n==='scripting'?scripting:n==='scripting/jsx-runtime'?{jsx,jsxs:jsx,Fragment:'Fragment'}:load(n.slice(2)+(fs.existsSync(path.join(root,n.slice(2)+'.tsx'))?'.tsx':'.ts'));vm.runInContext(`(function(require,module,exports){${out.outputText}\n})`,context)(req,m,m.exports);return m.exports}
const api=load('api.ts'),initialApp=load('index.tsx'),widget=load('widget.tsx'),KEY='ai_usage_antigravity_oauth_v1'
const resp=(status,b={})=>({status,json:async()=>b}),ok=b=>resp(200,b),flush=async(n=40)=>{while(n--)await Promise.resolve()}
const creds=()=>JSON.parse(kc.get(KEY)||'[]'),credential=()=>creds()[0]
function reset(){kc.clear();store.clear();calls=[];states=[];effects=[];timers.clear();servers=[];failSave=false;api.saveSource('official')}

let app=initialApp
const families=['systemSmall','systemMedium','systemLarge','systemExtraLarge','accessoryRectangular','accessoryCircular','accessoryInline']
const cacheKey=s=>s==='parrot'?'ai_usage_cache_v1':s==='sub2api'?'ai_usage_sub2api_quota_v1':'ai_usage_official_cache_v1'
const win={usedPercent:25,remainingPercent:75,resetsAt:'2030-01-02T00:00:00Z'}
const account=(id,i)=>({id,name:'Account '+i,provider:'openai',enabled:true,available:true,fiveHour:{...win,usedPercent:i,remainingPercent:100-i},sevenDay:win,resetCredits:i})
const ids=xs=>Array.from(xs,a=>a.id)
const usage=accounts=>({accounts,today:null,month:null,todayByFamily:{},monthByFamily:{},fetchedAt:now-1000})
const remoteIds=s=>s==='sub2api'?['sub2api:1','sub2api:2','sub2api:3','sub2api:4']:['p1','p2','p3','p4']
function seed(s,n=4){reset();native=true;delete modules['index.tsx'];app=load('index.tsx');api.saveSource(s);if(s==='parrot'){api.saveConfig('https://parrot.example','FIXTURE-KEY');kc.set('parrot_session_credential','FIXTURE-SESSION')}if(s==='sub2api')api.saveSub2APIConfig('https://sub.example','FIXTURE-KEY','Asia/Shanghai');const accounts=(s==='official'?['antigravity:1','antigravity:2','antigravity:3','antigravity:4']:remoteIds(s)).slice(0,n).map(account);if(s==='official'){for(const a of accounts)a.provider='antigravity';kc.set(KEY,JSON.stringify(accounts.map(a=>({id:a.id,email:a.name,access:'FIXTURE',refresh:'FIXTURE',expiresAt:now+3600000}))))}store.set(cacheKey(s),usage(accounts));return accounts}
function walk(v,out=[]){if(v==null||v===false)return out;if(Array.isArray(v)){v.forEach(x=>walk(x,out));return out}if(typeof v!=='object'){out.push(v);return out}if(Object.hasOwn(v,'type')&&typeof v.type==='function')return walk(v.type(v.props),out);out.push(v);if(v.props?.toolbar?.topBarTrailing)walk(v.props.toolbar.topBarTrailing.props.destination,out);if(v.type==='GeometryReader'&&typeof v.props.children==='function')walk(v.props.children({size:scripting.Widget.displaySize}),out);else walk(v.props?.children,out);if(v.type==='ForEach')for(const row of modern.rows(v.props))walk(row,out);if(v.type==='ReorderableForEach'&&v.props.builder)for(let i=0;i<v.props.data.length;i++)walk(v.props.builder(v.props.data[i],i),out);if(v.props?.header)walk(v.props.header,out);if(v.props?.toolbar?.primaryAction)walk(v.props.toolbar.primaryAction,out);return out}
function render(){hook=0;return walk(modern.render(()=>app.SettingsView()))}
const find=(tree,type)=>tree.find(n=>n?.type===type)
const button=(tree,title)=>{const n=tree.find(n=>n?.type==='Button'&&n.props.title===title);assert.ok(n,title);return n}
const swipes=tree=>tree.filter(n=>n?.props?.trailingSwipeActions)
function expand(n){if(n==null||typeof n!=='object')return n;if(Array.isArray(n))return n.map(expand);if(Object.hasOwn(n,'type')&&typeof n.type==='function')return expand(n.type(n.props));if(n.type==='GeometryReader')return expand(n.props.children({size:scripting.Widget.displaySize}));return Object.fromEntries(Object.entries(n).map(([k,v])=>[k,typeof v==='function'?'[callback]':expand(v)]))}
const hash=n=>crypto.createHash('sha256').update(JSON.stringify(expand(n))).digest('hex')
function widgets(raw){const visible=api.cachedAccounts();for(const family of families){scripting.Widget.family=family;for(const parameter of ['', '1','2,1']){scripting.Widget.parameter=parameter;assert.equal(hash(widget.Root({data:usage(raw),error:null})),hash(widget.Root({data:usage(visible),error:null})),family+'/'+parameter)}}scripting.Widget.parameter=''}
let reloads=0,presentations=[]
function localReloads(){reloads=0;presentations=[];scripting.Widget.present=(node,options)=>presentations.push({tree:expand(node),options});scripting.Widget.reloadAll=async()=>{reloads++;for(const f of families){scripting.Widget.family=f;await widget.runWidget()}};handler=()=>{throw Error('local action must not fetch')}}
function network(s){return async(u,o={})=>{
 const method=o.method||'GET';assert.ok(method==='GET'||s==='parrot'&&method==='POST'&&u.endsWith('/auth/sessions'),'no management mutation: '+method+' '+u)
 if(u.endsWith('/auth/sessions'))return resp(201,{data:{credential:'FIXTURE-SESSION'}})
 if(s==='parrot'){
  if(u.includes('/stats/summary'))return ok({data:{overall:{total:1,costTicks:0}}})
  if(u.includes('/channels?'))return ok({data:[],meta:{page:1,hasNext:false}})
  if(u.includes('/oauth/accounts?'))return ok({data:{items:remoteIds(s).map((id,i)=>({accountId:id,displayName:'Account '+i,provider:'openai',enabled:true,available:true}))}})
  if(u.includes('/oauth/accounts/'))return ok({data:{usageWindows:[{name:'fiveHour',...win},{name:'sevenDay',...win}]}})
 }else{
  if(u.includes('/usage/stats?'))return ok({code:0,data:{total_requests:1,total_input_tokens:0,total_output_tokens:0,total_cache_read_tokens:0,total_cache_creation_tokens:0,total_tokens:0,total_actual_cost:0}})
  if(u.includes('/accounts?lite'))return ok({code:0,data:{items:[1,2,3,4].map(id=>({id,name:'Account '+(id-1),platform:'openai',type:'oauth',status:'active'})),pages:1}})
  if(u.includes('/quota'))return ok({code:0,data:{rate_limit:{primary_window:{used_percent:25,limit_window_seconds:18000}}}})
 }
 throw Error('unexpected fixture URL '+u)
}}
async function main(){
 for(const [name,expected] of [['甲乙丙','甲****丙'],['abcde@example.test','a****e@****.test'],['example@gmail.com','ex****le@****.com'],['example@mail.domain.co.uk','ex****le@****.uk'],['test@localhost','t****t@****'],['ab🙂def','ab****ef'],['longusername','lo****me'],['邮箱未提供','邮箱未提供']])assert.equal(app.maskedHomeName(name),expected)
 for(const s of ['official','parrot','sub2api']){
  const accounts=seed(s),names=['example@domain.test','sample7','阿明','a@test.invalid']
  accounts.forEach((a,i)=>a.name=names[i]);store.set(cacheKey(s),usage(accounts))
  if(s==='official')kc.set(KEY,JSON.stringify(creds().map((a,i)=>({...a,email:names[i]}))))
  const original=JSON.stringify([...kc]),snapshot=JSON.stringify(store.get(cacheKey(s)))
  api.saveWidgetName(accounts[0].id,'example',s)
  api.saveWidgetName(accounts[1].id,'主号',s)
  const privacy=tree=>find(tree,'Toggle').props
  let tree=render();assert.equal(privacy(tree).value,false);assert.ok(names.every(n=>tree.includes(n)),s)
  const before=hash(widget.Root({data:usage(accounts),error:null}))
  privacy(tree).onChanged(true);tree=render()
  const check=tree=>{
   assert.equal(privacy(tree).value,true);assert.ok(names.every(n=>!tree.includes(n)),s)
   assert.ok(!tree.includes('example')&&tree.includes('ex****le'),s+' email prefix alias must be masked')
   assert.ok(tree.includes('主号'),'independent alias stays visible')
   assert.ok(!tree.some(x=>typeof x==='string'&&/@(?:domain\.test|test\.invalid)/i.test(x)),s+' original email domains hidden')
   for(const text of ['ex****le@****.test','sa****e7','阿****','****@****.invalid'])assert.ok(tree.includes(text),s+' '+text)
  }
  check(tree);assert.equal(hash(widget.Root({data:usage(accounts),error:null})),before)
  const link=tree.find(n=>n?.type==='NavigationLink'&&n.props.destination?.props?.account?.id===accounts[0].id)
  assert.equal(link.props.destination.props.account.name,names[0])
  states=[];tree=render();check(tree)
  privacy(tree).onChanged(false);tree=render();assert.ok(names.every(n=>tree.includes(n)))
  assert.ok(tree.includes('example'));assert.equal(api.getWidgetName(accounts[0].id,s),'example')
  assert.equal(JSON.stringify([...kc]),original);assert.equal(JSON.stringify(store.get(cacheKey(s))),snapshot);assert.equal(calls.length,0)
 }
 for(const s of ['official','parrot','sub2api']){
  const accounts=seed(s),prefixes=['xy','a','阿明','🦉a'],aliases=['xy-主号','主号·A','（阿明）','🦉a_工作']
  accounts.forEach((a,i)=>{a.name=prefixes[i]+'@example.test';api.saveWidgetName(a.id,aliases[i],s)})
  store.set(cacheKey(s),usage(accounts))
  if(s==='official')kc.set(KEY,JSON.stringify(creds().map((a,i)=>({...a,email:accounts[i].name}))))
  const tree=render();assert.ok(aliases.every(x=>tree.includes(x)))
  find(tree,'Toggle').props.onChanged(true);const masked=render()
  for(const label of ['x****-主号','主号·****','（阿****）','🦉****_工作'])assert.ok(masked.includes(label),s+label)
  assert.ok(!aliases.some(x=>masked.includes(x)))
  api.saveWidgetName(accounts[0].id,'proxy',s);assert.ok(render().includes('proxy'),'no masking inside an independent word')
 }
 for(const provider of ['openai','claude']){
  const [a]=seed('parrot',1);a.provider=provider;a.resetCardCached=true;a.resetCredits=2
  store.set(cacheKey('parrot'),usage([a]))
  const label='重置卡 2 张（缓存）'
  assert.ok(!render().some(n=>n?.props?.accessibilityLabel===label),'unverified age is not a live cache')
  a.managementCardAt=now-30*60000;store.set(cacheKey('parrot'),usage([a]))
  assert.ok(!render().some(n=>n?.props?.accessibilityLabel===label),'expired inventory stays hidden')
  a.managementCardAt=now-29*60000;store.set(cacheKey('parrot'),usage([a]))
  assert.ok(render().some(n=>n?.props?.accessibilityLabel===label));assert.ok(render().includes('2 缓存'))
  assert.ok(walk(app.AccountCacheSections({account:a,source:'parrot'})).includes('重置卡为缓存，请刷新确认。'))
  for(const family of ['systemSmall','systemMedium','systemLarge','systemExtraLarge','accessoryRectangular']){
   scripting.Widget.family=family
   const tree=expand(widget.Root({data:usage([a]),error:null}));const json=JSON.stringify(tree)
   assert.ok(json.includes(label),family);assert.ok(json.includes('"systemName":"clock"'),family)
  }
 }
 console.log('PASS home privacy: three sources, email, short and Unicode names, instant toggle, persisted state, unchanged details, widgets, credentials and cache')
 for(const s of ['official','parrot','sub2api']){
  const accounts=seed(s);localReloads();
  // Official reload retains the existing widget refresh policy; isolate App-side I/O from the host reload here.
  if(s==='official')scripting.Widget.reloadAll=async()=>{reloads++}
  let tree=render(),rows=swipes(tree);assert.equal(rows.length,4);assert.ok(find(tree,'EditButton'));const each=find(tree,'ForEach');assert.equal(each.props.data.value.length,4);assert.equal(each.props.editActions,'move');assert.equal(rows[0].props.trailingSwipeActions.actions[0].props.title,s==='official'?'删除':'隐藏');assert.equal(rows[0].props.trailingSwipeActions.allowsFullSwipe,false);assert.equal(rows[0].props.children[0].type,'NavigationLink');assert.equal(rows[0].props.children[0].props.destination.type,app.WidgetNamePage)
  modern.move(each.props,[0],4);assert.deepEqual(ids(api.managementAccounts()),[accounts[1].id,accounts[2].id,accounts[3].id,accounts[0].id]);each.props.data.setValue(each.props.data.value.slice());await flush() // unchanged permutation does not save twice
  assert.equal(reloads,1);assert.equal(calls.length,0,'App native reorder never directly fetches')
  if(s==='official')assert.equal(api.cachedLocalWidgetProjection(),null,'migration must not introduce an official local-only refresh window')
  else assert.equal(presentations.length,7,'remote reload retains its existing local projection')
  // Reset order and verify multi-index ORIGINAL destination semantics; edit metadata survives render.
  api.saveAccountOrder(ids(accounts),s);tree=render();modern.move(find(tree,'ForEach').props,[0,2],4);await flush();assert.deepEqual(ids(api.managementAccounts()),[accounts[1].id,accounts[3].id,accounts[0].id,accounts[2].id]);assert.ok(find(render(),'EditButton'))
  const before=ids(api.managementAccounts());for(const args of [[[0,0],2],[[-1],2],[[.5],2],[[99],0],[[0],1.5],[[],2]])modern.move(find(render(),'ForEach').props,...args);assert.deepEqual(ids(api.managementAccounts()),before)
  if(s==='official'){
   assert.equal(api.hideAccount(accounts[0].id,s),false);assert.deepEqual(Array.from(api.hiddenAccountIds(s)),[])
  }else{
   api.saveAccountOrder(ids(accounts),s);tree=render();const oldDetail=swipes(tree)[1].props.children[0].props.destination;const full=JSON.stringify(store.get(cacheKey(s)));await swipes(tree)[1].props.trailingSwipeActions.actions[0].props.action();assert.equal(JSON.stringify(store.get(cacheKey(s))),full);assert.deepEqual(ids(api.cachedAccounts()),[accounts[0].id,accounts[2].id,accounts[3].id]);assert.equal(api.widgetAccounts(accounts,'2')[0].id,accounts[2].id);widgets(accounts);assert.equal(calls.length,0)
   const current=render();modern.move(find(current,'ForEach').props,[0],3);await flush();assert.deepEqual(store.get('ai_usage_'+s+'_order_v1'),[accounts[2].id,accounts[1].id,accounts[3].id,accounts[0].id],'hidden slot retained in canonical order')
   // Old hidden detail cannot save a new alias or run any network request.
   const savedStates=states;states=[];hook=0;await button(walk(oldDetail),'保存').props.action();states=savedStates;assert.equal(api.getWidgetName(accounts[1].id,s),'');assert.equal(calls.length,0)
   for(const row of swipes(render()))await row.props.trailingSwipeActions.actions[0].props.action();assert.equal(api.cachedAccounts().length,0);tree=render();assert.equal(swipes(tree).length,0);assert.ok(tree.includes('账号已全部在本机隐藏，可恢复；服务器账号未删除。'));assert.equal(find(tree,'EditButton'),undefined);assert.ok(button(tree,'恢复全部隐藏账号（4）'));widgets(accounts);assert.equal(calls.length,0)
   const action=button(tree,'恢复全部隐藏账号（4）').props.action;await action();assert.deepEqual(ids(api.cachedAccounts()),[accounts[2].id,accounts[1].id,accounts[3].id,accounts[0].id]);assert.equal(api.hiddenAccountIds(s).length,0);assert.ok(!render().some(n=>n?.props?.title?.startsWith('恢复全部')));assert.equal(calls.length,0)
   assert.ok(s==='parrot'?api.getConfig().managementKey:api.getSub2APIConfig().adminKey,'management config retained')
  }
 }
 console.log('PASS 3-source native EditButton/ForEach+swipe+detail rows; system permutation and multi-row order validation; remote local-only hide/restore-all, multiple/all-hidden empty state, canonical cache/order/config retained; App and 7 widget families x numeric parameters agree, no network')
 // Fallback long-press callbacks use post-removal destination offsets, not SwiftUI offsets.
 for(const s of ['official','parrot','sub2api']){
  const accounts=seed(s);native=false;delete modules['index.tsx'];app=load('index.tsx');localReloads();if(s==='official')api.requestLocalWidgetProjection(s);const tree=render();assert.equal(find(tree,'EditButton'),undefined);assert.equal(find(tree,'ForEach'),undefined);const link=tree.find(n=>n?.type==='NavigationLink'&&n.props.destination?.type===app.AccountOrderPage);assert.ok(link);const ordered=walk(link.props.destination),reorder=find(ordered,'ReorderableForEach');assert.ok(reorder);reorder.props.onMove([0],2);await flush();assert.deepEqual(ids(api.managementAccounts()),[accounts[1].id,accounts[2].id,accounts[0].id,accounts[3].id]);if(s!=='official')assert.equal(calls.length,0);api.saveSource(s==='parrot'?'sub2api':'parrot');const snapshot=JSON.stringify(store.get('ai_usage_'+s+'_order_v1'));reorder.props.onMove([0],1);assert.equal(JSON.stringify(store.get('ai_usage_'+s+'_order_v1')),snapshot)
 }
 console.log('PASS 3-source capability fallback keeps swipe/detail and long-press ordering; post-removal offsets and late-source guard')
 for(const s of ['parrot','sub2api']){
  const accounts=seed(s);localReloads();api.hideAccount(accounts[3].id,s);let release;const base=network(s);handler=async(u,o)=>{const result=await base(u,o);if((u.includes('/accounts?lite')||u.includes('/oauth/accounts?'))&&!release)await new Promise(resolve=>release=resolve);return result}
  const started=find(render(),'Form').props.refreshable();await flush();assert.ok(release);const busyTree=render(),before=JSON.stringify([...store]);modern.move(find(busyTree,'ForEach').props,[0],3);const hide=swipes(busyTree)[0].props.trailingSwipeActions.actions[0],restore=button(busyTree,'恢复全部隐藏账号（1）');assert.equal(hide.props.disabled,true);assert.equal(restore.props.disabled,true);await hide.props.action();await restore.props.action();assert.equal(JSON.stringify([...store]),before);release();await started
  const staleTree=render(),staleRow=swipes(staleTree)[0],staleRestore=button(staleTree,'恢复全部隐藏账号（1）'),staleMove=find(staleTree,'ForEach');api.saveSource(s==='parrot'?'sub2api':'parrot');const snap=JSON.stringify([...store]);await staleRow.props.trailingSwipeActions.actions[0].props.action();await staleRestore.props.action();modern.move(staleMove.props,[0],3);assert.equal(JSON.stringify([...store]),snap)
 }
 for(const s of ['parrot','sub2api']){
  seed(s);api.saveStatisticsSource(s);localReloads()
  handler=()=>{throw Error('offline')}
  const field=t=>render().find(x=>x.type==='TextField'&&x.props.title===t).props
  const key=()=>field(s==='parrot'?'管理密钥':'Sub2API管理员密钥')
  field(s==='parrot'?'地址':'Sub2API地址').onChanged('https://new-site.example')
  key().onFocus();key().onChanged('FIXTURE-NEW');key().onBlur()
  const save=render().find(x=>x.type==='Button'&&x.props.children?.props?.title==='保存并测试')
  await save.props.action()
  assert.equal((s==='parrot'?api.getConfig():api.getSub2APIConfig()).baseUrl,'https://new-site.example')
  assert.equal(api.managementAccounts().length,0);assert.equal(reloads,1);assert.equal(presentations.length,7)
  assert.ok(!JSON.stringify(presentations).includes('Account 1'))
  assert.equal(api.cachedLocalWidgetProjection().data.accounts.length,0)
  const attempted=calls.length;assert.ok(attempted>0);await widget.runWidget();assert.equal(calls.length,attempted)
 }
 console.log('PASS changed deployment + failed test: one local reload, seven empty timelines')
 console.log('PASS native editing metadata retained; active refresh disables local swipe/restore/move; old source callbacks cannot mutate either source')
 for(const s of ['parrot','sub2api']){
  const accounts=seed(s);localReloads();api.saveStatisticsSource(s);api.hideAccount(accounts[1].id,s);api.hideAccount(accounts[3].id,s);api.saveVisibleAccountOrder([accounts[2].id,accounts[0].id],s);const other=s==='parrot'?'sub2api':'parrot';api.saveSource(other);store.set(cacheKey(other),usage(accounts));assert.deepEqual(ids(api.cachedAccounts()),ids(accounts),'same stable IDs isolated by source');assert.equal(api.cachedLocalWidgetProjection(),null,'local reload marker must not cross sources');api.saveSource(s)
  handler=network(s);const r=await api.loadUsage();assert.deepEqual(ids(r.data.accounts),[accounts[2].id,accounts[0].id]);assert.equal(store.get(cacheKey(s)).accounts.length,4);assert.equal(store.get('ai_usage_'+s+'_order_v1').length,4);assert.equal(api.hiddenAccountIds(s).length,2)
  const reads=calls.length;now+=api.getRefreshMinutes()*60000;assert.equal(api.cachedLocalWidgetProjection(),null);await widget.runWidget();assert.ok(calls.length>reads,'planned widget refresh resumes network after local window')
  const snapshot=JSON.stringify(store.get(cacheKey(s)));handler=()=>{throw Error('offline')};const failed=await api.loadUsage();assert.deepEqual(ids(failed.data.accounts),[accounts[2].id,accounts[0].id]);assert.equal(JSON.stringify(store.get(cacheKey(s))),snapshot)
  // Delay the list response, hide while fetching, then release. Late results project latest preferences.
  let release;const base=network(s);handler=async(u,o)=>{const result=await base(u,o);if((u.includes('/accounts?lite')||u.includes('/oauth/accounts?'))&&!release)await new Promise(resolve=>release=resolve);return result};const pending=api.loadUsage();await flush();assert.ok(release);api.hideAccount(accounts[0].id,s);release();const late=await pending;assert.deepEqual(ids(late.data.accounts),[accounts[2].id]);assert.equal(store.get(cacheKey(s)).accounts.length,4)
  // Current source and configuration changes invalidate previously rendered row/detail/order callbacks.
  states=[];let tree=render();const staleRow=swipes(tree)[0],staleRestore=button(tree,'恢复全部隐藏账号（3）'),staleMove=find(tree,'ForEach');const oldDetail=staleRow.props.children[0].props.destination,oldScope=api.accountScope(s)
  if(s==='parrot')api.saveConfig('https://new-parrot.example','FIXTURE-KEY');else api.saveSub2APIConfig('https://new-sub.example','FIXTURE-KEY','Asia/Shanghai');assert.equal(api.hiddenAccountIds(s).length,0);assert.equal(api.cachedLocalWidgetProjection(),null);assert.notEqual(api.accountScope(s),oldScope);store.set(cacheKey(s),usage(accounts));api.hideAccount(accounts[0].id,s);const before=JSON.stringify([...store]);await staleRow.props.trailingSwipeActions.actions[0].props.action();await staleRestore.props.action();modern.move(staleMove.props,[0],1);assert.deepEqual(Array.from(api.hiddenAccountIds(s)),[accounts[0].id]);assert.equal(api.hideAccount(accounts[2].id,s,oldScope),false);assert.equal(api.restoreHiddenAccounts(s,oldScope),false)
  assert.equal(before,JSON.stringify([...store]));
  // A stale NavigationLink opened only after config changed also carries its old scope.
  { const savedStates=states;states=[];hook=0;const stalePage=walk(oldDetail);find(stalePage,'TextField').props.onChanged('Must not cross deployment');hook=0;await button(walk(oldDetail),'保存').props.action();states=savedStates;assert.equal(api.getWidgetName(accounts[2].id,s),'') }

  // Open detail BEFORE another config change, then invoke save from that old tree.
  states=[];hook=0;const detail=app.WidgetNamePage({account:accounts[2],source:s,onSaved:()=>{throw Error('stale detail saved')}}),detailTree=walk(detail);find(detailTree,'TextField').props.onChanged('Must not save');hook=0;const rerendered=walk(app.WidgetNamePage({account:accounts[2],source:s,onSaved:()=>{throw Error('stale detail saved')}}));if(s==='parrot')api.saveConfig('https://third.example','FIXTURE-KEY');else api.saveSub2APIConfig('https://third.example','FIXTURE-KEY','Asia/Shanghai');store.set(cacheKey(s),usage(accounts));await button(rerendered,'保存').props.action();assert.equal(api.getWidgetName(accounts[2].id,s),'')
  // ABA config race: even returning to the original URL/key cannot resurrect old full cache.
  states=[];handler=async(u,o)=>{const result=await base(u,o);if((u.includes('/accounts?lite')||u.includes('/oauth/accounts?')))await new Promise(resolve=>release=resolve);return result};release=null;const old=api.loadUsage();await flush();assert.ok(release);if(s==='parrot'){api.saveConfig('https://temporary.example','FIXTURE-KEY');api.saveConfig('https://third.example','FIXTURE-KEY')}else{api.saveSub2APIConfig('https://temporary.example','FIXTURE-KEY','Asia/Shanghai');api.saveSub2APIConfig('https://third.example','FIXTURE-KEY','Asia/Shanghai')}release();assert.equal((await old).data,null);assert.equal(store.has(cacheKey(s)),false)
  // Clear config cleans hiding; identical config save is stable and does not lose preferences.
  store.set(cacheKey(s),usage(accounts));api.hideAccount(accounts[0].id,s);if(s==='parrot')api.saveConfig('https://third.example','FIXTURE-KEY');else api.saveSub2APIConfig('https://third.example','FIXTURE-KEY','Asia/Shanghai');assert.deepEqual(Array.from(api.hiddenAccountIds(s)),[accounts[0].id]);if(s==='parrot')api.clearConfig();else api.clearSub2APIConfig();assert.equal(api.hiddenAccountIds(s).length,0);assert.equal(api.cachedLocalWidgetProjection(),null)
 }
 console.log('PASS source+deployment isolation, unchanged config retention/changed config cleanup, GET-only refresh and stale fallback retain hiding/full cache; late list response cannot revive hidden rows; old rows/restore/move/details and ABA configuration responses rejected')
 // Official left-swipe still logs out only that local account; not a hidden record.
 for(const count of [1,2]){
  const accounts=seed('official',count);localReloads();scripting.Widget.parameter=''
  api.saveConfig('https://parrot.example','FIXTURE-KEY');api.saveStatisticsSource('parrot')
  const stamp=store.get(cacheKey('official')).fetchedAt
  const tree=render();await swipes(tree)[0].props.trailingSwipeActions.actions[0].props.action()
  const remaining=ids(accounts.slice(1))
  assert.deepEqual(ids(api.officialAccounts()),remaining);assert.deepEqual(Array.from(api.hiddenAccountIds('official')),[])
  assert.deepEqual(ids(api.cachedAccounts()),remaining);assert.equal(api.cachedLocalWidgetProjection().data.fetchedAt,stamp)
  assert.equal(reloads,1);assert.equal(presentations.length,7);assert.equal(calls.length,0,'neither deletion nor widget reloads fetch quota or stats')
  assert.equal(button(render(),'添加账号').props.disabled,false)
  if(count===1)assert.ok(presentations.every(p=>JSON.stringify(p.tree).includes('账号未配置')))
  else {
   const before=calls.length;await find(render(),'Form').props.refreshable();assert.ok(calls.length>before,'manual refresh remains live')
   now+=api.getRefreshMinutes()*60000;assert.equal(api.cachedLocalWidgetProjection(),null)
   const prior=calls.length;await widget.runWidget();assert.ok(calls.length>prior,'scheduled refresh resumes')
  }
 }
 console.log('PASS official deletion: immediate list, seven cache-only widgets, no requests even with stats configured, last-account empty state, manual and scheduled refresh retained')
 // Keep the widget reload outstanding to exercise interaction during the removal.
 for(const hasNative of [true,false]){
  const [a,b,c]=seed('official',3);native=hasNative;delete modules['index.tsx'];app=load('index.tsx');localReloads()
  scripting.Widget.reloadAll=async()=>{reloads++}
  api.saveAccountOrder([a.id,b.id,c.id],'official')
  const rows=tree=>tree.filter(n=>n?.type==='HStack'&&n.key?.startsWith('antigravity:'))
  const deleteRow=n=>n.props.trailingSwipeActions.actions[0].props.action
  const first=render(),oldList=find(first,'ForEach'),oldSecond=deleteRow(rows(first)[1]);assert.equal(!!oldList,hasNative)
  // Failed Keychain removal leaves the same swipe host, account list and refresh count.
  failSave=true;await deleteRow(rows(first)[0])();failSave=false
  assert.deepEqual(rows(render()).map(n=>n.key),[a.id,b.id,c.id]);assert.equal(find(render(),'ForEach')?.key,oldList?.key);assert.equal(calls.length,0);assert.equal(reloads,0)
  let release;const widgetGate=new Promise(r=>release=r)
  scripting.Widget.reloadAll=async()=>{reloads++;await widgetGate}
  const deleting=deleteRow(rows(first)[0])()
  await flush();const during=render()
  assert.deepEqual(rows(during).map(n=>n.key),[b.id,c.id],'survivors stay visible and in order during refresh')
  assert.equal(find(during,'ForEach'),undefined,'detach native swipe host while deleting')
  assert.deepEqual(swipes(during),[],'no stale red action during refresh')
  assert.equal(calls.length,0);assert.equal(button(during,'添加账号').props.disabled,false)
  const picker=during.find(n=>n?.type==='Picker'&&n.props.title==='');assert.equal(picker.props.disabled,false)
  picker.props.onChanged('deepseek');await button(render(),'添加账号').props.action()
  assert.ok(render().some(n=>n?.type==='SecureField'&&n.props.title==='DeepSeek凭据'),'add form opens before widget reload finishes')
  await oldSecond();assert.deepEqual(ids(api.officialAccounts()),[b.id,c.id]);assert.equal(reloads,1)
  release();await deleting
  assert.ok(render().some(n=>n?.type==='SecureField'&&n.props.title==='DeepSeek凭据'),'late widget completion preserves add flow')
  render().find(n=>n?.type==='Picker'&&n.props.title==='').props.onChanged('codex')
  const ready=render(),freshList=find(ready,'ForEach');assert.equal(!!freshList,hasNative)
  if(hasNative){assert.notEqual(freshList.key,oldList.key,'remount with a fresh native swipe identity');assert.equal(freshList.props.data,oldList.props.data)}
  const readyRows=rows(ready);assert.deepEqual(readyRows.map(n=>n.key),[b.id,c.id]);assert.equal(swipes(ready).length,2)
  await oldSecond();assert.deepEqual(ids(api.officialAccounts()),[b.id,c.id],'only a newly rendered action may delete another account')
  assert.equal(reloads,1)
  handler=()=>{throw Error('offline')}
  await deleteRow(readyRows[0])()
  assert.deepEqual(rows(render()).map(n=>n.key),[c.id]);assert.deepEqual(ids(api.cachedAccounts()),[c.id]);assert.equal(swipes(render()).length,1);assert.equal(reloads,2)
 }
 console.log('PASS official consecutive swipes: add enabled during widget reload; surviving rows visible without stale swipe actions, remount gets a fresh key, stale callbacks ignored, failed local delete unchanged; native and fallback (not iOS gesture proof)')
 // All child entries must stay on the root native stack, never present another modal.
 const shown=[];let exited=0
 scripting.Navigation.present=async options=>{shown.push(options)}
 scripting.Script={exit:()=>{exited++}}
 for(const source of ['official','parrot','sub2api']){
  seed(source,2);native=false;delete modules['index.tsx'];app=load('index.tsx');localReloads()
  const tree=render(),links=tree.filter(n=>n?.type==='NavigationLink')
  assert.equal(links.length,3,'two account details plus fallback sort')
  assert.equal(links.filter(n=>n.props.destination.type===app.WidgetNamePage).length,2)
  assert.equal(links.filter(n=>n.props.destination.type===app.AccountOrderPage).length,1)
  assert.equal(tree.filter(n=>n?.type==='NavigationStack').length,1,'children inherit the root stack')
  assert.equal(shown.length,0,'opening native destinations does not present independent modals')
 }
 await app.runApp();assert.equal(shown.length,1);assert.equal(shown[0].modalPresentationStyle,'fullScreen');assert.equal(exited,1)
 const sourceText=fs.readFileSync(path.join(root,'index.tsx'),'utf8')
 assert.ok(!sourceText.includes('DragGesture')&&!sourceText.includes('FullScreenLink'),'no custom swipe-dismiss recognizer')
 console.log('PASS native NavigationLink children on one root stack across all sources; full-screen root retained; no custom swipe dismissal; device must verify interactive animation')
 // Mounted, stable Observable lifecycle: native permutation is saved once; App sync is not a move.
 assert.throws(()=>modern.rows({count:1,itemBuilder:()=>null}),/deprecated/,'a deprecated host call is a hard regression failure')
 const originalSet=context.Storage.set,originalLoad=api.loadUsage
 for(const source of ['official','parrot','sub2api']) {
  seed(source);scripting.Widget.reloadAll=async()=>{}
  if(source==='official') {
   kc.set('ai_usage_official_oauth_v1',JSON.stringify([{id:'fixture-codex',accountId:'fixture-codex',email:'c@example.test',access:'SYNTHETIC',refresh:'SYNTHETIC',expiresAt:now+3600000}]))
   kc.set('ai_usage_claude_oauth_v1',JSON.stringify([{id:'claude:fixture:org',email:'cl@example.test',access:'SYNTHETIC',refresh:'SYNTHETIC',expiresAt:now+3600000}]))
   kc.set('ai_usage_deepseek_credentials_v1',JSON.stringify([{id:'deepseek:fixture',name:'DS',mode:'api',token:'SYNTHETIC'}]))
   states=[]
  }
  api.loadUsage=async()=>({data:store.get(cacheKey(source)),stale:false,error:null})
  let saves=0
  context.Storage.set=(key,value)=>{if(key==='ai_usage_'+source+'_order_v1')saves++;return originalSet(key,value)}
  let tree=render(),fe=find(tree,'ForEach'),binding=fe.props.data
  assert.equal(binding.listenerCount(),1)
  const initial=ids(binding.value);api.saveWidgetName(initial[0],'Alias survives',source)
  binding.setValue(binding.value.slice().reverse())
  assert.equal(saves,1,'one native notification -> one persisted order')
  if(source==='official')assert.equal(api.cachedLocalWidgetProjection(),null,'official widget freshness policy remains unchanged')
  tree=render();assert.equal(find(tree,'ForEach').props.data,binding)
  assert.deepEqual(ids(binding.value),initial.slice().reverse())
  const notifications=modern.notifications()
  for(let i=0;i<20;i++)render()
  assert.equal(saves,1);assert.equal(binding.listenerCount(),1,'render replaces subscription, never accumulates it')
  assert.equal(modern.notifications(),notifications,'unchanged renders do not setValue')
  const before=ids(binding.value)
  for(const bad of [binding.value.slice(1),[binding.value[0],...binding.value.slice(0,-1)],null]) {
   binding.setValue(bad);assert.deepEqual(ids(binding.value),before,'malformed/native-delete notification rolls back');assert.equal(saves,1)
  }
  // Re-open reads saved stable-ID order and row indices, not a detached Observable snapshot.
  modern.unmount();assert.equal(binding.listenerCount(),0);states=[];tree=render();binding=find(tree,'ForEach').props.data
  assert.deepEqual(ids(binding.value),before);assert.equal(api.getWidgetName(initial[0],source),'Alias survives')
  const indexLabels=tree.filter(n=>n?.type==='Text'&&/^\d+\.$/.test(n.props.children)).map(n=>n.props.children)
  assert.deepEqual(indexLabels,[],'account rows have no ordinal prefixes')
  assert.deepEqual(swipes(tree).map(row=>row.key),before,'display order survives reopening')
  assert.deepEqual(ids(api.widgetAccounts(api.managementAccounts())),before.slice(0,4),'default widget uses top-to-bottom order')
  assert.deepEqual(ids(api.widgetAccounts(api.managementAccounts(),'2,1')),[before[1],before[0]],'explicit positions still apply')
  // Change the authoritative list without moving: refresh must synchronize the SAME Observable after render.
  if(source==='official') {
   const rows=creds();kc.set(KEY,JSON.stringify([...rows,{id:'antigravity:new-fixture',email:'new@example.test',access:'SYNTHETIC',refresh:'SYNTHETIC',expiresAt:now+3600000}]))
  } else {
   const snapshot=store.get(cacheKey(source));store.set(cacheKey(source),usage([...snapshot.accounts.map((a,i)=>({...a,name:i===0?'Renamed source row':a.name})),account(source+'-new',9)]))
  }
  const savedBeforeSync=saves,notifyBefore=modern.notifications()
  await find(render(),'Form').props.refreshable();tree=render()
  assert.equal(find(tree,'ForEach').props.data,binding);assert.ok(binding.value.some(a=>a.id.includes('new')))
  assert.equal(saves,savedBeforeSync,'App addition/refresh sync does not persist an order')
  assert.ok(modern.notifications()>notifyBefore,'changed rows were synchronized with setValue AFTER render')
  assert.equal(api.getWidgetName(initial[0],source),'Alias survives')
  const swipe=swipes(tree).find(row=>row.props.children[0].props.destination.props.account.id===initial[1])
  await swipe.props.trailingSwipeActions.actions[0].props.action();const savesAfterRemoval=saves
  tree=render();assert.equal(find(tree,'ForEach').props.data,binding);assert.ok(!binding.value.some(a=>a.id===initial[1]));assert.equal(saves,savesAfterRemoval)
  if(source!=='official') {
   await button(tree,'恢复全部隐藏账号（1）').props.action();tree=render()
   assert.equal(find(tree,'ForEach').props.data,binding);assert.ok(binding.value.some(a=>a.id===initial[1]));assert.equal(saves,savesAfterRemoval)
   const old=binding,oldRows=old.value.slice(),other=source==='parrot'?'sub2api':'parrot'
   store.set(cacheKey(other),usage(oldRows));const picker=tree.find(n=>n?.type==='Picker'&&(n.props.title==='账号来源'||n.props.label?.props?.title==='账号来源'))
   await picker.props.onChanged(other);tree=render()
   assert.notEqual(find(tree,'ForEach').props.data,old,'sources have separate Observable identities even with identical account IDs')
   const snapshot=JSON.stringify([...store]);old.setValue(oldRows.slice().reverse());assert.equal(JSON.stringify([...store]),snapshot,'detached source cannot save a late move')
  }
  modern.unmount();assert.equal(binding.listenerCount(),0)
  assert.equal(calls.length,0,'native reorder and App row synchronization do not fetch')
  context.Storage.set=originalSet
 }
 api.loadUsage=originalLoad
 // Method-based old-host fallback never emits the deprecated count schema.
 {seed('parrot');const original=scripting.useObservable;scripting.useObservable=initial=>({value:typeof initial==='function'?initial():initial,setValue(v){this.value=v}})
  const tree=render();assert.equal(find(tree,'ForEach'),undefined);assert.ok(tree.find(n=>n?.type==='NavigationLink'&&n.props.destination.type===app.AccountOrderPage))
  scripting.useObservable=original;modern.unmount()}
 console.log('PASS modern Observable full lifecycle: system setValue permutation -> one save -> row/reopened order; mounted mixed official services and remote hidden slots; additions/removals/refresh/hide/restore synchronize without saving; alias/source isolation; malformed/delete rejected; post-render only; subscriptions cleaned/no loops/no network; old methods fall back without count')
 console.log('PASS account visibility suite complete; production TS/TSX, no real network/credentials; not native gesture/pixel proof')
}
require('./finish')(main())
