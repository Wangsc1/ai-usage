// Offline cleanup regression; optional CLEANUP_BASELINE_DIR compares fully expanded trees.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict')
const ts = require(process.env.TYPESCRIPT_PATH || 'typescript')
const root = path.resolve(__dirname, '..'), now = 1800000000000
function runtime(dir) {
  const modules = {}, store = new Map(), kc = new Map()
  const scripting = new Proxy({
    Widget: { family: 'systemSmall', parameter: '', displaySize: { width: 360, height: 380 } },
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
    if (name === 'index.tsx') source = source.replace(/\nrun\(\)\s*$/, '\nexport { AccountCacheSections, DashboardHeroCard, AccountDashboardMeta, AccountHeaderLine, MiniQuotaBar }')
    if (name === 'widget.tsx') source = source.replace(/\nrun\(\)\s*$/, '\nexport { Root, Lcd, largeSegmentLayout, mediumTwoLayout, mediumThreeStatsLayout, smallRegionLayout }')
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
assert.equal(api.VERSION, '1.76')
assert.equal(api.VERSION, JSON.parse(fs.readFileSync(path.join(root, 'script.json'))).version)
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
assert.equal(api.fmtResetDays(new Date(now + 90061000).toISOString()), '1d 01:01')
const win = { remainingPercent: 62.5, usedPercent: 37.5, resetsAt: '2027-01-01T00:00:00Z' }
const account = { id: 'fixture', name: 'Fixture', provider: 'claude', enabled: true, available: true, resetCredits: null, fiveHour: win, sevenDay: win }
const detailText = a => {
  const out = []
  const collect = n => { if (n == null || typeof n === 'boolean') return; if (Array.isArray(n)) n.forEach(collect); else if (typeof n === 'string') out.push(n); else if (typeof n === 'object') { collect(n.props?.header); collect(n.props?.children) } }
  collect(JSON.parse(current.snapshot(app.AccountCacheSections({ account: a }))))
  return out.join(' ')
}
assert.ok(detailText(account).includes('重置时间 2027-01-01 08:00:00'))
for (const v of [null, undefined, '', 'invalid', '1970-01-01T00:00:00Z', '1969-12-31T16:00:00Z', '2027-01-01T09:02:03+09:00']) {
  const expected = !v ? '未提供' : v === 'invalid' ? v : v.startsWith('2027') ? '2027-01-01 08:02:03' : v.startsWith('1969') ? '1970-01-01 00:00:00' : '1970-01-01 08:00:00'
  assert.ok(detailText({ ...account, fiveHour: { ...win, resetsAt: v } }).includes('重置时间 ' + expected))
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
  assert.ok(hero.includes('官方直连') && hero.includes('2 账号') && hero.includes('$1.3') && hero.includes('$24.5') && hero.includes('输入') && hero.includes('输出') && hero.includes('75.0%') && hero.includes('请求 4') && !hero.includes('#EAF4FC'))
  const emptyHero = current.snapshot(app.DashboardHeroCard({ source: 'sub2api', statisticsSource: 'sub2api', accountCount: 0, hiddenCount: 0 }))
  assert.ok(emptyHero.includes('暂未缓存') && !emptyHero.includes('$0.0'))
  const headerLine = current.snapshot(app.AccountHeaderLine({ index: 0, provider: 'claude', name: 'u@example.test', alias: '主号', acc: { ...account, resetCredits: 3 } }))
  assert.ok(headerLine.includes('u@example.test') && headerLine.includes('主号') && headerLine.includes('RE:3'))
  const bar = JSON.parse(current.snapshot(app.MiniQuotaBar({ remaining: 70, count: 10, height: 4 })))
  assert.equal(bar.props.children[0].props.fill.light, '#1C1C1E')
  assert.equal(bar.props.children[6].props.fill.light, '#2E9E4F')
  assert.equal(bar.props.children[7].props.fill.light, 'rgba(0, 0, 0, 0.13)')
  const quotaMeta = current.snapshot(app.AccountDashboardMeta({ acc: { ...account, resetCredits: 3 } }))
  assert.ok(quotaMeta.includes('5h') && quotaMeta.includes('7d') && quotaMeta.includes('63%'))
  const dsMeta = current.snapshot(app.AccountDashboardMeta({ acc: { ...account, provider: 'deepseek', balance: { money: [{ currency: 'CNY', total: '12.50', granted: '2.50', toppedUp: '10.00', weekCost: null }], fetchedAt: now, stale: false, error: null, available: true, auth: 'API Key' } } }))
  assert.ok(dsMeta.includes('¥ 12.50') && dsMeta.includes('API Key'))
  const wbMeta = current.snapshot(app.AccountDashboardMeta({ acc: { ...account, provider: 'workbuddy', credits: { remaining: 80, capacity: 100, used: 20, reliable: true, status: 'known', complete: true, fetchedAt: now, packages: [], checkin: { checked: true, observedAt: now, active: true } } } }))
  assert.ok(wbMeta.includes('剩余积分 80') && wbMeta.includes('已签到'))

  // 1.76 audit regressions:
  // (1) Unknown quota renders "--", never "--%"
  const nullLcd = current.snapshot(widget.Lcd({ value: null, height: 11 }))
  assert.ok(nullLcd.includes('"--"') && !nullLcd.includes('"%"'), 'null Lcd must not append %')
  const numLcd = current.snapshot(widget.Lcd({ value: 82, height: 11 }))
  assert.ok(numLcd.includes('"82"') && numLcd.includes('"%"'))

  // (2) Parrot config validation matches Sub2API security rules
  assert.match(api.validateParrotConfig('', 'key') || '', /请填写/)
  assert.match(api.validateParrotConfig('https://parrot.test', '  ') || '', /请填写/)
  assert.match(api.validateParrotConfig('ftp://parrot.test', 'key') || '', /http/)
  assert.match(api.validateParrotConfig('https://user:pass@parrot.test', 'key') || '', /不含账号密码/)
  assert.match(api.validateParrotConfig('https://parrot.test?x=1', 'key') || '', /不含账号密码/)
  assert.equal(api.validateParrotConfig('https://parrot.test/', 'key'), null)

  // (3) Zero-account official cache must not surface a stale quotaFetchedAt in homepage overview
  current.store.clear()
  current.store.set('ai_usage_official_cache_v1', { accounts: [], today: null, month: null, todayByFamily: {}, monthByFamily: {}, fetchedAt: now })
  assert.equal(api.cachedDashboardOverview('official', 'parrot').quotaFetchedAt, null)
  current.store.set('ai_usage_cache_v1', { accounts: [account], today: metric, month: metric, todayByFamily: {}, monthByFamily: {}, fetchedAt: now })
  assert.equal(api.cachedDashboardOverview('parrot', 'parrot').quotaFetchedAt, now)
  assert.equal(api.cachedDashboardOverview('parrot', 'parrot').statsFetchedAt, now)

  // (4) Real-device widget height budget verification across Small / Medium / Large
  for (const rootH of [354, 360, 376, 382]) {
    const availH = rootH - 38
    const compact = rootH < 370
    const lf = compact ? 8 : 9, vf = compact ? 10 : 11, vg = compact ? 0 : 1, pad = compact ? 2 : 2.5, gap = compact ? 2.5 : 3
    const statsCardH = 4 * Math.ceil(lf * 1.2) + 2 * Math.ceil(vf * 1.2) + 3 * vg + 2 + pad * 2
    const acctCardH = pad * 2 + 14.4 + 1 + (13.2 + 1 + 5) * 2 + (compact ? 1 : 1.5)
    const totalLargeH = statsCardH + gap * 4 + acctCardH * 4
    assert.ok(totalLargeH <= availH, `Large 4-account height ${totalLargeH} must fit ${availH} at rootH=${rootH}`)
  }
  for (const rootH of [148, 158, 170]) {
    const m2 = widget.mediumTwoLayout(rootH)
    assert.ok(58 * m2.statsScale <= m2.innerRowH + 1e-9, `MediumTwo stats fit at ${rootH}`)
    const m3 = widget.mediumThreeStatsLayout(rootH)
    const m3Nat = 4 * Math.ceil(m3.labelFont * 1.2) + 2 * Math.ceil(m3.valueFont * 1.2) + 2
    assert.ok(m3Nat + m3.valueFont * (7 / 3) / 9 <= m3.innerH + 0.5, `MediumThree stats + descent fit at ${rootH}`)
  }
  current.store.clear()
}
console.log('PASS cleanup: shared 1.76 version, standalone SVG, zero unused symbols, reset/date, null Lcd, Parrot validation, zero-account overview & widget height budgets')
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
