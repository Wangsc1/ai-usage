// Real manager loaders + detail/cache/forecast paths. Virtual host only; no external traffic.
const assert = require('node:assert/strict')
const { runtime, ok } = require('./widget-deadline.cjs')
const par = data => ok({ data }), sub = data => ok({ code: 0, data })
const http = status => ({ status, json: async () => ({ error: { code: 'DO-NOT-COPY' } }) })
const minute = 60000
const byId = (result, id) => result.data.accounts.find(a => a.id === id)
const pa = (accountId, provider = 'openai') => ({ accountId, provider, displayName: accountId, enabled: true, available: true })
const detail = (account, remainingPercent, count) => par({ account, usageWindows: [{ name: 'fiveHour', usedPercent: 100 - remainingPercent, remainingPercent }], plan: { resetCreditCount: count } })
function parrot(rows) {
  const r = runtime('parrot'), routes = {}, list = { items: rows }
  let logins = 0
  r.handler(url => {
    if (url.includes('/stats/summary')) return par({ overall: { total: 1 } })
    if (url.endsWith('/auth/sessions')) return { status: 201, json: async () => ({ data: { credential: `fixture-${++logins}` } }) }
    if (url.includes('/channels?')) return ok({ data: [], meta: { page: 1, hasNext: false } })
    if (url.includes('/oauth/accounts?')) return par(list)
    const response = routes[url.split('/').pop()]
    return typeof response === 'function' ? response() : response ?? http(503)
  })
  return { r, routes, list, logins: () => logins }
}
async function parrotIsolation() {
  const a = pa('A'), b = pa('B', 'claude'), { r, routes, list, logins } = parrot([a, b])
  const load = () => r.api.loadUsage(), one = () => r.api.refreshAccount('A', 'parrot')
  routes.A = detail(a, 95, 1)
  let res = await load()
  assert.ok(res.partialRefresh && res.stale); assert.equal(byId(res, 'A').fiveHour.remainingPercent, 95)
  assert.equal(byId(res, 'B').quotaAt, 0); assert.match(byId(res, 'B').readError, /暂无缓存/)
  routes.B = detail(b, 12, 4); await r.tick(minute)
  res = await load(); const first = res.data.fetchedAt
  assert.equal(res.stale, false); assert.ok(!byId(res, 'B').readError)
  r.api.saveAccountOrder(['B', 'A']); r.api.hideAccount('B', 'parrot')
  for (const status of [503, 404]) {
    await r.tick(minute); routes.B = http(status); routes.A = detail(a, 45, 1)
    res = await load(); assert.equal(res.data.fetchedAt, first); assert.equal(res.data.accounts.length, 1)
    assert.equal(byId(res, 'A').fiveHour.remainingPercent, 45); assert.equal(byId(res, 'A').quotaAt, r.now())
    const old = r.store.get('ai_usage_cache_v1').accounts[0]
    assert.equal(old.id, 'B'); assert.ok(old.quotaStale); assert.equal(old.quotaAt, first); assert.equal(old.fiveHour.remainingPercent, 12)
    assert.match(old.readError, new RegExp(status)); assert.equal(old.resetCredits, status === 503 ? 4 : null)
  }
  r.api.restoreHiddenAccounts('parrot'); routes.B = detail(b, 14, 4)
  assert.equal((await r.api.refreshAccount('B', 'parrot')).error, null)
  assert.equal(r.api.cachedAccounts()[0].fiveHour.remainingPercent, 14); assert.ok(!r.api.cachedAccounts()[0].quotaStale)
  const at = byId(res, 'A').quotaAt
  for (const bad of [detail(pa('other'), 12, 4), detail(pa('A', 'claude'), 12, 4), par({ account: a, accountId: 'other', resetCreditCount: 4 })]) {
    await r.tick(100); routes.A = bad
    const result = await one(); assert.equal(result.account, null); assert.match(result.error, /不匹配/)
    res = await load(); const current = byId(res, 'A')
    assert.ok(current.quotaStale); assert.match(current.readError, /不匹配/); assert.equal(current.quotaAt, at)
    assert.equal(current.fiveHour.remainingPercent, 45); assert.equal(current.resetCredits, 1); assert.equal(byId(res, 'B').fiveHour.remainingPercent, 14)
  }
  routes.A = detail(undefined, 56.75, 0)
  const legacy = await one(); assert.equal(legacy.error, null); assert.equal(legacy.account.fiveHour.remainingPercent, 56.75); assert.equal(legacy.account.resetCredits, 0)
  for (const count of [-1, 0.1, NaN, Infinity, '2', Number.MAX_SAFE_INTEGER + 1]) {
    routes.A = detail(a, 31.25, count)
    assert.equal((await one()).account.resetCredits, null); assert.equal(byId(await load(), 'A').resetCredits, null)
  }
  for (const invalid of [-1, 101, Infinity, NaN, '40']) {
    routes.A = detail(a, invalid, 4); assert.match((await one()).error, /百分比/)
    assert.equal(byId(await load(), 'A').fiveHour.remainingPercent, 31.25)
  }
  routes.A = par({ usageWindows: [{ name: 'sevenDay', remainingPercent: 0 }] })
  res = await load(); assert.equal(byId(res, 'A').fiveHour.remainingPercent, null); assert.equal(byId(res, 'A').sevenDay.remainingPercent, 0)
  routes.A = detail(a, 88, 2); routes.B = http(401)
  res = await load(); assert.equal(logins(), 1); assert.ok(res.stale && !res.partialRefresh); assert.equal(byId(res, 'A').fiveHour.remainingPercent, null)
  let denied = true; routes.B = () => { if (denied) { denied = false; return http(401) } return detail(b, 11, 0) }
  res = await load(); assert.equal(logins(), 2); assert.equal(res.error, null); assert.equal(byId(res, 'A').fiveHour.remainingPercent, 88)
  list.hasNext = true; routes.A = detail(a, 35, 0); res = await load()
  assert.ok(res.stale && !res.partialRefresh); assert.equal(byId(res, 'A').fiveHour.remainingPercent, 88)
}
const row = (id, platform) => ({ id, platform, name: String(id), status: 'active', type: 'oauth' })
const codex = (used_percent, credits) => ({ rate_limit: { primary_window: { limit_window_seconds: 18000, used_percent } }, rate_limit_reset_credits: credits })
function sub2(rows) {
  const r = runtime('sub2api'), routes = {}
  r.handler(url => {
    if (url.includes('/accounts?lite')) return sub({ items: rows, pages: 1 })
    const [, id, path] = url.match(/\/accounts\/(\d+)(?:\/(.*))?$/) ?? []
    if (!path) return sub(rows.find(a => a.id === Number(id)))
    const response = routes[`${id}/${path}`]
    return typeof response === 'function' ? response() : response ?? http(503)
  })
  return { r, routes, load: () => r.api.loadUsage(), one: n => r.api.refreshAccount('sub2api:' + n, 'sub2api') }
}
async function businessFailures() {
  const rows = [row(1, 'anthropic'), row(2, 'openai')], { r, routes, load, one } = sub2(rows)
  routes['1/usage'] = sub({ five_hour: { utilization: 12 } }); routes['1/claude/reset-credits'] = sub({ available_count: 2 })
  routes['2/quota'] = sub(codex(35, { available_count: 3 }))
  const initial = await load(), at = initial.data.fetchedAt
  await r.tick(5 * minute)
  routes['1/usage'] = sub({ needs_reauth: true, error: 'DO-NOT-COPY' })
  routes['2/quota'] = sub({ error_code: 'unavailable', ...codex(99, { available_count: 9 }) })
  for (const n of [1, 2]) {
    const fail = await one(n); assert.equal(fail.account, null); assert.match(fail.error, n === 1 ? /重新授权/ : /Codex/)
  }
  const failed = await load(); assert.ok(failed.stale && !failed.partialRefresh); assert.equal(failed.data.fetchedAt, at)
  assert.doesNotMatch(JSON.stringify(failed), /DO-NOT-COPY/)
  for (const [i, a] of failed.data.accounts.entries()) {
    assert.equal(a.quotaAt, at); assert.ok(a.quotaStale && a.readError); assert.equal(a.fiveHour.remainingPercent, [88, 65][i])
  }
  routes['1/usage'] = sub({ five_hour: null, seven_day: { utilization: 0 } })
  routes['2/quota'] = sub({ rate_limit: { allowed: false, limit_reached: true }, rate_limit_reset_credits: { available_count: 0 } })
  const recovery = await load(); assert.equal(recovery.error, null); assert.equal(byId(recovery, 'sub2api:1').sevenDay.remainingPercent, 100)
  assert.equal(byId(recovery, 'sub2api:2').fiveHour.remainingPercent, null); assert.equal(byId(recovery, 'sub2api:2').quotaAt, r.now())
  routes['1/usage'] = sub({ five_hour: null, seven_day: null }); assert.equal((await one(1)).account.sevenDay.remainingPercent, null)
  const ds = sub2([row(3, 'deepseek')]); ds.routes['3/balance'] = sub({ success: true, balances: [{ currency: 'CNY', balance: '3.50' }], fetched_at: ds.r.now() / 1000 })
  const before = await ds.load(); await ds.r.tick(5 * minute); ds.routes['3/balance'] = http(503)
  const after = await ds.load(); assert.ok(after.stale && !after.partialRefresh); assert.match(after.error, /DeepSeek/)
  assert.equal(after.data.fetchedAt, before.data.fetchedAt); assert.equal(after.data.accounts[0].quotaAt, before.data.accounts[0].quotaAt)
  assert.equal(after.data.accounts[0].balance.fetchedAt, before.data.accounts[0].balance.fetchedAt)
  assert.equal(after.data.accounts[0].balance.money[0].total, '3.50')
  rows.push(row(3, 'deepseek')); const mixed = await load(); assert.ok(mixed.stale && mixed.partialRefresh); assert.equal(byId(mixed, 'sub2api:3').quotaAt, 0)
}
async function forecast() {
  const r = runtime(), reset = r.now() / 1000 + 86400, account = { ...row(1, 'openai'), credentials: { email: 'fixture@example.test' } }
  r.configure('sub2api'); r.api.saveStatisticsSource('sub2api')
  let utilization = 40
  r.handler(url => url.includes('/accounts?lite') ? sub({ items: [account], pages: 1 }) : url.endsWith('/accounts/1/usage') ?
    sub({ seven_day: { utilization, resets_at: new Date(reset * 1000).toISOString(), window_stats: { tokens: 4000, cost: 4 } } }) :
    url.endsWith('/wham/usage') ? ok({ rate_limit: { primary_window: { limit_window_seconds: 604800, used_percent: 10, reset_at: reset } }, rate_limit_reset_credits: { available_count: 0 } }) : http(503))
  const result = await r.api.loadUsage()
  const refresh = async () => { await r.api.refreshAppForecasts(result.data.accounts, 'official', () => true); return r.api.quotaForecast(r.api.cachedAccounts()[0]) }
  const f = await refresh(); assert.equal(f.tokens, 10000); assert.equal(f.cost, 10); assert.equal(f.used, 10); assert.equal(r.api.cachedAccounts()[0].sevenDay.remainingPercent, 90)
  const cache = r.store.get('ai_usage_forecast_official_v1'); delete cache.entries[0].data.sevenDay.sub2Basis
  assert.equal(r.api.quotaForecast(r.api.cachedAccounts()[0]), undefined)
  for (utilization of [undefined, 0, 101, -5, '40']) assert.equal(await refresh(), undefined)
}
async function inventory() {
  const a = pa('A'), p = parrot([a]); p.routes.A = detail(a, 45, 3); await p.r.api.loadUsage()
  p.routes.A = detail(a, 12, undefined); await p.r.tick(29 * minute)
  const cached = (await p.r.api.refreshAccount('A', 'parrot')).account
  assert.ok(cached.resetCardCached); assert.equal(cached.resetCredits, 3); assert.equal(cached.fiveHour.remainingPercent, 12)
  await p.r.tick(minute); assert.equal(p.r.api.cachedAccounts()[0].resetCredits, null)
  assert.equal((await p.r.api.loadUsage()).data.accounts[0].resetCredits, null)
  p.routes.A = detail(a, 43, 3); await p.r.api.loadUsage(); p.routes.A = http(403); await p.r.api.refreshAccount('A', 'parrot')
  p.routes.A = detail(a, 42, undefined); assert.equal((await p.r.api.loadUsage()).data.accounts[0].resetCredits, null)
  const rows = [row(1, 'anthropic'), row(2, 'openai')], { r, routes, load, one } = sub2(rows)
  const cards = '1/claude/reset-credits'; routes['1/usage'] = sub({ five_hour: { utilization: 15 } })
  routes[cards] = sub({ available_count: 4 }); routes['2/quota'] = sub(codex(10, { available_count: 2 }))
  await load(); await r.tick(16 * minute); routes[cards] = http(503); routes['2/quota'] = sub(codex(55, {}))
  const partial = await load(); assert.match(partial.error, /重置卡/)
  for (const [i, a] of partial.data.accounts.entries()) { assert.equal(a.resetCredits, [4, 2][i]); assert.ok(a.resetCardCached); assert.equal(a.quotaAt, r.now()) }
  await r.tick(minute); routes[cards] = sub({}); const miss = await one(1); assert.equal(miss.account.resetCredits, 4); assert.ok(miss.account.resetCardCached)
  routes[cards] = http(403); assert.equal((await one(1)).account.resetCredits, null)
  routes[cards] = sub({ available_count: 0 }); assert.equal((await one(1)).account.resetCredits, 0)
  routes['2/quota'] = sub(codex(40, { available_count: 0 })); assert.equal((await one(2)).account.resetCredits, 0)
  routes['2/quota'] = sub(codex(41)); assert.equal((await one(2)).account.resetCredits, null)
  rows[0].type = 'setup-token'; assert.equal(byId(await load(), 'sub2api:1').resetCredits, null)
  routes['2/quota'] = sub(codex(20, { available_count: 1, credits: [{ expires_at: new Date(r.now() + minute).toISOString() }] }))
  await one(2); await r.tick(minute); routes['2/quota'] = sub(codex(45)); assert.equal((await one(2)).account.resetCredits, null)
  // Synthetic server-selected claim, followed by a successful quota read without inventory.
  routes['2/quota'] = sub(codex(20, { available_count: 2 })); const account = (await one(2)).account
  let posts = 0
  routes['2/reset-quota'] = () => { posts++; routes['2/quota'] = sub(codex(10)); return sub({ code: 'reset' }) }
  const notice = await r.api.inspectResetCards(account, 'sub2api', r.api.accountScope(), r.api.accountIdentityRevision(account.id), () => true, { card: account.resetExpiries[0], confirm: async () => true })
  assert.equal(notice.success, true, notice.message); assert.equal(posts, 1)
  assert.equal(byId(await load(), 'sub2api:2').resetCredits, null); assert.equal(posts, 1)
}
async function main() {
  await parrotIsolation(); await businessFailures(); await forecast(); await inventory()
  console.log('PASS management isolation: Parrot identity/401/pagination/numbers, Sub2API upstream errors/DeepSeek, same-snapshot forecast and bounded reset-card fallback')
}
require('./finish')(main())
