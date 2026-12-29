// Exercise the real service adapters and merge paths, with only the in-memory timeline test host.
const assert = require('node:assert/strict')
const { runtime, ok, deferred, flush } = require('./widget-deadline.cjs')
const r = runtime(), { api, kc, store } = r
const minute = 60000, day = 1440 * minute
const keys = { cn: 'ai_usage_workbuddy_cn_cli_v1', global: 'ai_usage_workbuddy_global_cli_v1',
  oc: 'ai_usage_opencode_v1', od: 'ai_usage_opendesign_v1', codex: 'ai_usage_official_oauth_v1' }
function seed(service, ...rows) {
  kc.clear(); store.clear(); r.calls.length = 0; api.saveSource('official')
  kc.set(keys[service], JSON.stringify(rows))
}
const auth = uid => ({uid, name: uid, email: `${uid}@example.test`, access: 'fixture-access', refresh: 'fixture-refresh', expiresAt: r.now() + day})
const code = uid => ({...auth(uid), id:`opencode:${uid}:org`, org:'org', workspace:'Example'})
const buddy = (uid, region = 'global') => ({...auth(uid), id:`workbuddy:${region}:cli:${uid}`, domain:region === 'cn' ? 'www.codebuddy.cn' : 'www.workbuddy.ai'})
const fail = status => ({status, json:async()=>({})})
const wb = data => ok({code:0, data})
const packages = (remaining, total = 1) => wb({Response:{Data:{TotalCount:total, Accounts:[{
  AccountId:'p1', CapacitySize:100, CapacityRemainPrecise:remaining, PackageEndTime:new Date(r.now() + day).toISOString()
}]}}})
const meters = remaining => {
  const meter = {status:'ok', percent:100-remaining, resetsAt:new Date(r.now() + day).toISOString()}
  return ok({usage:{rolling:meter, weekly:meter, monthly:meter}})
}
const rotated = (seconds=3600) => ok({access_token:'fixture-next', refresh_token:'fixture-rotated', org_id:'org', expires_in:seconds})
const detail = id => api.refreshAccount(id,'official')
const cached = id => api.officialCached().accounts.find(a => a.id === id)

async function lateBatch() {
  for (const service of ['oc','global']) {
    const oc = service === 'oc', user = (oc ? code : buddy)('concurrent'), {id} = user
    seed(service,user)
    const value = a => oc ? a.fiveHour.remainingPercent : a.credits.remaining
    let gate, waiting, deny = false, rotations = 0, quantity = 42
    r.handler(async url => {
      if (url.endsWith('/token') || url.endsWith('/refresh')) {
        rotations++
        return oc ? rotated() : wb({accessToken:'fixture-next',refreshToken:'fixture-rotated',expiresIn:3600})
      }
      if (url.endsWith('get-user-resource')) return packages(quantity)
      if (deny) { deny = false; return fail(401) }
      const answer = oc ? meters(quantity) : wb({TotalCredits:quantity})
      if (waiting) { waiting = false; await gate.promise }
      return answer
    })
    await api.loadOfficialUsage(); assert.equal(value(cached(id)),42)
    api.saveWidgetName(id,'local','official')
    for (const remove of [false,true]) {
      gate = deferred(); waiting = true
      const batch = api.loadOfficialUsage(); await flush(); assert.equal(waiting,false)
      if (remove) api.logoutOfficial(id)
      else {
        deny = true; quantity = 52
        const fresh = await detail(id); assert.equal(fresh.error,null); assert.equal(rotations,1)
        assert.equal(value(fresh.account),52); assert.equal(value(cached(id)),52)
      }
      gate.resolve(); const result = await batch
      assert.equal(api.officialAccounts().length,remove ? 0 : 1)
      assert.equal(api.officialCached()?.accounts.length ?? 0,remove ? 0 : 1)
      assert.equal(api.getWidgetName(id,'official'),remove ? '' : 'local')
      assert.deepEqual(Array.from(store.get('ai_usage_official_order_v1') ?? []),remove ? [] : [id])
      if (!remove) { assert.equal(value(cached(id)),52); assert.equal(value(result.data.accounts[0]),52) }
      else assert.ok(!result.data?.accounts.some(a => a.id === id))
    }
  }
  console.log('PASS B4 OpenCode / WorkBuddy: 401 detail rotation beats older whole read; logout is not restored')
}

async function inventory() {
  const design = uid => ({id:'opendesign:'+uid, uid, email:uid+'@example.test', control:'fixture-'+uid, workspace:'w', member:'m'})
  const a = design('first'), b = design('second')
  seed('od',a,b)
  const quota = ok({schemaVersion:1, workspaceId:'w', workspaceMemberId:'m', codingPlan:{workspaceId:'w',eligible:true,
    windows:[{durationSeconds:604800,limitCredits:'10',remainingCredits:'9'}]}})
  let outage, inventory
  const card = (lifetime = day) => ({id:'private',expiresAt:new Date(r.now()+lifetime).toISOString()})
  r.handler((url,options) => {
    const second = options.headers.Authorization === 'Bearer '+b.control
    if (url.endsWith('/preflight')) return outage && !second ? fail(503) : quota
    if (url.endsWith('/referrals/me')) return fail(503)
    return second ? ok({items:[card(),{...card(),id:'another'}]}) : inventory
  })
  for (const single of [true,false]) {
    const start = async lifetime => {
      inventory = ok({items:[card(lifetime)]}); outage = false
      const batch = await api.loadOfficialUsage(); assert.equal(batch.error,null)
      assert.equal(cached(a.id).resetCredits,1); outage = true
      return cached(a.id).openDesignCardsAt
    }
    const refresh = async (count, error, at) => {
      const before = cached(a.id), batchAt = api.officialCached().fetchedAt
      const result = single ? await detail(a.id) : await api.loadOfficialUsage()
      assert.match(result.error,/OpenDesign/)
      assert.equal(api.officialCached().fetchedAt,batchAt)
      assert.equal(cached(b.id).resetCredits,2)
      for (const row of [single ? result.account : result.data.accounts.find(row=>row.id === a.id), cached(a.id),
        api.managementAccounts().find(row=>row.id === a.id), api.cachedWidgetUsage().data.accounts.find(row=>row.id === a.id)]) {
        assert.ok(row.quotaStale); assert.equal(row.quotaAt,before.quotaAt); assert.equal(row.sevenDay.remainingPercent,90)
        assert.equal(row.resetCredits,count); assert.equal(!!row.openDesignCardError,error); assert.equal(row.openDesignCardsAt,at)
        assert.equal(row.resetExpiries?.length ?? 0,count ?? 0)
      }
    }
    const at = await start(); inventory = fail(503)
    await r.tick(29*minute); await refresh(1,true,at)
    await r.tick(minute); await refresh(null,true,undefined)
    await r.tick(minute); await refresh(null,true,undefined)
    for (const response of [fail(403),ok({items:[card()],accountId:b.uid})]) {
      await start(); inventory = response; await refresh(null,true,undefined)
    }
    await start(1000); inventory = fail(503); await r.tick(1001); await refresh(null,true,undefined)
    await start(); await r.tick(31*minute); inventory = ok({items:[]}); await refresh(0,false,r.now())
    inventory = ok({items:[card()]}); await refresh(1,false,r.now())
  }
  console.log('PASS B5 OpenDesign: failed preflight with independent empty/confirmed/denied/foreign/temporary/expired inventory; 29/30/31 minutes, two accounts')
}

function legacyLogout() {
  const legacy = {...buddy('old','cn'), id:'opaque'}, other = buddy('other','cn')
  seed('cn',legacy,other)
  const codex = {...auth('codex'), id:'codex-account', accountId:'codex-account', subject:'codex'}
  const ids = [other.id,legacy.id,codex.id]
  kc.set(keys.codex,JSON.stringify([codex]))
  for (const id of ids) api.saveWidgetName(id,'label-'+id,'official')
  api.saveAccountOrder(ids,'official')
  api.logoutOfficial(legacy.id)
  assert.deepEqual(JSON.parse(kc.get(keys.cn)),[other]); assert.deepEqual(JSON.parse(kc.get(keys.codex)),[codex])
  assert.deepEqual(Array.from(store.get('ai_usage_official_order_v1')),[other.id,codex.id])
  assert.equal(api.getWidgetName(legacy.id,'official'),'')
  for (const id of [other.id,codex.id]) assert.equal(api.getWidgetName(id,'official'),'label-'+id)
  kc.set(keys.cn,JSON.stringify([{...legacy,id:codex.id}]))
  const snapshot = JSON.stringify([[...kc],[...store]])
  assert.throws(()=>api.logoutOfficial(codex.id),/不唯一/)
  assert.equal(JSON.stringify([[...kc],[...store]]),snapshot)
  console.log('PASS B9 opaque WorkBuddy CN logout preserves other credentials/order/labels; duplicate ownership fails closed')
}

async function credits() {
  const global = buddy('international'); seed('global',global)
  let summary = wb({TotalCredits:42}), resources, renewals = 0, summaries = 0
  r.handler(url => {
    if (url.endsWith('/refresh')) { renewals++; return wb({accessToken:'fixture-new', refreshToken:'fixture-new-refresh', expiresIn:3600}) }
    if (url.endsWith('-summary')) { summaries++; return summary }
    return resources
  })
  for (resources of [fail(503),packages(9,2)]) {
    const result = await detail(global.id); assert.equal(result.error,null)
    const c = result.account.credits
    assert.equal(c.remaining,42); assert.equal(c.reliable,true); assert.equal(c.complete,false); assert.equal(c.packages.length,0)
  }
  assert.equal(summaries,2)
  summary = wb({TotalCredits:0}); resources = packages(9)
  const mismatch = (await api.loadOfficialUsage()).data.accounts[0].credits
  assert.equal(mismatch.remaining,0); assert.equal(mismatch.complete,false); assert.equal(mismatch.capacity,null)
  summary = resources = fail(401); const failed = await api.loadOfficialUsage()
  assert.equal(renewals,1); assert.equal(failed.stale,true); assert.equal(cached(global.id).credits.remaining,0)
  const cn = buddy('domestic','cn'); seed('cn',cn)
  let checkin = wb({active:true,todayCheckedIn:false}); resources = packages(7)
  r.handler(url => url.includes('checkin') ? checkin : resources)
  await api.loadOfficialUsage(); const old = cached(cn.id)
  assert.equal(old.credits.checkin.checked,false); await r.tick(minute)
  checkin = wb({active:true,todayCheckedIn:true}); resources = packages(null)
  const partial = await detail(cn.id); assert.ok(partial.error)
  for (const row of [partial.account,cached(cn.id)]) {
    assert.equal(row.credits.checkin.checked,true); assert.equal(row.credits.checkin.observedAt,r.now())
    assert.equal(row.credits.remaining,7); assert.equal(row.credits.fetchedAt,old.credits.fetchedAt); assert.equal(row.quotaAt,old.quotaAt)
  }
  checkin = fail(503); await r.tick(minute); assert.equal((await detail(cn.id)).account,null)
  assert.equal(cached(cn.id).credits.checkin.checked,true)
  console.log('PASS B10 independent INTL summary with failed/short/mismatched resources and shared 401 budget; CN check-in only update')
}

async function rotation() {
  const {set} = r.ctx.Keychain
  for (const action of ['recover','expired','replace','logout']) {
    const user = {...code('recovery'),expiresAt:action === 'recover' ? r.now()+day : r.now()}
    seed('oc',user)
    let writes = 0, renewals = 0, usages = 0
    r.ctx.Keychain.set=(key,value)=>{
      if (key !== keys.oc) return set(key,value)
      if (++writes===1) return false
      throw Error('DO-NOT-LEAK')
    }
    r.handler((url,options)=>{
      if (url.endsWith('/token')) { renewals++; return rotated(action === 'expired' ? 1 : 3600) }
      usages++
      return options.headers.Authorization === 'Bearer fixture-access' ? fail(401) : meters(55)
    })
    for (let i=0;i<2;i++) {
      const failure=await detail(user.id); assert.match(failure.error,/保存失败/); assert.doesNotMatch(failure.error,/DO-NOT-LEAK/)
    }
    assert.equal(renewals,1); assert.equal(writes,2); assert.equal(usages,action==='recover' ? 1 : 0)
    assert.doesNotMatch(JSON.stringify([...store]),/fixture-(next|rotated)/)
    r.ctx.Keychain.set=set
    if (action === 'logout') {
      api.logoutOfficial(user.id); assert.equal((await detail(user.id)).account,null); assert.equal(kc.get(keys.oc),'[]')
    } else if (action === 'expired') {
      await r.tick(1001); assert.match((await detail(user.id)).error,/已过期/); assert.equal(JSON.parse(kc.get(keys.oc))[0].refresh,user.refresh)
    } else {
      if (action === 'replace') kc.set(keys.oc,JSON.stringify([{...user,access:'different',refresh:'different',expiresAt:r.now()+day}]))
      const result=await detail(user.id); assert.equal(result.error,null); assert.equal(result.account.fiveHour.remainingPercent,55)
      assert.equal(JSON.parse(kc.get(keys.oc))[0].refresh,action === 'replace' ? 'different' : 'fixture-rotated')
    }
    assert.equal(renewals,1)
  }
  console.log('PASS B11 OpenCode save-only recovery on false/throw for 401 and proactive rotation; no replay, expiry/credential/logout guards')
}

async function main() {
  await inventory(); legacyLogout(); await credits(); await rotation(); await lateBatch()
  console.log('PASS service refresh suite complete; offline fixtures only')
}
require('./finish')(main())
