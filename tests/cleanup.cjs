// Offline cleanup regression; optional CLEANUP_BASELINE_DIR compares fully expanded trees.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict')
const ts = require(process.env.TYPESCRIPT_PATH || 'typescript')
const root = path.resolve(__dirname, '..'), now = 1800000000000
function runtime(dir) {
  const modules = {}, store = new Map(), kc = new Map()
  const scripting = new Proxy({
    Widget: { family: 'systemSmall', parameter: '', displaySize: { width: 360, height: 380 }, reloadAll: async () => {} },
    Navigation: { useDismiss: () => () => {} },
    useState: initial => [typeof initial === 'function' ? initial() : initial, () => {}],
    useEffect: () => {},
    AppIntentProtocol: { AppIntent: 0 }, AppIntentManager: { register: () => () => ({}) },
    modifiers: () => { const calls = []; const m = new Proxy({ calls }, { get: (o, k) => k === 'calls' ? calls : v => { calls.push([k, v]); return m } }); return m },
  }, { get: (o, k) => k in o ? o[k] : k })
  class Clock extends Date { constructor(...args) { super(...(args.length ? args : [now])) } static now() { return now } }
  const context = vm.createContext({ Date: Clock, console, Map, Set, Math, Promise,
    Storage: { get: k => store.get(k) ?? null, set: (k, v) => store.set(k, v), remove: k => store.delete(k) },
    Keychain: { get: k => kc.get(k) ?? null, set: (k, v) => { kc.set(k, v); return true }, remove: k => { kc.delete(k); return true } }, UIImage: { fromBase64String: s => ({ base64: s }) },
    fetch: () => { throw Error('cleanup tests must not contact a network') },
  })
  function load(name) {
    if (modules[name]) return modules[name].exports
    let source = fs.readFileSync(path.join(dir, name), 'utf8')
    if (name === 'index.tsx') source = source.replace(/\nrun\(\)\s*$/, '\nexport { ProviderMark, AccountLine, AccountCacheSections, DashboardHeroCard, AccountDashboardMeta, AccountHeaderLine, MiniQuotaBar, WidgetNamePage, SettingIconRow, SettingControlLabel, SettingInputRow, safeRemoteTestError }')
    if (name === 'widget.tsx') source = source.replace(/\nrun\(\)\s*$/, '\nexport { ProviderIcon, Root }')
    const out = ts.transpileModule(source, { fileName: name, compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, jsxImportSource: 'scripting' }, reportDiagnostics: true })
    assert.equal(out.diagnostics.filter(d => d.category === ts.DiagnosticCategory.Error).length, 0, name)
    const m = modules[name] = { exports: {} }
    const jsx = (type, props, key) => ({ type, props, ...(key === undefined ? {} : { key }) })
    const req = n => n === 'scripting' ? scripting : n === 'scripting/jsx-runtime' ? { jsx, jsxs: jsx, Fragment: 'Fragment' } : load(n.slice(2) + (fs.existsSync(path.join(dir, n.slice(2) + '.tsx')) ? '.tsx' : '.ts'))
    vm.runInContext(`(function(require,module,exports){${out.outputText}\n})`, context)(req, m, m.exports)
    return m.exports
  }
  function expand(n) {
    if (n == null || typeof n !== 'object') return n
    if (Array.isArray(n)) return n.map(expand)
    if (Object.hasOwn(n, 'type') && typeof n.type === 'function') return expand(n.type(n.props))
    if (n.type === 'GeometryReader') return expand(n.props.children({ size: { width: 330, height: 134 } }))
    return Object.fromEntries(Object.entries(n).map(([k, v]) => [k, typeof v === 'function' ? '[callback]' : expand(v)]))
  }
  return { load, scripting, store, kc, snapshot: n => JSON.stringify(expand(n)) }
}
const current = runtime(root), api = current.load('api.ts'), app = current.load('index.tsx'), widget = current.load('widget.tsx')
assert.equal(api.VERSION, '2.80')
assert.equal(api.VERSION, JSON.parse(fs.readFileSync(path.join(root, 'script.json'))).version)
for (const provider of ['openai', 'codex', 'claude', 'deepseek', 'opendesign', 'opencode', 'antigravity', 'workbuddy']) {
  for (const muted of [false, true]) {
    const props = { provider, muted, name: 'fixture' }
    const row = JSON.parse(current.snapshot(app.AccountLine(props))).props.children[0]
    for (const size of [11, 12, 13, 17, 23, 28]) {
      const icon = size === 17 ? row : (size < 17 ? widget.ProviderIcon : app.ProviderMark)({ ...props, size })
      assert.equal(icon.props.antialiased, true, provider)
      assert.equal(icon.props.interpolation, 'high', provider)
      assert.deepEqual({ ...icon.props.frame }, { width: size, height: size })
      assert.equal(JSON.stringify(icon.props.code ?? icon.props.image), JSON.stringify(row.props.code ?? row.props.image))
    }
  }
}
assert.match(api.DEEPSEEK_SVG, /width="108" height="80"/)
const index = fs.readFileSync(path.join(root, 'index.tsx'), 'utf8')
assert.ok(!index.includes('const VERSION ='))
assert.match(index, /import \{ VERSION,.*\} from "\.\/api"/)
assert.equal('WORKBUDDY_SVG' in api, false)
const svg = fs.readFileSync(path.join(root, 'assets/workbuddy-original.svg'), 'utf8')
assert.ok(svg.startsWith('<svg ') && svg.trimEnd().endsWith('</svg>'))
const files = ['api.ts', 'index.tsx', 'widget.tsx', 'app_intents.tsx'].map(f => path.join(root, f))
// Scripting may transpile .ts files with TSX/JSX enabled; verify every production file parses cleanly as TSX too.
for (const file of files) {
  const out = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    fileName: file.replace(/\.ts$/, '.tsx'),
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, jsxImportSource: 'scripting' },
    reportDiagnostics: true,
  })
  assert.deepEqual(out.diagnostics.map(d => ts.flattenDiagnosticMessageText(d.messageText, ' ')), [], path.basename(file) + ' must transpile cleanly under TSX mode')
  new Function(out.outputText)
}
const program = ts.createProgram(files, { noEmit: true, noUnusedLocals: true, noUnusedParameters: true, jsx: ts.JsxEmit.Preserve, target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, skipLibCheck: true })
assert.deepEqual(ts.getPreEmitDiagnostics(program).filter(d => [6133, 6192, 6196, 6198].includes(d.code)).map(d => ts.flattenDiagnosticMessageText(d.messageText, ' ')), [])
for (const v of [null, '', 'invalid', new Date(now - 1).toISOString()]) assert.equal(api.fmtResetDays(v), '--')
for (const fmt of [api.fmtReset, api.fmtResetDays]) {
  for (const [minutes, expected] of [[1,'1m'],[59,'59m'],[60,'1h 00m'],[65,'1h 05m'],[96,'1h 36m'],[1439,'23h 59m'],[1440,'1d 0h 00m'],[1501,'1d 1h 01m'],[4608,'3d 4h 48m']]) {
    assert.equal(fmt(new Date(now + minutes * 60000 + 1000).toISOString()), expected)
  }
  assert.equal(fmt(null),'--');assert.equal(fmt(new Date(now).toISOString()),'--')
}
assert.match(api.fmtTime(now), /^\d{2}:\d{2}$/)
const win = { remainingPercent: 62.5, usedPercent: 37.5, resetsAt: '2027-01-01T00:00:00Z' }
const account = { id: 'fixture', name: 'Fixture', provider: 'claude', enabled: true, available: true, resetCredits: null, fiveHour: win, sevenDay: win }
const detailText = a => {
  const out = []
  const collect = n => { if (n == null || typeof n === 'boolean') return; if (Array.isArray(n)) n.forEach(collect); else if (typeof n === 'string') out.push(n); else if (typeof n === 'object') { collect(n.props?.header); collect(n.props?.children) } }
  collect(JSON.parse(current.snapshot(app.AccountCacheSections({ account: a }))))
  return out.join(' ')
}
assert.doesNotMatch(detailText(account), /已用额度|重置时间|2027-01-01 08:00:00/)
assert.doesNotMatch(detailText({...account,provider:'antigravity',antigravity:{groups:[{name:'Gemini Models',buckets:[{...win,name:'test',window:'weekly'}]}]}}), /已用额度|重置时间/)
for (const weekly of [false,true]) {
  const reset = now + 3600000, w = {...win,resetsAt:new Date(reset).toISOString()}
  const a = {...account, fiveHour:weekly ? {remainingPercent:null,usedPercent:null,resetsAt:null} : w,sevenDay:w}
  const f = {reset,used:w.usedPercent,tokens:931000000,cost:833.95}
  const row = forecasts => JSON.parse(current.snapshot(app.AccountDashboardMeta({acc:{...a,forecasts}}))).props
  const predicted = row({fiveHour:f,sevenDay:f})
  assert.equal(row().spacing,4);assert.equal(predicted.spacing,4)
  assert.equal(predicted.children[0].props.alignment,'bottom')
  for(const block of predicted.children[0].props.children.filter(Boolean)) {
    assert.equal(block.props.spacing,predicted.spacing)
    assert.equal(block.props.children[0].props.alignment,'bottom')
  }
  assert.equal(predicted.children[1].props.children,'周额度预估 931.0M · $833.95')
  assert.equal(row({fiveHour:f}).children[1],null) // old cached projections
  const fresh = {...a, sevenDay:{...w,usedPercent:0,remainingPercent:100}, forecasts:{sevenDay:f}}
  const homeLine = acc => JSON.parse(current.snapshot(app.AccountDashboardMeta({acc}))).props.children[1]
  for (const provider of ['openai','codex','claude','antigravity']) {
    const line=homeLine({...fresh,provider})
    assert.equal(line.props.children,'周额度预估 --')
    assert.deepEqual({...line.props,children:null},{...predicted.children[1].props,children:null})
  }
  assert.equal(homeLine({...fresh,sevenDay:{...fresh.sevenDay,usedPercent:null}}).props.children,'周额度预估 --')
  assert.equal(homeLine({...fresh,readError:'offline'}),null)
  assert.equal(homeLine({...fresh,sevenDay:{...fresh.sevenDay,usedPercent:0.1}}),null)
  assert.equal(homeLine({...fresh,provider:'opendesign'}),null)
  assert.ok(!detailText(fresh).includes('周额度预估 --'))
  const blocks = forecasts => {
    const tree=JSON.parse(current.snapshot(app.AccountCacheSections({account:{...a,forecasts}})))
    const section=tree.props.children.find(n=>n?.type==='Section' && n.props.header?.props.children==='额度窗口')
    return section.props.children.flat().filter(Boolean)
  }
  const rows=blocks({fiveHour:f,sevenDay:{...f,prompt:10000,output:1000,cache:8000}})
  const keys=weekly?['7 d']:['5 h','7 d']
  assert.deepEqual(rows.map(n=>n.key),[...keys,'weeklyUsage'])
  const homeWindows = predicted.children[0].props.children.filter(Boolean)
  assert.equal(homeWindows.length, keys.length)
  for (const [i, block] of homeWindows.entries()) {
    const home = block.props.children[0].props.children.at(-1).props
    const detail = rows[i].props.children[0].props.children[1].props
    assert.equal(home.font, 15); assert.equal(home.font, detail.font)
    assert.equal(home.fontWeight, detail.fontWeight); assert.equal(home.monospacedDigit, true)
    assert.equal(home.children, api.fmtPct(w.remainingPercent))
  }
  for(const n of rows.slice(0,-1)){
    assert.equal(n.type,'VStack');const bar=n.props.children[1]
    assert.equal(bar.type,'HStack');assert.equal(bar.props.children.length,20)
    assert.ok(bar.props.children.every(seg=>seg.type==='RoundedRectangle'&&seg.props.frame.height===5))
    assert.doesNotMatch(JSON.stringify(n),/stroke-dasharray/)
    if(n.key==='5 h')assert.equal(n.props.children[2],null)
  }
  const usage=rows.at(-1);assert.equal(usage.type,'LazyVGrid');assert.equal(usage.props.columns.length,3)
  assert.deepEqual(usage.props.children.map(n=>n.props.children[1].props.children),['10.0K','1.0K','8.0K','80.0%'])
  const forecastRow=rows.at(-2).props.children[2]
  assert.equal(forecastRow.props.children,'周额度预估 931.0M · $833.95')
  assert.equal(forecastRow.props.font,12);assert.equal(forecastRow.props.fontWeight??'regular','regular')
  assert.equal(predicted.children[1].props.fontWeight ?? 'regular','regular')
  assert.equal(row({sevenDay:{...f,spent:0}}).children[1].props.children,'周额度预估 931.0M · $833.95')
  assert.equal(row({sevenDay:{...f,cost:undefined,spent:12.34}}).children[1].props.children,'周额度预估 931.0M')
  const noCost={sevenDay:{...f,cost:undefined}}
  assert.equal(row(noCost).children[1].props.children,'周额度预估 931.0M')
  assert.equal(blocks(noCost).at(-1).props.children[2].props.children,'周额度预估 931.0M')
  assert.deepEqual(blocks({fiveHour:f}).map(n=>n.key),keys)
  assert.deepEqual(blocks(undefined).map(n=>n.key),keys)
}
const countdownAccount = {...account, fiveHour:{...win,resetsAt:new Date(now+65*60000).toISOString()},sevenDay:{...win,resetsAt:new Date(now+4608*60000).toISOString()}}
for (const screen of [current.snapshot(app.AccountDashboardMeta({acc:countdownAccount})), detailText(countdownAccount)]) {
  assert.ok(screen.includes('1h 05m') && screen.includes('3d 4h 48m'))
}
console.log('PASS duration: minutes, hours, days, unknown/expired, App list and detail; timestamps retain colons')
for (const v of [null, undefined, '', 'invalid', '1970-01-01T00:00:00Z', '1969-12-31T16:00:00Z', '2027-01-01T09:02:03+09:00']) {
  const expected = !v ? '未提供' : v === 'invalid' ? v : v.startsWith('2027') ? '2027-01-01 08:02:03' : v.startsWith('1969') ? '1970-01-01 00:00:00' : '1970-01-01 08:00:00'
  assert.ok(detailText({ ...account, provider:'workbuddy', credits:{packages:[{name:'fixture',expiresAt:v}]} }).includes('资源到期 ' + expected))
}
for (const at of [null, undefined, NaN, Infinity, -1, 0, 8640000000000001]) {
  assert.ok(detailText({ ...account, provider: 'deepseek', balance: { fetchedAt: at, money: [] } }).includes('余额采集时间 未提供'))
}
assert.ok(detailText({ ...account, provider: 'deepseek', balance: { fetchedAt: 1, money: [] } }).includes('余额采集时间 1970-01-01 08:00:00'))
// Corrupted Keychain isolation, uncached codex widget branding, safe server.stop teardown, and renewal cooldown cleanup.
{
  current.kc.set('ai_usage_workbuddy_cn_cli_v1', '{broken-json')
  current.kc.set('ai_usage_deepseek_credentials_v1', '{}')
  current.kc.set('ai_usage_claude_oauth_v1', JSON.stringify([{ id: 'claude:ok:org', accountId: 'ok', organizationId: 'org', email: 'ok@example.test', access: 't', refresh: 'r', expiresAt: now + 60000, scope: 'user:profile' }]))
  const listed = api.officialAccounts()
  assert.equal(listed.length, 1); assert.equal(listed[0].id, 'claude:ok:org')
  current.store.set('ai_usage_oauth_renewal_cooldown_v1', { 'Claude:claude:ok:org': now + 60000, 'Codex:expired': now - 1, 'Claude:other': now + 60000 })
  api.logoutOfficial('claude:ok:org')
  assert.deepEqual(JSON.parse(JSON.stringify(current.store.get('ai_usage_oauth_renewal_cooldown_v1'))), { 'Claude:other': now + 60000 })
  current.kc.clear(); current.store.clear()

  const codexTree = current.snapshot(widget.Root({ data: { accounts: [{ ...account, id: 'codex-uncached', provider: 'codex' }], fetchedAt: now, today: null, month: null, todayByFamily: {}, monthByFamily: {} }, error: null }))
  const openaiTree = current.snapshot(widget.Root({ data: { accounts: [{ ...account, id: 'codex-uncached', provider: 'openai' }], fetchedAt: now, today: null, month: null, todayByFamily: {}, monthByFamily: {} }, error: null }))
  assert.equal(codexTree, openaiTree)

  const loginStub = { url: 'https://claude.com/cai/oauth/authorize?state=s', redirect: '', manual: false, fallback: null, verifier: 'v', state: 's', expiresAt: now + 60000, cancelled: false, consumed: false, code: 'c', server: { stop: () => { throw Error('socket closed') } }, timer: null, progress: '' }
  api.cancelClaudeLogin(loginStub)
  assert.equal(loginStub.url, ''); assert.equal(loginStub.server, null)

  // Dashboard overview (no blue card, full 6 metrics + requests), widget-matching SegBar colors, and alias beside email.
  const metric = { requests: 4, inputTokens: 1000, outputTokens: 500, cacheReadTokens: 3000, cacheCreationTokens: 0, totalTokens: 4500, costUsd: 1.25 }
  current.store.set('ai_usage_parrot_stats_v1', { today: metric, month: { ...metric, requests: 80, totalTokens: 90000, costUsd: 24.5 }, todayByFamily: {}, monthByFamily: {}, fetchedAt: now })
  const hero = current.snapshot(app.DashboardHeroCard({ source: 'official', statisticsSource: 'parrot', accountCount: 2, hiddenCount: 0 }))
  assert.ok(hero.includes('官方直连') && hero.includes('2 账号') && hero.includes('$1.25') && hero.includes('$24.5') && hero.includes('输入') && hero.includes('输出') && hero.includes('75.0%') && hero.includes('4 次请求') && !hero.includes('#EAF4FC'))
  const emptyHero = current.snapshot(app.DashboardHeroCard({ source: 'sub2api', statisticsSource: 'sub2api', accountCount: 0, hiddenCount: 0 }))
  for (const screen of [hero, emptyHero]) {
    const bg = JSON.parse(screen).props.children[0].props.background
    assert.equal(bg.type, 'Image'); assert.equal(bg.props.resizable, true); assert.equal(bg.props.renderingMode, 'original')
    const png = Buffer.from(bg.props.image.base64, 'base64')
    assert.equal(png.readUInt32BE(16), 1110); assert.equal(png.readUInt32BE(20), 402)
    assert.equal(require('node:crypto').createHash('sha256').update(png).digest('hex'), 'aaa66a4e4ff91b666de9f5381e8ecf734a4e839cca2b26f559a286da4ec099e9')
  }
  assert.ok(emptyHero.includes('暂未缓存') && !emptyHero.includes('$0.0'))
  for (const [screen, name] of [[hero,'Parrot'], [emptyHero,'Sub2API']]) {
    const title = JSON.parse(screen).props.children[0].props.children[0].props
    assert.equal(title.fixedSize.horizontal,true);assert.equal(title.frame,undefined)
    assert.deepEqual(title.children.map(n=>n.type),['Image','Text'])
    assert.equal(title.children[0].props.systemName,'square.3.layers.3d')
    assert.equal(title.children[1].props.children,name)
    assert.equal(title.blur,undefined);assert.equal(title.children[1].props.blur,undefined)
    assert.equal(title.background,undefined)
    for (const item of title.children) assert.equal(item.props.background,undefined)
    const content=JSON.parse(screen).props.children[0].props.children
    assert.doesNotMatch(JSON.stringify(content),/"(?:background|blur|overlay)":/)
  }
  // Only the card itself owns a background, even for long amounts and counts.
  {
    const r=runtime(root), ui=r.load('index.tsx')
    for (const [costUsd,requests] of [[0,0],[1027.09,3300],[12345678.90,1534000000]]) {
      const today={...metric,costUsd,requests}, month={...metric,costUsd:costUsd+1,requests:requests+1000}
      r.store.set('ai_usage_parrot_stats_v1',{today,month,fetchedAt:now})
      const card=ui.DashboardHeroCard({source:'official',statisticsSource:'parrot',accountCount:1,hiddenCount:0})
      const top=card.props.children[0], columns=top.props.children[1].props.children
      for(const [column,period] of [[columns[0],today],[columns[2],month]]) {
        const [title,amount,count]=column.props.children
        assert.equal(title.props.background,undefined);assert.equal(column.props.background,undefined)
        assert.equal(amount.props.children,api.forecastMoney(period.costUsd));assert.equal(amount.props.minScaleFactor,0.56)
        assert.equal(count.props.children,`${api.fmtTokens(period.requests)} 次请求`)
        for (const text of [title,amount,count]) {
          assert.equal(text.type,'Text');assert.equal(text.props.frame,undefined);assert.equal(text.props.blur,undefined)
          assert.equal(text.props.background,undefined)
        }
      }
    }
  }
  // Only the footer owns the clock. Do not merge unrelated cache times, even on different dates.
  {
    const r = runtime(root), ui = r.load('index.tsx'), at = Math.floor(now / 60000) * 60000
    const footer = (stats, quota) => {
      r.store.set('ai_usage_parrot_stats_v1', {today:metric, month:metric, fetchedAt:stats})
      r.store.set('ai_usage_official_cache_v1', {accounts:[account], fetchedAt:quota})
      const card = ui.DashboardHeroCard({source:'official', statisticsSource:'parrot', accountCount:2, hiddenCount:1})
      const [top,,bottom] = card.props.children
      assert.deepEqual(Array.from(top.props.children[0].props.children,n=>n.type),['Image','Text'])
      const [icon,label] = bottom.props.children.at(-1).props.children
      assert.equal(icon.props.systemName,'clock');assert.equal(label.props.lineLimit,1)
      return label.props.children
    }
    assert.equal(footer(at,at+59000),`${api.fmtTime(at)} 更新`)
    for (const other of [at-60000,at-86400000]) assert.equal(footer(at,other),`统计 ${api.fmtTime(at)} · 额度 ${api.fmtTime(other)}`)
    assert.equal(footer(at,null),`统计 ${api.fmtTime(at)}`)
    assert.equal(footer(null,at),`额度 ${api.fmtTime(at)}`)
    assert.equal(footer(null,null),'本机缓存')
  }
  const headerLine = current.snapshot(app.AccountHeaderLine({ provider: 'claude', name: 'u@example.test', alias: '主号', acc: { ...account, resetCredits: 3 } }))
  assert.ok(headerLine.includes('u@example.test') && headerLine.includes('主号') && headerLine.includes('重置卡 3 张'))
  assert.equal(app.AccountHeaderLine({provider:'openai',name:'123.abc@example.test'}).props.children[1].props.children[1].props.children,'123.abc@example.test')
  for (const provider of ['openai','codex','claude','antigravity','deepseek','workbuddy','opendesign','opencode']) {
    for (const fixed of [true,false]) for (const alias of ['', 'A long workspace alias']) {
      const acc = {...account, provider, resetCredits: 3}
      const header = app.AccountHeaderLine({provider, fixed, alias, acc, privacy: true, name: 'test@example.test'})
      const [top, identity] = header.props.children[1].props.children
      const [title, badge] = top.props.children
      assert.deepEqual([title.props.font,title.props.fontWeight,title.props.lineLimit,title.props.minScaleFactor,title.props.layoutPriority], [15,'semibold',1,1,1],provider)
      assert.equal(identity.props.font,12)
      if (alias) assert.equal(badge.props.font,11)
    }
  }
  console.log('PASS home titles: 7 providers plus OpenAI alias, uniform 15pt semibold, no scaling, original account and badge fonts')
  // The list title uses the same exact-zero rule and gray assets as the quota rows.
  const mutedColors = { light: '#60737D', dark: '#A7BAC3' }
  for (const provider of ['claude', 'codex', 'openai', 'antigravity', 'workbuddy']) {
    for (const [five, week, reliable, muted] of [[0, 60, true, true], [60, 0, true, provider !== 'workbuddy'], [0, 0, false, provider !== 'workbuddy'], [0.1, 50, true, false], [null, null, true, false], [75, 90, true, false]]) {
      const acc = { ...account, provider, available: false, fiveHour: { ...win, remainingPercent: five }, sevenDay: { ...win, remainingPercent: week }, credits: { reliable, remaining: five } }
      const header = JSON.parse(current.snapshot(app.AccountHeaderLine({ provider, name: 'u@example.test', fixed: true, alias: '主号', acc })))
      const icon=header.props.children[0].props.children, name=header.props.children[1].props.children[1]
      assert.equal(name.type,'Text');assert.equal(header.props.children[1].props.children.length,2)
      assert.equal(name.props.children, 'u@example.test'); assert.deepEqual(name.props.foregroundStyle, muted ? mutedColors : {...api.tide.ink})
      assert.deepEqual(icon.props.frame, { width: 23, height: 23 })
      if (provider === 'antigravity' || provider === 'workbuddy') {
        const image = provider === 'antigravity' ? api.antigravityBrandImage : api.workBuddyBrandImage
        assert.equal(JSON.stringify(icon.props.image), JSON.stringify(image(muted)))
      } else {
        const path = provider === 'claude' ? api.CLAUDE_PATH : api.OPENAI_PATH
        const normal = provider === 'claude' ? api.CLAUDE_SVG : api.OPENAI_SVG
        assert.equal(JSON.stringify(icon.props.code), JSON.stringify(muted ? { light: api.iconSvg(path, mutedColors.light), dark: api.iconSvg(path, mutedColors.dark) } : normal))
      }
      assert.equal(header.props.children[1].props.children[0].props.children[1].props.foregroundStyle.light, '#007D70')
    }
  }
  console.log('PASS account list email and brand: 5h/7d exact zero, reliable WorkBuddy zero, unknown/fractional/recovered, no ordinal prefix, normal alias')
  for(const [acc,plan] of [[{...account,provider:'openai',planName:'Pro 100'},'Pro 100'], [{...account,provider:'antigravity',antigravity:{tier:'Google AI Pro',groups:[]}},'Google AI Pro']]){
    const title = alias => current.snapshot(app.AccountHeaderLine({provider:acc.provider,name:'fixture@example.test',acc,alias}))
    assert.ok(title('').includes(plan));assert.ok(title('').includes('fixture@example.test'))
    assert.ok(title('My name').includes('My name'));assert.ok(!title('My name').includes(plan))
  }
  const bar = JSON.parse(current.snapshot(app.MiniQuotaBar({ remaining: 70, count: 10, height: 4 })))
  assert.deepEqual(bar.props.children[0].props.fill, {light:'#1C1C1E',dark:'#FFFFFF'})
  assert.deepEqual(bar.props.children[6].props.fill, {light:'#2E9E4F',dark:'#7ED957'})
  assert.deepEqual(bar.props.children[7].props.fill, {light:'rgba(0, 0, 0, 0.13)',dark:'rgba(255, 255, 255, 0.14)'})
  for(const [remainingPercent,light,dark] of [[20,'#D93025','#FF453A'],[60,'#D9770B','#FF9F0A'],[61,'#2E9E4F','#7ED957'],[0,'#5E6068','#8E8E93']]){
    const acc={...account,sevenDay:{...win,remainingPercent,usedPercent:100-remainingPercent}}
    const home=JSON.parse(current.snapshot(app.AccountDashboardMeta({acc})))
    const detail=JSON.parse(current.snapshot(app.AccountCacheSections({account:acc})))
    for(const [node,label] of [[home,remainingPercent+'%'],[detail,'剩余额度 '+remainingPercent+'%']]){
      const colors=[]
      JSON.stringify(node,(_,v)=>{if(v?.type==='Text'&&v.props.children===label)colors.push(v.props.foregroundStyle);return v})
      assert.deepEqual(colors,[{light,dark}])
    }
  }
  const quotaMeta = current.snapshot(app.AccountDashboardMeta({ acc: { ...account, resetCredits: 3 } }))
  assert.ok(quotaMeta.includes('5h') && quotaMeta.includes('7d') && quotaMeta.includes('63%'))
  for (const provider of ['openai','codex','claude','antigravity']) {
    const blank = {usedPercent:null,remainingPercent:null,resetsAt:null}
    for (const source of ['official','parrot','sub2api']) {
      const a = {...account,provider,fiveHour:blank}
      const row = current.snapshot(app.AccountDashboardMeta({acc:a}))
      assert.ok(row.includes('7d') && row.includes('63%') && !row.includes('5h'))
      const detail = current.snapshot(app.AccountCacheSections({account:a,source}))
      assert.ok(detail.includes('7 d') && !detail.includes('5 h'))
      assert.ok(api.isWeeklyOnly({...a,sevenDay:{...win,remainingPercent:0}}))
      assert.ok(!api.isWeeklyOnly({...a,sevenDay:blank}))
      for(const field of [{remainingPercent:0},{usedPercent:0},{resetsAt:win.resetsAt}])assert.ok(!api.isWeeklyOnly({...a,fiveHour:{...blank,...field}}))
    }
  }
  for (const provider of ['deepseek','workbuddy']) assert.ok(!api.isWeeklyOnly({...account,provider,fiveHour:{usedPercent:null,remainingPercent:null,resetsAt:null}}))
  const dsMeta = current.snapshot(app.AccountDashboardMeta({ acc: { ...account, provider: 'deepseek', balance: { money: [{ currency: 'CNY', total: '12.50', granted: '2.50', toppedUp: '10.00', weekCost: null }], fetchedAt: now, stale: false, error: null, available: true, auth: 'API Key' } } }))
  assert.ok(dsMeta.includes('¥ 12.50') && dsMeta.includes('API Key'))
  const wbMeta = current.snapshot(app.AccountDashboardMeta({ acc: { ...account, provider: 'workbuddy', credits: { remaining: 80, capacity: 100, used: 20, reliable: true, status: 'known', complete: true, fetchedAt: now, packages: [], checkin: { checked: true, observedAt: now, active: true } } } }))
  assert.ok(wbMeta.includes('剩余积分 80') && wbMeta.includes('已签到'))

  // 1.76/1.77 regressions (App config validation & zero-account overview):
  assert.match(api.validateParrotConfig('', 'key') || '', /请填写/)
  assert.match(api.validateParrotConfig('https://parrot.test', '  ') || '', /请填写/)
  assert.match(api.validateParrotConfig('ftp://parrot.test', 'key') || '', /http/)
  assert.match(api.validateParrotConfig('https://user:pass@parrot.test', 'key') || '', /不含账号密码/)
  assert.match(api.validateParrotConfig('https://parrot.test?x=1', 'key') || '', /不含账号密码/)
  assert.equal(api.validateParrotConfig('https://parrot.test/', 'key'), null)

  current.store.clear()
  current.store.set('ai_usage_official_cache_v1', { accounts: [], today: null, month: null, todayByFamily: {}, monthByFamily: {}, fetchedAt: now })
  assert.equal(api.cachedDashboardOverview('official', 'parrot').quotaFetchedAt, null)
  current.store.set('ai_usage_cache_v1', { accounts: [account], today: metric, month: metric, todayByFamily: {}, monthByFamily: {}, fetchedAt: now })
  assert.equal(api.cachedDashboardOverview('parrot', 'parrot').quotaFetchedAt, now)
  assert.equal(api.cachedDashboardOverview('parrot', 'parrot').statsFetchedAt, now)

  // 1.78 audit regressions:
  // (1) fmtTime(0) / invalid timestamp returns "--:--", never epoch 08:00
  assert.equal(api.fmtTime(0), '--:--')
  assert.equal(api.fmtTime(-1), '--:--')
  assert.equal(api.fmtTime(NaN), '--:--')

  // (2) IEEE-754 float subtraction cleanup (100 - 94.2 === 5.8, while preserving 87.66)
  assert.equal(api.mapClaudeUsage({ five_hour: { utilization: 94.2 }, seven_day: { utilization: 12.34 } }).fiveHour.remainingPercent, 5.8)
  assert.equal(api.mapClaudeUsage({ five_hour: { utilization: 94.2 }, seven_day: { utilization: 12.34 } }).sevenDay.remainingPercent, 87.66)
  assert.equal(api.mapOfficialUsage({ rate_limit: { primary_window: { limit_window_seconds: 18000, used_percent: 94.2 } } }).fiveHour.remainingPercent, 5.8)
  const floatDetail = detailText({ ...account, provider: 'claude', fiveHour: { usedPercent: 94.2, remainingPercent: 100 - 94.2, resetsAt: null } })
  assert.ok(floatDetail.includes('剩余额度 5.8%') && !floatDetail.includes('5.799999'))

  // (3) Cached Sub2API Antigravity account without 5h/7d windows shows model quota summary instead of "暂未读取缓存"
  const agNoWin = { ...account, provider: 'antigravity', fiveHour: { usedPercent: null, remainingPercent: null, resetsAt: null }, sevenDay: { usedPercent: null, remainingPercent: null, resetsAt: null }, antigravity: { tier: 'Pro', creditAmount: 100, minimumCreditAmount: 1, groups: [{ name: 'Model A', buckets: [] }] } }
  const agMeta = current.snapshot(app.AccountDashboardMeta({ acc: agNoWin }))
  assert.ok(detailText(agNoWin).includes('套餐 Google AI Pro'))
  for(const [code,label] of [['FREE','Individual'],['PRO','Google AI Pro'],['ULTRA','Google AI Ultra'],['UNKNOWN','']]){
    const map=raw=>api.mapSub2APIAccount({id:42,name:'Google',platform:'antigravity'},{subscription_tier:code,subscription_tier_raw:raw},null)
    assert.equal(api.accountPlan(map(null)),label);assert.equal(api.accountPlan(map('Google AI Plus')),'Google AI Plus')
  }
  assert.equal(api.accountPlan({...account,provider:'workbuddy',credits:{remaining:100,packages:[{name:'Pro'}]}}),'')
  assert.equal(api.accountPlan({...account,provider:'deepseek',balance:{available:true}}),'')
  assert.ok(agMeta.includes('套餐 Google AI Pro') && agMeta.includes('Credits 100') && agMeta.includes('1 组模型配额') && !agMeta.includes('暂未读取缓存'))

  // (4) DashboardHeroCard passes hasAccounts -> zero Keychain reads even when official cache has accounts
  let kcReads = 0
  const origGet = current.kc.get.bind(current.kc)
  current.kc.get = k => { kcReads++; return origGet(k) }
  current.store.set('ai_usage_official_cache_v1', { accounts: [account], today: null, month: null, todayByFamily: {}, monthByFamily: {}, fetchedAt: now })
  app.DashboardHeroCard({ source: 'official', statisticsSource: 'parrot', accountCount: 1, hiddenCount: 0 })
  assert.equal(kcReads, 0, 'DashboardHeroCard must never read Keychain')
  current.kc.get = origGet

  // (5) clearSub2APIConfig cleans sub2api order and widget names symmetrically with clearConfig
  api.saveAccountOrder(['sub2api:1'], 'sub2api')
  api.saveWidgetName('sub2api:1', 'SubAlias', 'sub2api')
  api.clearSub2APIConfig()
  assert.equal(api.getWidgetName('sub2api:1', 'sub2api'), '')
  assert.equal(current.store.has('ai_usage_sub2api_order_v1'), false)

  // (6) logoutOfficial keeps local widget projection while other official accounts exist, removes when all gone
  current.kc.set('ai_usage_antigravity_oauth_v1', JSON.stringify([{ id: 'antigravity:u1', email: 'a@test', access: 'A', refresh: 'R', expiresAt: now + 60000 }]))
  current.kc.set('ai_usage_claude_oauth_v1', JSON.stringify([{ id: 'claude:u2:o2', accountId: 'u2', organizationId: 'o2', email: 'c@test', access: 'A2', refresh: 'R2', expiresAt: now + 60000, scope: 'user:profile' }]))
  api.requestLocalWidgetProjection('official')
  assert.equal(current.store.has('ai_usage_antigravity_local_widget_until_v1'), true)
  api.logoutOfficial('antigravity:u1')
  assert.equal(current.store.has('ai_usage_antigravity_local_widget_until_v1'), true, 'Claude account still present')
  api.logoutOfficial('claude:u2:o2')
  assert.equal(current.store.has('ai_usage_antigravity_local_widget_until_v1'), false, 'All official accounts removed')

  // (7) Logged-out official account cannot recreate orphaned alias from stale WidgetNamePage.save()
  api.saveSource('official')
  current.kc.set('ai_usage_claude_oauth_v1', JSON.stringify([{ id: 'claude:stale:org', accountId: 'stale', organizationId: 'org', email: 's@test', access: 'A', refresh: 'R', expiresAt: now + 60000, scope: 'user:profile' }]))
  api.saveWidgetName('claude:stale:org', 'OldAlias', 'official')
  const stalePage = app.WidgetNamePage({ account: { ...account, id: 'claude:stale:org' }, source: 'official', onSaved: () => { throw Error('logged-out detail must not save') } })
  const saveBtn = stalePage.props.children[0].props.children[1].props.children[2]
  api.logoutOfficial('claude:stale:org')
  assert.equal(api.getWidgetName('claude:stale:org', 'official'), '')
  saveBtn.props.action()
  assert.equal(api.getWidgetName('claude:stale:org', 'official'), '')

  // (8) 1.81 Settings UI row components match scriptgit-style icon cards
  const iconRow = current.snapshot(app.SettingIconRow({ icon: 'rectangle.on.rectangle.angled', title: '预览桌面小组件', subtitle: '实时查看小号、中号、大号与锁屏效果', fgColor: { light: '#0A84FF', dark: '#409CFF' }, bgColor: { light: 'rgba(0, 122, 255, 0.12)', dark: 'rgba(10, 132, 255, 0.22)' }, showChevron: true }))
  assert.ok(iconRow.includes('预览桌面小组件') && iconRow.includes('实时查看小号、中号、大号与锁屏效果') && iconRow.includes('chevron.right'))
  const controlLabel = current.snapshot(app.SettingControlLabel({ icon: 'person.2.fill', title: '账号来源', subtitle: '选择账号与额度获取方式', fgColor: { light: '#0A84FF', dark: '#409CFF' }, bgColor: { light: 'rgba(0, 122, 255, 0.12)', dark: 'rgba(10, 132, 255, 0.22)' } }))
  assert.ok(controlLabel.includes('账号来源') && controlLabel.includes('person.2.fill'))

  // (9) 1.82 refresh interval options: 1h / 2h / 3h, legacy 5/15/30 falls back to 60
  assert.deepEqual(Array.from(api.REFRESH_OPTIONS), [60, 120, 180])
  for (const legacy of [5, 15, 30]) {
    current.store.set('ai_usage_refresh_minutes_v1', legacy)
    assert.equal(api.getRefreshMinutes(), 60)
  }

  // (10) 1.84 disabled opacity & safe remote test error redaction
  const enabledRow = JSON.parse(current.snapshot(app.SettingIconRow({ icon: 'checkmark.circle.fill', title: '保存并测试', fgColor: { light: '#2E9E4F', dark: '#7ED957' }, bgColor: { light: 'rgba(52, 199, 89, 0.13)', dark: 'rgba(48, 209, 88, 0.22)' } })))
  const disabledRow = JSON.parse(current.snapshot(app.SettingIconRow({ icon: 'checkmark.circle.fill', title: '正在测试连接…', fgColor: { light: '#2E9E4F', dark: '#7ED957' }, bgColor: { light: 'rgba(52, 199, 89, 0.13)', dark: 'rgba(48, 209, 88, 0.22)' }, disabled: true })))
  for(const row of [enabledRow,disabledRow]){
    assert.equal(row.props.frame.height,44);assert.equal(row.props.background.type,'RoundedRectangle')
    assert.equal(row.props.contentShape.shape,'rect');assert.equal(row.props.children[0].props.minLength,0)
    assert.deepEqual(row.props.children[0],row.props.children.at(-1))
    assert.deepEqual(row.props.children.map(n=>n.type),['Spacer','Image','Text','Spacer'])
  }
  assert.equal(enabledRow.props.opacity, 1)
  assert.equal(disabledRow.props.opacity, 0.45)
  assert.equal(app.safeRemoteTestError('parrot', '管理密钥无效'), '管理密钥无效')
  assert.equal(app.safeRemoteTestError('parrot', 'HTTP 503 LOGIN_FAILED'), 'Parrot测试失败（HTTP 503 LOGIN_FAILED）')
  assert.ok(!app.safeRemoteTestError('parrot', 'TypeError: SECRET-KEY-LEAK at https://internal').includes('SECRET'))
  assert.equal(app.safeRemoteTestError('sub2api', 'Sub2API HTTP 401，GET /api/v1/admin/accounts'), 'Sub2API HTTP 401，GET /api/v1/admin/accounts')
  assert.ok(!app.safeRemoteTestError('sub2api', 'FetchError: SECRET-ADMIN-KEY').includes('SECRET'))
  assert.ok(index.includes('autocorrectionDisabled textInputAutocapitalization="never"'))
  assert.ok(index.includes('try { clearSub2APIConfig() } catch'))
  assert.ok(index.includes('setSubError(""); setSubKey(""); setSubKeyEditing(false); setSubUrl(""); setHasSubKey(false); setAccounts(cachedAccounts()); if (!await test()) await Widget.reloadAll()'))

  // WorkBuddy home summary rounds only the displayed amount; balance/bar keeps full precision.
  for (const [remaining, reliable, label] of [[4217.570000003, true, '4,217.57'], [12.756, true, '12.76'], [0, true, '0.00'], [1e-8, true, '<0.01'], [null, true, '未提供'], [4217.570000003, false, '未提供']]) {
    const credits = Object.freeze({ remaining, capacity: 5000, reliable })
    const acc = { ...account, provider: 'workbuddy', credits }
    const meta = app.AccountDashboardMeta({ acc })
    const text = current.snapshot(meta)
    assert.ok(text.includes(`剩余积分 ${label}`) && !text.includes('4217.570000003'))
    const bar = meta.props.children[1]
    if (typeof remaining === 'number' && reliable) assert.equal(bar.props.remaining, (remaining / 5000) * 100)
    else assert.equal(bar, null)
  }
  const detail = detailText({...account,provider:'workbuddy',credits:{reliable:true,remaining:3693.840000399997,capacity:3723,used:29.16,
    packages:[{name:'fixture',remaining:70.8400004,used:29.16,capacity:100},{name:'tiny',remaining:1e-8,used:0,capacity:1}]}})
  for(const label of ['剩余积分 3,693.84','剩余 70.84 · 已用 29.16%','剩余 <0.01'])assert.ok(detail.includes(label),detail)
  assert.doesNotMatch(detail,/840000/)
  assert.equal(api.fmtWorkBuddyNumber(4217.570000003), '4217.570000003', 'full precision formatter outside dashboard is unchanged')

  current.store.clear()
  current.kc.clear()
}
console.log('PASS cleanup: shared 2.80 version, standalone SVG, zero unused symbols, reset/date, fmtTime(0), float precision, AG summary, zero-KC hero, symmetric cleanup, settings UI, hourly intervals, test feedback/reload and WorkBuddy dashboard precision')
if (process.env.CLEANUP_BASELINE_DIR) {
  const baselineDir = process.env.CLEANUP_BASELINE_DIR, previous = runtime(baselineDir), oldApi = previous.load('api.ts'), oldApp = previous.load('index.tsx'), oldWidget = previous.load('widget.tsx')
  assert.equal(svg, oldApi.WORKBUDDY_SVG ?? fs.readFileSync(path.join(baselineDir, 'assets/workbuddy-original.svg'), 'utf8'), 'SVG source preserved byte-for-byte')
  for (const muted of [false, true]) assert.equal(JSON.stringify(api.workBuddyBrandImage(muted)), JSON.stringify(oldApi.workBuddyBrandImage(muted)), 'all embedded PNG bytes unchanged')
  let details = 0, trees = 0
  for (const at of [undefined, null, NaN, Infinity, -1, 0, 1, now, 8640000000000000, 8640000000000001]) {
    const a = { ...account, provider: 'deepseek', balance: { fetchedAt: at, weekFetchedAt: at, auth: '网页Token', money: [{ currency: 'CNY', total: '1', weekCost: '0' }] } }
    assert.equal(detail(a), previous.snapshot(oldApp.AccountCacheSections({ account: a, source: 'official' }))); details++
  }
  for (const value of [undefined, null, '', 'invalid', '1970-01-01T00:00:00Z', '1969-12-31T16:00:00Z', '2027-01-01T09:02:03+09:00', '+275760-09-13T00:00:00.000Z']) {
    for (const a of [{ ...account, fiveHour: { ...win, resetsAt: value } }, { ...account, provider: 'workbuddy', credits: { packages: [{ name: 'Fixture', expiresAt: value, cycleEnd: value }] } }]) {
      assert.equal(detail(a), previous.snapshot(oldApp.AccountCacheSections({ account: a, source: 'parrot' }))); details++
    }
  }
  const metric = { requests: 2, inputTokens: 3, outputTokens: 4, cacheReadTokens: 5, cacheCreationTokens: 6, totalTokens: 18, costUsd: 0.1 }
  for (const family of ['systemSmall', 'systemMedium', 'systemLarge', 'systemExtraLarge', 'accessoryRectangular', 'accessoryCircular', 'accessoryInline'])
    for (const count of [0, 1, 2, 3, 4]) for (const stale of [false, true]) for (const stats of [false, true]) {
      current.scripting.Widget.family = previous.scripting.Widget.family = family
      const data = { accounts: Array.from({ length: count }, (_, i) => ({ ...account, id: 'fixture-' + i })), fetchedAt: now, today: stats ? metric : null, month: stats ? metric : null, todayByFamily: {}, monthByFamily: {} }
      assert.equal(current.snapshot(widget.Root({ data, error: null })), previous.snapshot(oldWidget.Root({ data, stale, error: null })), family + '/' + count + '/' + stale + '/' + stats); trees++
    }
  for (const error of [null, 'fixture failure']) assert.equal(current.snapshot(widget.Root({ data: null, error })), previous.snapshot(oldWidget.Root({ data: null, stale: true, error })))
  console.log(`PASS baseline: exact SVG/PNG bytes; ${details} detail trees (including date boundaries); ${trees} expanded widget trees plus missing-data states identical including layout/fonts`)
}
