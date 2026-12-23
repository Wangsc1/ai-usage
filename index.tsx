import {
  Button, EditButton, ForEach, Form, HStack, Spacer, Navigation, NavigationLink, NavigationStack, Picker, Script, Section,
  SecureField, SVG, Image, Text, TextField, Widget, WebView, VStack, ZStack, useState, useEffect,
  ScrollView, LazyVGrid, ReorderableForEach, Rectangle, RoundedRectangle, modifiers, useObservable,
} from "scripting"
import { VERSION, tide, tideBanner, quotaTone, Account, QuotaForecast, quotaForecast, forecastTokens, forecastMoney, forecastAmount, refreshAppForecasts, accountPlan, isWeeklyOnly, inspectResetCards, ResetExpiry, ResetNotice, Metric, DataSource, StatisticsSource, REFRESH_OPTIONS, CLAUDE_PATH, OPENAI_PATH, iconSvg, CLAUDE_SVG, OPENAI_SVG, DEEPSEEK_SVG, antigravityBrandImage, workBuddyBrandImage, getSource, saveSource, getStatisticsSource, saveStatisticsSource, getRefreshMinutes, saveRefreshMinutes, getConfig, validateParrotConfig, saveConfig, getSub2APIConfig, saveSub2APIConfig, clearSub2APIConfig, loadUsage, refreshAccount, requestLocalWidgetProjection, accountScope, accountIdentityRevision, cachedAccounts, cachedDashboardOverview, managementAccounts, sortAccounts, saveAccountOrder, saveVisibleAccountOrder, hiddenAccountIds, hideAccount, restoreHiddenAccounts, getWidgetName, getWidgetNames, saveWidgetName, fmtPct, fmtReset, fmtResetDays, fmtTime, fmtTokens } from "./api"
import { officialAccounts, logoutOfficial, addDeepSeekAccount, ANTIGRAVITY_MODES, AntigravityMode, getAntigravityMode, saveAntigravityMode, projectAntigravityAccount, antigravityModeHint, requestAntigravityWidgetProjection, AntigravityLogin, beginAntigravityLogin, finishAntigravityLogin, cancelAntigravityLogin, CodexBrowserLogin, beginCodexBrowserLogin, finishCodexBrowserLogin, cancelCodexBrowserLogin, WorkBuddyLogin, beginWorkBuddyLogin, finishWorkBuddyLogin, cancelWorkBuddyLogin, ClaudeLogin, beginClaudeLogin, finishClaudeLogin, cancelClaudeLogin, claudeCooldownUntil, claudeCooldownMessage, fmtDeepSeekMoney, fmtWorkBuddyNumber, fmtWorkBuddyUsed, fmtWorkBuddyCheckin } from "./api"

// Modern ForEach uses Observable data + builder + editActions="move" (views/for_each).
// Guard their presence so a runtime without these exports keeps the long-press sub-page instead of failing to render.
const NATIVE_SORT = typeof EditButton !== "undefined" && EditButton != null && typeof ForEach !== "undefined" && ForEach != null
// EditMode is a host global, not a scripting export. Unsupported hosts keep native editing.
const CUSTOM_LOGIN_SORT = NATIVE_SORT && typeof useObservable === "function" && typeof EditMode !== "undefined" && EditMode != null
  && typeof EditMode.active === "function" && typeof EditMode.inactive === "function"
// Keep native reorder notifications separate from App-driven row synchronization.
function sameRowOrder(a: { id: string }[], b: { id: string }[]) {
  return a.length === b.length && a.every((row, i) => row.id === b[i].id)
}
function useSortableRows<T extends { id: string }>(rows: T[], enabled: boolean,
  commit: (ids: string[], previous: T[]) => boolean) {
  const data = typeof useObservable === "function" ? useObservable<T[]>(() => rows.slice()) : null
  const supported = NATIVE_SORT && data && Array.isArray(data.value) && typeof data.setValue === "function"
    && typeof data.subscribe === "function" && typeof data.unsubscribe === "function"
  useEffect(function syncAccountRows() {
    if (!supported || !data) return
    let syncing = false, expected = rows.slice()
    const replace = (value: T[]) => {
      syncing = true
      try { data.setValue(value.slice()) } finally { syncing = false }
    }
    const changed = (next: T[]) => {
      if (syncing) return
      const ids = Array.isArray(next) ? next.map(row => row?.id) : []
      // Native move may reorder, but must not delete/add or change row identity/metadata.
      const valid = Array.isArray(next) && ids.length === expected.length && new Set(ids).size === ids.length
        && ids.every(id => expected.some(row => row.id === id))
      if (valid && sameRowOrder(next, expected)) {
        if (JSON.stringify(next) !== JSON.stringify(expected)) replace(expected)
        return
      }
      if (!enabled || !valid || !commit(ids, expected)) { replace(expected); return }
      const byId = new Map(expected.map(row => [row.id, row]))
      expected = ids.map(id => byId.get(id)!)
    }
    // Run after render; suppress our own setValue so refresh/hide/source changes never save an order.
    if (JSON.stringify(data.value) !== JSON.stringify(expected)) replace(expected)
    data.subscribe(changed)
    return () => data.unsubscribe(changed)
  }, [data, supported, rows, enabled, commit])
  return supported ? data : null
}
// Same brand marks as the widget (shared constants from ./api); codex/openai accounts use the OpenAI mark.
const ICON_SIZE = 17
type DC = { light: string; dark: string }
const C = (light: string, dark: string): DC => ({ light, dark })
const FG = tide.ink, SUB = tide.secondary, ACCENT = tide.accent
const GREEN = tide.high, ORANGE = tide.low, RED = C("#C3383E", "#FF7979")
const PURPLE = tide.mid, TEAL = tide.accent
const SEG_OFF = tide.track, TILE_BG = tide.soft, PILL_BG = tide.tint
const MUTED_PILL_BG = tide.soft, GREEN_PILL_BG = tide.tint
const ORANGE_PILL_BG = C("#FFF0D9", "#49381E")
const RED_PILL_BG = C("rgba(217, 48, 37, 0.12)", "rgba(255, 69, 58, 0.18)")
const SOFT_BG = {
  blue: tide.tint, green: tide.tint, orange: ORANGE_PILL_BG, purple: C("#E8EFFF", "#203858"), teal: tide.tint, red: RED_PILL_BG,
} as const
const quotaColor = quotaTone
const banner = tideBanner(0)
const rowPaper = () => <Rectangle fill={tide.card} />
const separatedCard = () => <VStack padding={{ vertical: 5 }}><RoundedRectangle cornerRadius={19} fill={tide.card} /></VStack>

function isAccountExhausted(acc?: Account): boolean {
  if (!acc) return false
  if (acc.provider === "workbuddy") return acc.credits?.reliable === true && acc.credits?.remaining === 0
  return [acc.fiveHour?.remainingPercent, acc.sevenDay?.remainingPercent].some(v => typeof v === "number" && Number.isFinite(v) && v === 0)
}
function cacheRateText(m: Metric): string {
  const inputSide = m.inputTokens + m.cacheReadTokens + m.cacheCreationTokens
  return inputSide > 0 ? (m.cacheReadTokens / inputSide * 100).toFixed(1) + "%" : "--"
}
function Pill({ text, color = SUB, bg = MUTED_PILL_BG }: { text: string; color?: DC; bg?: DC }) {
  return <HStack fixedSize={{ horizontal: true, vertical: true }} background={<RoundedRectangle cornerRadius={5} fill={bg} />}>
    <Text font={10} fontWeight="semibold" monospacedDigit foregroundStyle={color} lineLimit={1} padding={{ horizontal: 6, vertical: 2 }}>{text}</Text>
  </HStack>
}
function StatusNotice({ text, icon = "exclamationmark.triangle.fill", color = ORANGE }: { text: string; icon?: string; color?: DC | string }) {
  return <HStack spacing={7} padding={{ vertical: 2 }}>
    <Image systemName={icon} font={12} foregroundStyle={color} />
    <Text font={12} foregroundStyle={color} fixedSize={{ horizontal: false, vertical: true }}>{text}</Text>
  </HStack>
}
function SettingIconRow({ icon, title, subtitle, fgColor, bgColor, titleColor, showChevron = false, disabled = false }: {
  icon: string; title: string; subtitle?: string; fgColor: DC; bgColor: DC; titleColor?: DC; showChevron?: boolean; disabled?: boolean
}) {
  if (icon === "checkmark.circle.fill") return <HStack spacing={7} opacity={disabled ? 0.45 : 1}
    frame={{ maxWidth: "infinity", height: 43 }} background={<RoundedRectangle cornerRadius={12} fill="#007D70" />}>
    <Image systemName="checkmark.circle" font={16} foregroundStyle="#FFFFFF" />
    <Text font={14} fontWeight="semibold" foregroundStyle="#FFFFFF">{title}</Text>
  </HStack>
  return <HStack alignment="center" spacing={12} padding={{ vertical: 3 }} opacity={disabled ? 0.45 : 1}>
    <ZStack alignment="center" frame={{ width: 32, height: 32 }} background={<RoundedRectangle cornerRadius={8.5} fill={bgColor} />} fixedSize>
      <Image systemName={icon} font={14} fontWeight="semibold" foregroundStyle={fgColor} />
    </ZStack>
    <VStack alignment="leading" spacing={2}>
      <Text font={15} fontWeight="medium" foregroundStyle={titleColor ?? FG} lineLimit={1}>{title}</Text>
      {subtitle ? <Text font={12} foregroundStyle={SUB} lineLimit={1}>{subtitle}</Text> : null}
    </VStack>
    <Spacer minLength={6} />
    {showChevron ? <Image systemName="chevron.right" font={11} fontWeight="semibold" foregroundStyle={SUB} /> : null}
  </HStack>
}
function safeRemoteTestError(target: "parrot" | "sub2api", raw: string): string {
  const text = raw.trim()
  if (!text) return ""
  if (target === "parrot") {
    if (text === "管理密钥无效" || text === "登录过于频繁" || text === "Parrot今日/本月统计未提供") return text
    if (/^HTTP \d{3}(?: [A-Z0-9_]{1,40})?$/.test(text)) return `Parrot测试失败（${text}）`
    if (/^Parrot(?:统计|额度| DeepSeek)/.test(text) && text.length <= 120 && !/[\x00-\x1f]/.test(text)) return text
    return "Parrot连接或读取失败，请检查地址与管理密钥"
  }
  if (/^Sub2API/.test(text) && text.length <= 140 && !/[\x00-\x1f]/.test(text)) return text
  return "Sub2API连接或读取失败，请检查地址与管理员密钥"
}
function SettingControlLabel({ icon, title, subtitle, fgColor, bgColor }: {
  icon: string; title: string; subtitle?: string; fgColor: DC; bgColor: DC
}) {
  return <HStack alignment="center" spacing={11} padding={{ vertical: 2 }}>
    <ZStack alignment="center" frame={{ width: 28, height: 28 }} background={<RoundedRectangle cornerRadius={7.5} fill={bgColor} />} fixedSize>
      <Image systemName={icon} font={12.5} fontWeight="semibold" foregroundStyle={fgColor} />
    </ZStack>
    <VStack alignment="leading" spacing={1.5}>
      <Text font={15} fontWeight="medium" foregroundStyle={FG} lineLimit={1}>{title}</Text>
      {subtitle ? <Text font={11.5} foregroundStyle={SUB} lineLimit={1}>{subtitle}</Text> : null}
    </VStack>
  </HStack>
}
function SettingInputRow({ icon, label, fgColor, children }: {
  icon: string; label: string; fgColor: DC; children: any
}) {
  return <VStack alignment="leading" spacing={7} listRowSeparator="hidden">
    <Text font={12} fontWeight="medium" foregroundStyle={FG}>{label}</Text>
    <HStack spacing={9} padding={{ horizontal: 12, vertical: 9 }} background={<RoundedRectangle cornerRadius={11} fill={TILE_BG} />}>
      <Image systemName={icon} font={15} foregroundStyle={fgColor} />
      {children}
    </HStack>
  </VStack>
}
function MiniQuotaBar({ remaining, count = 10, height = 4, muted = false }: { remaining: number | null; count?: number; height?: number; muted?: boolean }) {
  const lit = remaining == null ? 0 : Math.round((Math.max(0, Math.min(100, remaining)) / 100) * count)
  const head = quotaColor(remaining)
  return <HStack spacing={height * 0.45}>
    {Array.from({ length: count }, (_, i) => {
      const color = i < lit ? (muted ? SUB : head) : SEG_OFF
      return <RoundedRectangle key={String(i)} cornerRadius={height * 0.3} fill={color} frame={{ maxWidth: "infinity", height }} />
    })}
  </HStack>
}
function DetailKV({ label, value, valueColor = FG, mono = false }: { label: string; value: string; valueColor?: DC; mono?: boolean }) {
  return <HStack spacing={8}>
    <Text font={13} foregroundStyle={SUB} lineLimit={1}>{label}</Text>
    <Spacer />
    <Text font={13} fontWeight="medium" monospacedDigit={mono} foregroundStyle={valueColor} lineLimit={1} minScaleFactor={0.75}>{value}</Text>
  </HStack>
}
function ProviderMark({ provider, size = ICON_SIZE, muted = false }: { provider: string; size?: number; muted?: boolean }) {
  const code = providerIconCode(provider, muted)
  if (provider === "antigravity") return <Image image={antigravityBrandImage(muted)} renderingMode="original" resizable frame={{ width: size, height: size }} />
  if (provider === "workbuddy") return <Image image={workBuddyBrandImage(muted)} renderingMode="original" resizable frame={{ width: size, height: size }} />
  if (code) return <SVG code={code} resizable frame={{ width: size, height: size }} />
  return <Image systemName="sparkle" font={size * 0.85} foregroundStyle={SUB} frame={{ width: size, height: size }} />
}
function forecastDetails(f: QuotaForecast) {
  const metrics: [string, string, string][] = []
  if (f.prompt != null) metrics.push(["arrow.up.right", "输入", forecastTokens(f.prompt)])
  if (f.output != null) metrics.push(["arrow.down.left", "输出", forecastTokens(f.output)])
  if (f.prompt == null && f.total != null) metrics.push(["sum", "已用 Token", forecastTokens(f.total)])
  if (f.cache != null) {
    metrics.push(["externaldrive", "缓存", forecastTokens(f.cache)])
    if (f.prompt && f.cache <= f.prompt) metrics.push(["percent", "缓存率", `${(100 * f.cache / f.prompt).toFixed(1)}%`])
  }
  if (f.tps != null) metrics.push(["bolt", "速度", `${f.tps.toFixed(1)} t/s`])
  if (f.spent != null) metrics.push(["dollarsign.circle", "等值费用", forecastMoney(f.spent)])
  return metrics
}

// Draw only numeric geometry; email, aliases and provider data stay in native Text nodes.
function quotaDial(value: number | null, muted: boolean) {
  const color = muted ? SUB : quotaColor(value)
  const draw = (track: string, ink: string) => {
    const pct = Math.max(0, Math.min(100, value ?? 0))
    const length = 2 * Math.PI * 49
    const rim = `<circle cx="61" cy="61" r="58" stroke="${ink}" stroke-opacity="0.45" stroke-dasharray="1 ${2*Math.PI*58/60-1}"/>`
    const fill = pct ? `<circle cx="61" cy="61" r="49" stroke="${ink}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${length * pct / 100} ${length}" transform="rotate(-90 61 61)"/>` : ""
    return `<svg xmlns="http://www.w3.org/2000/svg" width="366" height="366" viewBox="0 0 122 122"><g fill="none">${rim}<circle cx="61" cy="61" r="49" stroke="${track}" stroke-width="9"/>${fill}</g></svg>`
  }
  return { light: draw(SEG_OFF.light, color.light), dark: draw(SEG_OFF.dark, color.dark) }
}
function MiniQuotaBlock({ label, remaining, resetsAt, fmt, muted = false }: { label: string; remaining: number | null; resetsAt: string | null; fmt: (iso: string | null) => string; muted?: boolean }) {
  const countdown = fmt(resetsAt)
  const showReset = countdown !== "--"
  return <VStack alignment="leading" spacing={4} frame={{ maxWidth: "infinity", alignment: "leading" as any }}>
    <HStack spacing={3}>
      <Text font={11} fontWeight="semibold" monospaced foregroundStyle={SUB} lineLimit={1}>{label}</Text>
      {showReset ? <Text font={10} monospacedDigit foregroundStyle={SUB} minScaleFactor={0.72} lineLimit={1}>{`· ${countdown}`}</Text> : null}
      <Spacer minLength={1} />
      <Text font={17} fontWeight="bold" monospacedDigit minScaleFactor={0.75} foregroundStyle={muted ? SUB : quotaColor(remaining)} lineLimit={1}>{fmtPct(remaining)}</Text>
    </HStack>
    <MiniQuotaBar remaining={remaining} count={14} height={6} muted={muted} />
  </VStack>
}
function fmtDashboardCredits(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "未提供"
  if (value > 0 && value < 0.01) return "<0.01"
  return value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
function AccountDashboardMeta({ acc }: { acc?: Account }) {
  const exhausted = isAccountExhausted(acc)
  if (acc?.provider === "workbuddy") {
    const c = acc.credits
    const checkin = fmtWorkBuddyCheckin(c?.checkin)
    const checkedIn = checkin === "已签到"
    const pct = c?.reliable && typeof c.remaining === "number" && typeof c.capacity === "number" && c.capacity > 0
      ? (c.remaining / c.capacity) * 100 : null
    return c ? <VStack alignment="leading" spacing={5}>
      <HStack spacing={6}>
        <Text font={13} fontWeight="semibold" monospacedDigit foregroundStyle={exhausted ? SUB : FG} lineLimit={1}>
          {`剩余积分 ${c.reliable ? fmtDashboardCredits(c.remaining) : "未提供"}`}
        </Text>
        <Spacer />
        <Pill text={checkin} color={checkedIn ? GREEN : SUB} bg={checkedIn ? GREEN_PILL_BG : MUTED_PILL_BG} />
      </HStack>
      {pct != null ? <MiniQuotaBar remaining={pct} muted={exhausted} /> : null}
      {c.error || acc.readError ? <Text font={11} foregroundStyle={ORANGE} lineLimit={1}>{c.error || acc.readError}</Text> : null}
    </VStack> : <Text font={11} foregroundStyle={SUB}>点此查看详情或设置小组件名</Text>
  }
  if (acc?.provider === "deepseek") {
    const b = acc.balance
    const moneyText = b?.money?.length ? b.money.map(m => fmtDeepSeekMoney(m.currency, m.total)).join(" · ") : ""
    const subText = b?.money?.length ? b.money.map(m => b.auth === "网页Token"
      ? `近7日 ${fmtDeepSeekMoney(m.currency, m.weekCost)}`
      : `充值 ${fmtDeepSeekMoney(m.currency, m.toppedUp)} · 赠送 ${fmtDeepSeekMoney(m.currency, m.granted)}`).join(" · ") : ""
    return moneyText ? <VStack alignment="leading" spacing={3}>
      <HStack spacing={6}>
        <Text font={13} fontWeight="semibold" monospacedDigit foregroundStyle={FG} lineLimit={1}>{`余额 ${moneyText}`}</Text>
        <Spacer />
        {b?.auth ? <Pill text={b.auth} /> : null}
      </HStack>
      {subText ? <Text font={11} foregroundStyle={SUB} lineLimit={1}>{subText}</Text> : null}
      {b?.error || acc.readError ? <Text font={11} foregroundStyle={ORANGE} lineLimit={1}>{b?.error || acc.readError}</Text> : null}
    </VStack> : <Text font={11} foregroundStyle={b?.error || acc.readError ? ORANGE : SUB} lineLimit={1}>{b?.error || acc.readError || "点此查看详情或设置小组件名"}</Text>
  }
  if (acc && (acc.fiveHour?.remainingPercent != null || acc.sevenDay?.remainingPercent != null)) {
    const prediction = quotaForecast(acc)
    // The 11pt prediction has 1pt less visible inset than the quota header above the bar.
    return <VStack alignment="leading" spacing={prediction ? 5 : 4}>
      <HStack spacing={14}>
        {!isWeeklyOnly(acc) ? <MiniQuotaBlock label="5h" remaining={acc.fiveHour?.remainingPercent ?? null} resetsAt={acc.fiveHour?.resetsAt ?? null} fmt={fmtReset} muted={exhausted} /> : null}
        <MiniQuotaBlock label="7d" remaining={acc.sevenDay?.remainingPercent ?? null} resetsAt={acc.sevenDay?.resetsAt ?? null} fmt={fmtResetDays} muted={exhausted} />
      </HStack>
      {prediction ? <HStack spacing={5}>
        <Image systemName="chart.line.uptrend.xyaxis" font={12} foregroundStyle={SUB} />
        <Text font={11} foregroundStyle={SUB} lineLimit={1}>7d 额度预测</Text>
        <Spacer minLength={1} />
        <Text font={11} foregroundStyle={SUB} monospacedDigit lineLimit={1} minScaleFactor={0.65}>{forecastAmount(prediction)}</Text>
      </HStack> : null}
      {acc.readError ? <Text font={11} foregroundStyle={ORANGE} lineLimit={1}>{acc.readError}</Text> : null}
    </VStack>
  }
  if (acc?.provider === "antigravity" && acc.antigravity) {
    const ag = acc.antigravity, plan = accountPlan(acc)
    const summary = [
      plan ? `套餐 ${plan}` : "",
      ag.creditAmount != null ? `Credits ${ag.creditAmount}` : "",
      ag.groups.length ? `${ag.groups.length} 组模型配额` : "所选分组未提供窗口",
    ].filter(Boolean).join(" · ")
    return <VStack alignment="leading" spacing={3}>
      <Text font={12} fontWeight="medium" foregroundStyle={SUB} lineLimit={1}>{summary || "已读取配额 · 点此查看详情"}</Text>
      {acc.readError ? <Text font={11} foregroundStyle={ORANGE} lineLimit={1}>{acc.readError}</Text> : null}
    </VStack>
  }
  if (acc?.readError) return <Text font={11} foregroundStyle={ORANGE} lineLimit={1}>{acc.readError}</Text>
  return <Text font={11} foregroundStyle={SUB} lineLimit={1}>暂未读取缓存 · 点此查看详情或设置名称</Text>
}
function AccountHeaderLine({ index, provider, name, fixed = false, alias = "", acc }: { index: number; provider: string; name: string; fixed?: boolean; alias?: string; acc?: Account }) {
  const label = alias || accountPlan(acc)
  const hasReset = typeof acc?.resetCredits === "number" && Number.isFinite(acc.resetCredits) && acc.resetCredits > 0
  const unavailable = !!acc && acc.enabled && !acc.available
  const muted = isAccountExhausted(acc)
  return <HStack spacing={10}>
    <ZStack frame={{ width: 37, height: 37 }} background={<RoundedRectangle cornerRadius={12} fill={TILE_BG} />}>
      <ProviderMark provider={provider} size={23} muted={muted} />
    </ZStack>
    <VStack alignment="leading" spacing={3}>
      <HStack spacing={6}>
        <Text font={15} fontWeight="semibold" foregroundStyle={muted ? SUB : FG} lineLimit={1} minScaleFactor={0.72}>{providerWord(provider)}</Text>
        {label ? <Text font={11} fontWeight="medium" foregroundStyle={ACCENT} lineLimit={1} minScaleFactor={0.75}
          padding={{ horizontal: 6, vertical: 2 }} background={<RoundedRectangle cornerRadius={6} fill={PILL_BG} />}>{label}</Text> : null}
      </HStack>
      <HStack spacing={4}>
        <Text font={11} monospacedDigit foregroundStyle={SUB}>{`${index + 1}.`}</Text>
        <Text font={12} foregroundStyle={muted ? SUB : FG} fixedSize={fixed ? { horizontal: false, vertical: true } : undefined} lineLimit={fixed ? undefined : 2} minScaleFactor={0.78}>{name}</Text>
      </HStack>
    </VStack>
    <Spacer minLength={1} />
    {hasReset ? <HStack spacing={3} padding={{ horizontal: 6, vertical: 3 }} background={<RoundedRectangle cornerRadius={7} fill={tide.tint} />}>
      <Image systemName="ticket" font={12} foregroundStyle={ACCENT} />
      <Text font={11} fontWeight="semibold" foregroundStyle={ACCENT} accessibilityLabel={`重置卡 ${acc!.resetCredits} 张`}>{String(acc!.resetCredits)}</Text>
    </HStack> : null}
    {unavailable ? <Pill text="不可用" color={RED} bg={RED_PILL_BG} /> : null}
  </HStack>
}
function DashboardHeroCard({ source, statisticsSource, accountCount, hiddenCount }: { source: DataSource; statisticsSource: StatisticsSource; accountCount: number; hiddenCount: number }) {
  const overview = (typeof cachedDashboardOverview === "function" ? cachedDashboardOverview(source, statisticsSource, accountCount > 0 || hiddenCount > 0) : null)
    ?? { today: null, month: null, statsFetchedAt: null, quotaFetchedAt: null }
  const sourceLabel = source === "official" ? "官方直连" : source === "sub2api" ? "Sub2API" : "Parrot"
  const statsLabel = statisticsSource === "sub2api" ? "Sub2API" : "Parrot"
  const { today, month, statsFetchedAt } = overview
  const total = (period: string, m: Metric) => <VStack alignment="leading" spacing={4} frame={{ maxWidth: "infinity", alignment: "leading" as any }}>
    <Text font={12} foregroundStyle="#D0EEEB">{`${period}花费`}</Text>
    <Text font={28} fontWeight="semibold" monospacedDigit lineLimit={1} minScaleFactor={0.56} foregroundStyle="#FFFFFF">{forecastMoney(m.costUsd)}</Text>
    <Text font={11} foregroundStyle="#BFE4E2">{`${fmtTokens(m.requests)} 次请求`}</Text>
  </VStack>
  const values = (m: Metric) => [fmtTokens(m.inputTokens), fmtTokens(m.outputTokens), fmtTokens(m.cacheReadTokens + m.cacheCreationTokens), cacheRateText(m), fmtTokens(m.totalTokens)]
  const row = (name: string, items: string[]) => <HStack spacing={3}>
    <Text font={11} foregroundStyle={SUB} frame={{ width: 28 }}>{name}</Text>
    {items.map((value,i) => <Text key={String(i)} font={name ? 12 : 11} fontWeight={name ? "semibold" : "regular"} foregroundStyle={name ? FG : SUB}
      monospacedDigit lineLimit={1} minScaleFactor={0.65} frame={{ maxWidth: "infinity", alignment: "trailing" as any }}>{value}</Text>)}
  </HStack>
  return <VStack spacing={0} listRowInsets={0}>
    <VStack alignment="leading" spacing={15} padding={16} frame={{ maxWidth: "infinity" }} background={<SVG code={banner} resizable />}>
      <HStack spacing={6}>
        <Image systemName="square.3.layers.3d" font={14} foregroundStyle="#DCFFFA" />
        <Text font={13} fontWeight="semibold" foregroundStyle="#FFFFFF">{statsLabel}</Text>
        <Spacer />
        <Image systemName="clock" font={11} foregroundStyle="#C2E9E9" />
        <Text font={11} monospacedDigit foregroundStyle="#C2E9E9">{statsFetchedAt ? `${fmtTime(statsFetchedAt)} 更新` : "本机缓存"}</Text>
      </HStack>
      {today && month ? <HStack spacing={14}>
        {total("今日",today)}<Rectangle fill="rgba(200, 255, 255, 0.22)" frame={{ width: 1, height: 61 }} />{total("本月",month)}
      </HStack> : <Text font={13} foregroundStyle="#D0EEEB">{`今日/本月统计暂未缓存（${statsLabel}），点击右上角刷新获取`}</Text>}
    </VStack>
    {today && month ? <VStack spacing={7} padding={{ horizontal: 14, vertical: 12 }}>
      {row("", ["输入", "输出", "缓存", "缓存率", "Token"])}{row("今日",values(today))}{row("本月",values(month))}
    </VStack> : null}
    <HStack spacing={7} padding={{ horizontal: 14, bottom: 10, top: today && month ? 0 : 10 }}>
      <Text font={11} foregroundStyle={SUB}>{sourceLabel}</Text>
      <Text font={11} foregroundStyle={SUB}>{`${accountCount} 账号`}</Text>
      {hiddenCount > 0 ? <Pill text={`${hiddenCount} 隐藏`} /> : null}
      <Spacer />
      {overview.quotaFetchedAt ? <Text font={11} foregroundStyle={SUB}>{`额度 ${fmtTime(overview.quotaFetchedAt)}`}</Text> : null}
    </HStack>
  </VStack>
}
function providerIconCode(provider: string, muted = false) {
  if (muted && (provider === "claude" || provider === "codex" || provider === "openai")) {
    const path = provider === "claude" ? CLAUDE_PATH : OPENAI_PATH
    return { light: iconSvg(path, SUB.light), dark: iconSvg(path, SUB.dark) }
  }
  return provider === "claude" ? CLAUDE_SVG : provider === "deepseek" ? DEEPSEEK_SVG : provider === "codex" || provider === "openai" ? OPENAI_SVG : null
}
function providerWord(provider: string) { return provider === "antigravity" ? "Antigravity" : provider === "workbuddy" ? "WorkBuddy" : provider === "deepseek" ? "DeepSeek" : provider === "claude" ? "Claude" : provider === "codex" || provider === "openai" ? "Codex" : provider }
// "1. [icon] name"; unknown icon falls back to the original text label.
function AccountLine({ index, provider, name, fixed = false, muted = false }: { index: number; provider: string; name: string; fixed?: boolean; muted?: boolean }) {
  const code = providerIconCode(provider, muted)
  const nameText = <Text font={14} fontWeight="semibold" foregroundStyle={muted ? SUB : undefined} fixedSize={fixed ? { horizontal: false, vertical: true } : undefined}>{name}</Text>
  if (!code && provider !== "workbuddy" && provider !== "antigravity") return <Text font={14} fontWeight="semibold" foregroundStyle={muted ? SUB : undefined} fixedSize={fixed ? { horizontal: false, vertical: true } : undefined}>{`${index + 1}. ${providerWord(provider)} ${name}`}</Text>
  return <HStack spacing={6}>
    <Text font={12} fontWeight="medium" monospacedDigit>{`${index + 1}.`}</Text>
    {provider === "antigravity" ? <Image image={antigravityBrandImage(muted)} renderingMode="original" resizable frame={{ width: ICON_SIZE, height: ICON_SIZE }} /> : provider === "workbuddy"
      ? <Image image={workBuddyBrandImage(muted)} renderingMode="original" resizable frame={{ width: ICON_SIZE, height: ICON_SIZE }} />
      : <SVG code={code!} resizable frame={{ width: ICON_SIZE, height: ICON_SIZE }} />}
    {nameText}
  </HStack>
}
// Separate ScrollView: ReorderableForEach stays outside List/Form.
function AccountOrderPage({ source, onSaved, expectedScope }: { source: DataSource; onSaved: (next: Account[]) => void; expectedScope?: number }) {
  const data = useObservable<Account[]>(() => managementAccounts())
  const active = useObservable<Account | null>(null)
  const scope = useObservable(() => expectedScope ?? accountScope(source))
  const onMove = (indices: number[], newOffset: number) => {
    // A page opened for one source must never write after the app switched source.
    if (getSource() !== source || accountScope(source) !== scope.value) return
    const current = data.value
    if (!indices.length || new Set(indices).size !== indices.length || indices.some(i => !Number.isInteger(i) || i < 0 || i >= current.length) || !Number.isInteger(newOffset)) return
    // Standard implementation from views/reorderable_foreach documentation.
    const movingItems = indices.map(index => current[index])
    const newValue = current.filter((_, index) => !indices.includes(index))
    newValue.splice(Math.max(0, Math.min(newOffset, newValue.length)), 0, ...movingItems)
    if (newValue.every((a, i) => a.id === current[i].id)) return
    if (!saveVisibleAccountOrder(newValue.map(a => a.id), source, scope.value)) return
    data.setValue(newValue)
    onSaved(newValue)
    void Widget.reloadAll()
  }
  return <ScrollView navigationTitle={"账号排序"} navigationBarTitleDisplayMode={"inline"}>
    <VStack alignment="leading" spacing={12} padding>
      <HStack spacing={8} padding={{ horizontal: 12, vertical: 10 }} frame={{ maxWidth: "infinity", alignment: "leading" as any }} background={<RoundedRectangle cornerRadius={10} fill={TILE_BG} />}>
        <Image systemName="arrow.up.arrow.down" font={13} foregroundStyle={SUB} />
        <Text font={12} foregroundStyle={SUB}>长按账号卡片拖到新位置，松手即保存。小号默认显示前 2 个、中大号前 4 个；数字参数按此序号。</Text>
      </HStack>
      {data.value.length ? <LazyVGrid columns={[{ size: { type: "flexible" } }]} spacing={8}>
        <ReorderableForEach
          active={active}
          data={data.value}
          builder={(a: Account, i: number) => <HStack
            key={a.id}
            spacing={8}
            modifiers={modifiers()
              .frame({ maxWidth: "infinity", alignment: "leading" as any })
              .padding({ horizontal: 14, vertical: 12 })
              .background(<RoundedRectangle cornerRadius={12}
                fill={active.value?.id === a.id ? "tertiarySystemFill" : "secondarySystemGroupedBackground"} />)
              .contentShape({ kind: "dragPreview", shape: { type: "rect", cornerRadius: 12 } })}
          >
            <AccountLine index={i} provider={a.provider} name={a.name} />
            <Spacer />
            <Image systemName="line.3.horizontal" font={13} foregroundStyle={SUB} />
          </HStack>}
          onMove={onMove}
        />
      </LazyVGrid> : <HStack spacing={8} padding={{ vertical: 8 }}>
        <Image systemName="tray" font={14} foregroundStyle={SUB} />
        <Text font={13} foregroundStyle={SUB}>连接成功后显示账号列表</Text>
      </HStack>}
    </VStack>
  </ScrollView>
}

function supportsResetCards(account: Account) {
  return !account.resetUnsupported && ["codex", "openai", "claude"].includes(account.provider)
}

function WidgetNamePage({ account, source, onSaved, expectedScope }: { account: Account; source: DataSource; onSaved: () => void; expectedScope?: number }) {
  const close = Navigation.useDismiss()
  const [name, setName] = useState(getWidgetName(account.id, source))
  const [scope] = useState(expectedScope ?? accountScope(source))
  const [identity] = useState(typeof accountIdentityRevision === "function" ? accountIdentityRevision(account.id) : 0)
  const [quotaMode, setQuotaMode] = useState<AntigravityMode>(account.provider === "antigravity" ? getAntigravityMode(account.id, source) : "summary")
  const [refreshing, setRefreshing] = useState(false)
  const [refreshError, setRefreshError] = useState("")
  const [refreshed, setRefreshed] = useState<Account | null>(null)
  const [refreshLife] = useState({ alive: true, running: false, visible: false, visit: 0 })
  const renderedVisit = refreshLife.visit
  const [loadingCards, setLoadingCards] = useState(false)
  const [cardNotice, setCardNotice] = useState<ResetNotice | null>(null)
  useEffect(() => () => { refreshLife.alive = false }, [])
  const detailAccount = getSource() === source && accountScope(source) === scope
    ? managementAccounts().find(a => a.id === account.id) ?? refreshed ?? account : refreshed ?? account
  async function refresh() {
    const active = () => refreshLife.alive && renderedVisit === refreshLife.visit
    if (!active() || refreshLife.running) return
    refreshLife.running = true; setRefreshing(true); setRefreshError(""); setCardNotice(null)
    try {
      const result = await refreshAccount(account.id, source, scope, active)
      if (!active()) return
      setRefreshError(result.error ?? "")
      if (result.account) {
        const current = () => active() && accountIdentityRevision(account.id) === identity && accountScope(source) === scope && getSource() === source
        await refreshAppForecasts([result.account], source, current, true).catch(() => {})
        if (!current()) return
        setRefreshed(result.account); onSaved()
        try { await Widget.reloadAll() } catch { if (active()) setRefreshError("账号已更新，小组件同步失败，请稍后重试") }
      }
    } catch { if (active()) setRefreshError("当前账号刷新失败，请重试") }
    finally { if (active()) { refreshLife.running = false; setRefreshing(false) } }
  }
  // NavigationLink can construct its destination on the home screen. Only a visible
  // detail form starts a read; multiple appearance notifications share one visit.
  function detailAppeared() {
    if (!refreshLife.alive || refreshLife.visible) return
    refreshLife.visible = true
    if (supportsResetCards(detailAccount)) return handleCards(undefined, refreshLife.visit)
  }
  function detailDisappeared() {
    if (!refreshLife.visible) return
    refreshLife.visible = false
    refreshLife.visit++
    refreshLife.running = false
    if (refreshLife.alive) { setRefreshing(false); setLoadingCards(false) }
  }
  async function handleCards(card?: ResetExpiry, visit = renderedVisit) {
    const active = () => refreshLife.alive && refreshLife.visible && refreshLife.visit === visit
    if (!active() || refreshLife.running) return
    refreshLife.running = true; setLoadingCards(true); setCardNotice(null)
    try {
      const notice = await inspectResetCards(detailAccount, source, scope, identity, active, card ? {
        card, confirm: message => Dialog.confirm({ title: "使用重置卡？", message, confirmLabel: "确认消耗 1 次", cancelLabel: "取消" })
      } : undefined)
      if (!active() || getSource() !== source || accountScope(source) !== scope) return
      if (notice.message) setCardNotice(notice)
      if (notice.changed) {
        onSaved()
        if (card && notice.success) {
          setRefreshError("")
          try { requestLocalWidgetProjection(source); await Widget.reloadAll() }
          catch { if (active()) setRefreshError("重置已完成，小组件同步失败，请稍后刷新") }
        }
      }
    } finally { if (active()) { refreshLife.running = false; setLoadingCards(false) } }
  }
  async function save() {
    if (loadingCards || getSource() !== source || accountScope(source) !== scope) return
    if (source === "official") {
      if ((typeof accountIdentityRevision === "function" && accountIdentityRevision(account.id) !== identity)
        || (!cachedAccounts().some(a => a.id === account.id) && !officialAccounts().some(a => a.id === account.id))) return
    } else if (!cachedAccounts().some(a => a.id === account.id)) return
    saveWidgetName(account.id, name, source)
    setName(name.trim())
    requestLocalWidgetProjection(source)
    onSaved()
    await Widget.reloadAll()
    close()
  }
  const sourceLabel = source === "official" ? "官方直连" : source === "sub2api" ? "Sub2API" : "Parrot"
  const plan = accountPlan(detailAccount)
  return <Form scrollContentBackground="hidden" background={tide.paper} tint={ACCENT} navigationTitle="账号详情" navigationBarTitleDisplayMode="inline"
    onAppear={detailAppeared} onDisappear={detailDisappeared}
    toolbar={{ primaryAction: <Button title={refreshing ? "刷新中…" : "刷新"} systemImage="arrow.clockwise" disabled={refreshing || loadingCards} action={refresh} /> }}>
    <Section listRowBackground={rowPaper()}>
      <HStack spacing={11} padding={{ vertical: 5 }}>
        <ZStack frame={{ width: 44, height: 44 }} background={<RoundedRectangle cornerRadius={14} fill={TILE_BG} />}>
          <ProviderMark provider={detailAccount.provider} size={28} />
        </ZStack>
        <VStack alignment="leading" spacing={4}>
          <HStack spacing={6}>
            <Text font={17} fontWeight="semibold" foregroundStyle={FG} lineLimit={1} minScaleFactor={0.75}>{providerWord(detailAccount.provider)}</Text>
            {plan ? <Text font={11} lineLimit={1} minScaleFactor={0.7} foregroundStyle={SUB} padding={{ horizontal: 6, vertical: 3 }} background={<RoundedRectangle cornerRadius={6} fill={TILE_BG} />}>{plan}</Text> : null}
          </HStack>
          <Text font={12} foregroundStyle={SUB} fixedSize={{ horizontal: false, vertical: true }}>{detailAccount.name}</Text>
        </VStack>
        <Spacer minLength={1} />
        <VStack spacing={4}>
          <Text font={11} foregroundStyle={SUB} lineLimit={1}>{sourceLabel}</Text>
          {detailAccount.enabled && !detailAccount.available ? <Pill text="不可用" color={RED} bg={RED_PILL_BG} /> : null}
        </VStack>
      </HStack>
      <HStack spacing={10}>
        <Text font={13} foregroundStyle={FG}>小组件用户名</Text>
        <TextField title="自定义小组件用户名" labelsHidden value={name} onChanged={setName} prompt={plan || "留空使用原名"} />
        <Button title="保存" buttonStyle="plain" tint={ACCENT} disabled={loadingCards} action={save} />
      </HStack>
    </Section>
    {account.provider === "antigravity" ? <Section listRowBackground={rowPaper()} header={<Text>小组件额度显示</Text>}>
      {source === "official" ? <Picker title="显示额度" value={quotaMode} onChanged={async (value: string) => {
        if (getSource() !== source || !officialAccounts().some(a => a.id === account.id)) return
        const mode = ANTIGRAVITY_MODES.find(m => m.value === value)?.value
        if (!mode) return
        saveAntigravityMode(account.id, mode, source); setQuotaMode(mode)
        requestAntigravityWidgetProjection()
        onSaved()
        await Widget.reloadAll()
      }}>
        {ANTIGRAVITY_MODES.map(mode => <Text key={mode.value} tag={mode.value}>{mode.label}</Text>)}
      </Picker> : null}
      {source !== "official" ? <Text>{antigravityModeHint(detailAccount, source)}</Text> : null}
    </Section> : null}
    <AccountCacheSections account={detailAccount} source={source} refreshError={refreshError}
      cards={{ run: handleCards, disabled: refreshing || loadingCards, notice: cardNotice }} />
  </Form>
}

// Shared detail content consumes only the passed cached account and source-local cache timestamps.
function AccountCacheSections({ account, source = getSource(), refreshError = "", cards }: {
  account: Account; source?: DataSource; refreshError?: string
  cards?: { run: (card?: ResetExpiry) => Promise<void>; disabled: boolean; notice: ResetNotice | null }
}) {
  account = projectAntigravityAccount(account, source)
  const exhausted = isAccountExhausted(account)
  const beijingTime = (at: number) => {
    const d = new Date(at + 8 * 3600000), p = (n: number, w = 2) => String(n).padStart(w, "0")
    return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`
  }
  const iso = (at: number | null | undefined) => {
    if (typeof at !== "number" || !Number.isFinite(at) || at <= 0 || at > 8640000000000000) return "未提供"
    return beijingTime(at)
  }
  const cnTime = (v: string | null | undefined) => {
    if (!v) return "未提供"
    const at = Date.parse(v)
    if (!Number.isFinite(at)) return v
    return beijingTime(at)
  }
  const warningRow = (msg: string) => <StatusNotice text={msg} />
  if (account.provider === "workbuddy") {
    const c = account.credits
    const checkinText = fmtWorkBuddyCheckin(c?.checkin)
    const checkedIn = checkinText === "已签到"
    const totalPct = c?.reliable && typeof c.remaining === "number" && typeof c.capacity === "number" && c.capacity > 0
      ? (c.remaining / c.capacity) * 100 : null
    const err = refreshError || c?.error || account.readError
    return <>
      <Section listRowBackground={rowPaper()} header={<Text>WorkBuddy个人积分</Text>}>
        <VStack alignment="leading" spacing={7} padding={{ vertical: 2 }}>
          <HStack spacing={8}>
            <Text font={13} foregroundStyle={SUB}>{c?.reliable ? "剩余积分" : "积分状态"}</Text>
            <Spacer />
            <Text font={c?.reliable ? 20 : 14} fontWeight={c?.reliable ? "bold" : "medium"} monospacedDigit foregroundStyle={c?.reliable ? (exhausted ? SUB : FG) : SUB}>
              {c?.reliable ? fmtWorkBuddyNumber(c.remaining) : "积分未可靠提供"}
            </Text>
          </HStack>
          {totalPct != null ? <MiniQuotaBar remaining={totalPct} count={20} height={5} muted={exhausted} /> : null}
        </VStack>
        <DetailKV label="积分消耗" value={fmtWorkBuddyUsed(c?.used, c?.capacity)} mono />
        <HStack spacing={8}>
          <Text font={13} foregroundStyle={SUB}>签到状态</Text>
          <Spacer />
          <Pill text={checkinText} color={checkedIn ? GREEN : SUB} bg={checkedIn ? GREEN_PILL_BG : MUTED_PILL_BG} />
        </HStack>
        {err ? warningRow(err) : null}
      </Section>
      {(c?.packages ?? []).map((p, i) => {
        const pkgPct = typeof p.remaining === "number" && typeof p.capacity === "number" && p.capacity > 0
          ? (p.remaining / p.capacity) * 100 : null
        return <Section key={String(i)} header={<Text>{p.name}</Text>}>
          <VStack alignment="leading" spacing={6} padding={{ vertical: 2 }}>
            <HStack spacing={6}>
              <Text font={13} fontWeight="semibold" monospacedDigit>{`剩余 ${fmtWorkBuddyNumber(p.remaining)} · ${fmtWorkBuddyUsed(p.used, p.capacity)}`}</Text>
              <Spacer />
            </HStack>
            {pkgPct != null ? <MiniQuotaBar remaining={pkgPct} count={16} height={4} muted={p.remaining === 0} /> : null}
          </VStack>
          <DetailKV label="资源到期" value={cnTime(p.expiresAt)} mono />
          <DetailKV label="周期结束" value={`${cnTime(p.cycleEnd)}（不等同资源到期）`} mono />
        </Section>
      })}
    </>
  }
  if (account.provider === "deepseek") {
    const b = account.balance
    const err = refreshError || b?.error || account.readError
    const availText = b?.available == null ? "未提供" : b.available ? "可用" : "不可用"
    const availColor = b?.available === true ? GREEN : b?.available === false ? RED : SUB
    const availBg = b?.available === true ? GREEN_PILL_BG : b?.available === false ? RED_PILL_BG : MUTED_PILL_BG
    return <>
      <Section listRowBackground={rowPaper()} header={<Text>DeepSeek余额</Text>}>
        <DetailKV label="认证方式" value={b?.auth || "未提供"} />
        <HStack spacing={8}>
          <Text font={13} foregroundStyle={SUB}>可用状态</Text>
          <Spacer />
          <Pill text={availText} color={availColor} bg={availBg} />
        </HStack>
        <DetailKV label="余额采集时间" value={iso(b?.fetchedAt)} mono />
        {b?.stale ? <HStack spacing={8}><Text font={12} foregroundStyle={SUB}>缓存状态</Text><Spacer /><Pill text="此前余额缓存" color={ORANGE} bg={ORANGE_PILL_BG} /></HStack> : null}
        {err ? warningRow(err) : null}
        {!b?.money?.length ? <Text font={13} foregroundStyle={SUB}>余额未提供</Text> : null}
      </Section>
      {(b?.money ?? []).map((m, i) => <Section key={String(i)} header={<Text>{m.currency}</Text>}>
        <HStack spacing={8} padding={{ vertical: 2 }}>
          <Text font={13} foregroundStyle={SUB}>账户余额</Text>
          <Spacer />
          <Text font={20} fontWeight="bold" monospacedDigit foregroundStyle={FG}>{fmtDeepSeekMoney(m.currency, m.total)}</Text>
        </HStack>
        <DetailKV label="充值余额" value={fmtDeepSeekMoney(m.currency, m.toppedUp)} mono />
        <DetailKV label="赠送余额" value={fmtDeepSeekMoney(m.currency, m.granted)} mono />
        {b?.auth === "网页Token" || m.weekCost != null ? <>
          <DetailKV label="近7日消费" value={fmtDeepSeekMoney(m.currency, m.weekCost)} mono />
          <DetailKV label="7日消费采集时间" value={iso(b?.weekFetchedAt)} mono />
          {b?.weekStale ? <HStack spacing={8}><Text font={12} foregroundStyle={SUB}>7日状态</Text><Spacer /><Pill text="此前7日消费缓存" color={ORANGE} bg={ORANGE_PILL_BG} /></HStack> : null}
        </> : null}
      </Section>)}
    </>
  }
  const percent = (v: number | null | undefined) => typeof v === "number" && Number.isFinite(v) ? `${account.provider === "antigravity" ? Math.round(v) : Number(v.toPrecision(12))}%` : "未提供"
  const err = refreshError || account.readError
  const diagnostic = source === "official" && (account.provider === "openai" || account.provider === "codex") &&
    account.fiveHour?.remainingPercent == null && account.sevenDay?.remainingPercent == null ? account.codexDiagnostic : undefined
  const hasCards = typeof account.resetCredits === "number" && Number.isFinite(account.resetCredits) && account.resetCredits >= 0
  const cardCount = hasCards ? account.resetCredits! : 0
  // Sub2API Claude counts redeemable uses, but also lists held, currently blocked grants.
  const showHeld = source === "sub2api" && account.provider === "claude" && !account.resetUnsupported
  const details = cardCount > 0 || showHeld ? account.resetExpiries ?? [] : []
  const forecast = quotaForecast(account)
  const weeklyUsage = forecast && forecastDetails(forecast)
  const missing = cardCount - details.reduce((sum, item) => sum + item.count, 0)
  const quotaRows = ([["5 h", account.fiveHour, fmtReset], ["7 d", account.sevenDay, fmtResetDays]] as const).slice(isWeeklyOnly(account) ? 1 : 0).map(([label, w, fmtCountdown]) => {
    const remaining = typeof w?.remainingPercent === "number" && Number.isFinite(w.remainingPercent) ? w.remainingPercent : null
    const countdown = fmtCountdown(w?.resetsAt ?? null)
    const showCountdown = countdown !== "--"
    return <HStack key={label} spacing={14} padding={{ vertical: 7 }}>
      <ZStack frame={{ width: 108, height: 108 }}>
        <SVG code={quotaDial(remaining, exhausted)} resizable frame={{ width: 108, height: 108 }} />
        <VStack spacing={1} frame={{ width: 74 }}>
          <Text font={24} fontWeight="bold" foregroundStyle={exhausted ? SUB : FG} monospacedDigit lineLimit={1} minScaleFactor={0.5}>{percent(remaining)}</Text>
          <Text font={10} foregroundStyle={SUB}>剩余额度</Text>
        </VStack>
      </ZStack>
      <VStack alignment="leading" spacing={6} frame={{ maxWidth: "infinity", alignment: "leading" as any }}>
        <Pill text={label} color={ACCENT} bg={PILL_BG} />
        <HStack spacing={4}><Image systemName="timer" font={12} foregroundStyle={SUB} /><Text font={12} foregroundStyle={SUB}>距离重置</Text></HStack>
        <Text font={17} fontWeight="semibold" monospacedDigit foregroundStyle={FG} lineLimit={1} minScaleFactor={0.7}>{showCountdown ? countdown : "--"}</Text>
        {label === "7 d" && forecast ? <VStack alignment="leading" spacing={4}>
          <HStack spacing={4}><Image systemName="chart.line.uptrend.xyaxis" font={12} foregroundStyle={SUB} /><Text font={12} foregroundStyle={SUB}>7d 额度预测</Text></HStack>
          <Text font={15} fontWeight="semibold" foregroundStyle={FG} monospacedDigit lineLimit={1} minScaleFactor={0.62}>{forecastAmount(forecast)}</Text>
        </VStack> : null}
      </VStack>
    </HStack>
  })
  if (weeklyUsage?.length) quotaRows.push(<LazyVGrid key="weeklyUsage" columns={Array.from({ length: 3 }, () => ({ size: { type: "flexible" as const } }))} spacing={16} padding={{ vertical: 7 }}>
    {weeklyUsage.map(([icon, label, value]) => <VStack key={label} alignment="leading" spacing={5} frame={{ maxWidth: "infinity", alignment: "leading" as any }}>
      <HStack spacing={4}><Image systemName={icon} font={11} foregroundStyle={SUB} /><Text font={11} foregroundStyle={SUB} lineLimit={1} minScaleFactor={0.75}>{label}</Text></HStack>
      <Text font={15} fontWeight="semibold" foregroundStyle={FG} monospacedDigit lineLimit={1} minScaleFactor={0.65}>{value}</Text>
    </VStack>)}
  </LazyVGrid>)
  return <>
    {err ? <Section>{warningRow(err)}</Section> : null}
    {diagnostic ? <Section listRowBackground={rowPaper()} header={<Text>额度诊断</Text>}>
      <DetailKV label="接口套餐" value={diagnostic.plan} />
      <DetailKV label="采集时间" value={iso(diagnostic.at)} mono />
      <Text font={13} foregroundStyle={ORANGE} fixedSize={{ horizontal: false, vertical: true }}>{diagnostic.reason}</Text>
      {diagnostic.windows.map(row => <VStack key={row.label} alignment="leading" spacing={4}>
        <Text font={12} foregroundStyle={SUB}>{row.label}</Text>
        <Text font={14} foregroundStyle={FG} monospacedDigit fixedSize={{ horizontal: false, vertical: true }}>{row.summary}</Text>
      </VStack>)}
    </Section> : null}
    <Section listRowBackground={rowPaper()} header={<Text>额度窗口</Text>}>
      {quotaRows}
    </Section>
    {account.provider === "antigravity" ? <>
      <Section listRowBackground={rowPaper()} header={<Text>Antigravity AI Credits</Text>}>
        <DetailKV label="套餐" value={accountPlan(account) || "未提供"} />
        <DetailKV label="剩余" value={account.antigravity?.creditAmount != null ? String(account.antigravity.creditAmount) : "未提供"} mono />
        <DetailKV label="最低可用额度" value={account.antigravity?.minimumCreditAmount != null ? String(account.antigravity.minimumCreditAmount) : "未提供"} mono />
      </Section>
      {(account.antigravity?.groups ?? []).map((g, i) => <Section key={String(i)} header={<Text>{g.name}</Text>}>
        {g.buckets.map((b, j) => {
          const pct = typeof b.remainingPercent === "number" && Number.isFinite(b.remainingPercent) ? b.remainingPercent : null
          return <VStack key={String(j)} alignment="leading" spacing={5} padding={{ vertical: 2 }}>
            <HStack spacing={6}>
              <Text font={13} fontWeight="semibold" lineLimit={1}>{b.name}</Text>
              <Pill text={b.window || "窗口未提供"} />
              <Spacer />
              <Text font={13} fontWeight="semibold" monospacedDigit foregroundStyle={pct === 0 ? SUB : quotaColor(pct)}>
                {pct != null ? `${Math.round(pct)}%` : "未提供"}
              </Text>
            </HStack>
            <MiniQuotaBar remaining={pct} count={16} height={4} muted={pct === 0} />
          </VStack>
        })}
      </Section>)}
    </> : <Section listRowBackground={rowPaper()} header={<HStack frame={{ maxWidth: "infinity" }}>
      <Text>重置卡</Text>
      <Spacer />
      {cards && supportsResetCards(account) ?
        <Button accessibilityLabel="刷新重置卡" buttonStyle="plain" disabled={cards.disabled} action={() => cards.run()}>
          <Image systemName="arrow.clockwise" font={14} foregroundStyle={ACCENT} opacity={cards.disabled ? 0.45 : 1}
            frame={{ width: 36, height: 32 }} contentShape={{ kind: "interaction", shape: "rect" }} />
        </Button> : null}
    </HStack>}>
      {cardCount === 0 && !details.length ? <HStack spacing={8}>
        <Text font={13} foregroundStyle={SUB}>可用</Text>
        <Spacer />
        {hasCards ? <Pill text="0" color={SUB} bg={MUTED_PILL_BG} />
          : <Text font={13} foregroundStyle={SUB}>未提供</Text>}
      </HStack> : null}
      {details.map((card, i) => {
        const { at, count } = card
        const expired = at != null && at <= Date.now()
        const label = `重置卡 ${i + 1}${count > 1 ? ` · ${count} 次` : ""}`
        const canUse = cardCount > 0 && !expired && !account.resetUnsupported && card.usable === true && (source === "sub2api" ? card.serverPick : !!card.fingerprint)
        const value = at == null ? "到期时间未提供" : `${iso(at)} ${expired ? "已到期" : "到期"}`
        const row = <HStack key={String(i)} spacing={10} contentShape={{ kind: "interaction", shape: "rect" }}>
          <ZStack frame={{ width: 34, height: 34 }} background={<RoundedRectangle cornerRadius={11} fill={canUse ? PILL_BG : TILE_BG} />}>
            <Image systemName="ticket" font={17} foregroundStyle={canUse ? ACCENT : SUB} />
          </ZStack>
          <VStack alignment="leading" spacing={4} padding={{ vertical: 3 }}>
            <Text font={14} foregroundStyle={canUse ? ACCENT : SUB}>{label}</Text>
            <Text font={12} foregroundStyle={SUB} monospacedDigit>{value}</Text>
          </VStack>
          <Spacer />
          {!canUse && !expired ? <Text font={11} foregroundStyle={SUB}>暂不可用</Text> : null}
          {canUse && source === "sub2api" ? <Text font={11} foregroundStyle={SUB}>服务端选卡</Text> : null}
          {canUse ? <HStack spacing={4}><Text font={13} foregroundStyle={ACCENT}>使用</Text><Image systemName="chevron.right" font={11} foregroundStyle={ACCENT} /></HStack> : null}
        </HStack>
        return cards && canUse ? <Button key={card.fingerprint ?? String(i)} buttonStyle="plain" disabled={cards.disabled}
          accessibilityLabel={`${label}，${value}`} action={() => cards.run(card)}>{row}</Button> : row
      })}
      {missing > 0 ? <DetailKV label={`重置卡 · ${missing} 次`} value={details.length ? "明细未提供" : "点右上角刷新明细"} /> : null}
      {account.resetUnsupported ? <Text font={12} foregroundStyle={SUB}>SetupToken 不支持重置卡</Text>
        : cards?.notice ? <StatusNotice text={cards.notice.message} icon={cards.notice.success ? "checkmark.circle.fill" : "info.circle"} color={cards.notice.success ? GREEN : ORANGE} /> : null}
    </Section>}
  </>
}

const UNSUPPORTED_BROWSER = "当前Scripting不支持WebViewController临时浏览器，请更新Scripting"
type AuthorizationDestination = { controller: WebViewController; onBack: () => void }
type PushAuthorization = (destination: AuthorizationDestination) => () => void
async function presentIsolatedAuthorization(register: ((release: (() => void) | null) => void) | undefined, url: string, push: PushAuthorization) {
  // Push before waiting for loadURL: redirects/login pages may never complete loading.
  // WebViewController is a GLOBAL API in the official WebView example, not a scripting module export.
  if (typeof WebViewController !== "function") throw new Error(UNSUPPORTED_BROWSER)
  const browser = new WebViewController({ ephemeral: true })
  let released = false
  let pop: (() => void) | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let stop!: () => void
  const cancelled = new Promise<void>(resolve => { stop = resolve })
  const release = () => { if (!released) {
    released = true; stop()
    // Embedded WebView navigation belongs to the same stack, never the controller's modal API.
    try { pop?.() } finally { browser.dispose() }
  } }
  register?.(release)
  try {
    const failure = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("授权页面加载超时，请重试")), 20000)
    })
    pop = push({ controller: browser, onBack: release })
    const loading = browser.loadURL(url).then(ok => {
      if (timer != null) clearTimeout(timer)
      if (!ok && !released) throw new Error("授权页面加载失败，请重试")
      return new Promise<void>(() => {}) // Loading success is NOT dismissal or authorization success.
    })
    await Promise.race([loading, failure, cancelled])
  } finally {
    if (timer != null) clearTimeout(timer)
    release()
    register?.(null)
  }
}
function maskedKey(value: string): string {
  const chars = Array.from(value)
  return chars.length > 4 ? chars.slice(0, 4).join("") + "*".repeat(chars.length - 4) : "*".repeat(chars.length)
}
function SettingsView() {
  const [sortUI, setSortUI] = useState({ editing: false, failed: false })
  const sortMode = CUSTOM_LOGIN_SORT ? useObservable(() => EditMode.inactive()) : null
  const officialEditMode = !sortUI.failed && sortMode && typeof sortMode.setValue === "function" ? sortMode : null
  const close = Navigation.useDismiss()
  const [authorization, setAuthorization] = useState<AuthorizationDestination | null>(null)
  const pushAuthorization: PushAuthorization = destination => {
    setAuthorization(destination)
    return () => setAuthorization(current => current === destination ? null : current)
  }
  const [init] = useState<{ logins?: ReturnType<typeof officialAccounts>; parrot?: boolean; sub?: boolean }>({})
  const [source, setSource] = useState<DataSource>(getSource())
  const [statisticsSource, setStatisticsSource] = useState<StatisticsSource>(getStatisticsSource())
  const needParrot = source === "parrot" || statisticsSource === "parrot"
  const needSub = source === "sub2api" || statisticsSource === "sub2api"
  const [loginProvider, setLoginProvider] = useState("codex")
  const [claude, setClaude] = useState<ClaudeLogin | null>(null)
  const [claudeCode, setClaudeCode] = useState("")
  const [claudeProgress, setClaudeProgress] = useState("")
  const [cooldownTick, setCooldownTick] = useState(0)
  const claudeCooling = claudeCooldownUntil() > 0
  useEffect(() => {
    if (source !== "official" || loginProvider !== "claude" || !claudeCooldownUntil()) return
    const timer = setTimeout(() => setCooldownTick(cooldownTick + 1), 1000)
    return () => clearTimeout(timer)
  }, [source, loginProvider, cooldownTick, claudeCooling])
  const [codexBrowser, setCodexBrowser] = useState<CodexBrowserLogin | null>(null)
  const [workbuddy, setWorkbuddy] = useState<WorkBuddyLogin | null>(null)
  const [wbPreparing, setWBPreparing] = useState(false)
  const [dsToken, setDSToken] = useState("")
  const [dsAdding, setDSAdding] = useState(false)
  if (source === "official" && !init.logins) init.logins = officialAccounts()
  const [logins, setLogins] = useState(init.logins ?? [])
  const [auth] = useState({ antigravity: null as AntigravityLogin | null, codex: null as CodexBrowserLogin | null, alive: true, running: false, epoch: 0, workbuddy: null as WorkBuddyLogin | null, claude: null as ClaudeLogin | null, releaseBrowser: null as (() => void) | null })
  const stopAuth = () => { if (auth.antigravity) cancelAntigravityLogin(auth.antigravity); auth.antigravity = null; setAGBrowser(null); auth.running = false; setWBPreparing(false); if (auth.workbuddy) cancelWorkBuddyLogin(auth.workbuddy); auth.workbuddy = null; setWorkbuddy(null); if (auth.codex) cancelCodexBrowserLogin(auth.codex); auth.codex = null; setCodexBrowser(null); setDSAdding(false); setDSToken(""); auth.epoch++; auth.releaseBrowser?.(); auth.releaseBrowser = null; if (auth.claude) cancelClaudeLogin(auth.claude); auth.claude = null; setClaude(null); setClaudeCode(""); setClaudeProgress("") }
  const dismiss = () => { auth.alive = false; stopAuth(); close() }
  const subCur = needSub ? getSub2APIConfig() : { baseUrl: "", adminKey: "", timezone: "" }
  if (needSub) init.sub = true
  const [subUrl, setSubUrl] = useState(subCur.baseUrl ?? "")
  const [subKey, setSubKey] = useState("")
  const [subKeyEditing, setSubKeyEditing] = useState(false)
  const [hasSubKey, setHasSubKey] = useState(!!subCur.adminKey)
  const [subError, setSubError] = useState("")
  const cur = needParrot ? getConfig() : { baseUrl: "", managementKey: "" }
  if (needParrot) init.parrot = true
  const [baseUrl, setBaseUrl] = useState(cur.baseUrl ?? "")
  const [key, setKey] = useState("")
  const [keyEditing, setKeyEditing] = useState(false)
  const [parrotError, setParrotError] = useState("")
  const [busy, setBusy] = useState(false)
  const [browserError, setBrowserError] = useState("")
  const [refreshMinutes, setRefreshMinutes] = useState(String(getRefreshMinutes()))
  const [, setAccounts] = useState<Account[]>([])
  const listScope = accountScope(source)
  const [officialRemoval] = useState({ pending: false, revision: 0 })
  const [officialRemovalActive, setOfficialRemovalActive] = useState(false)
  const officialSwipeRevision = officialRemoval.revision
  const visible = source !== "official" && getSource() === source ? cachedAccounts() : []
  const sortedLogins = source === "official" ? sortAccounts(logins, "official") : []
  const loginAccountById = new Map((source === "official" && logins.length ? managementAccounts(logins, false) : []).map(a => [a.id, a]))
  const hiddenCount = hiddenAccountIds(source).length
  const widgetNames = getWidgetNames(source) ?? {}
  const [agBrowser, setAGBrowser] = useState<AntigravityLogin | null>(null)

  function ensureSourceConfig(nextSource: DataSource, nextStats: StatisticsSource) {
    if (nextSource === "official" && !init.logins) {
      init.logins = officialAccounts()
      setLogins(init.logins)
    }
    if ((nextSource === "parrot" || nextStats === "parrot") && !init.parrot) {
      init.parrot = true
      setBaseUrl(getConfig().baseUrl ?? "")
    }
    if ((nextSource === "sub2api" || nextStats === "sub2api") && !init.sub) {
      init.sub = true
      const sc = getSub2APIConfig()
      setSubUrl(sc.baseUrl ?? "")
      setHasSubKey(!!sc.adminKey)
    }
  }

  useEffect(() => () => { if (auth.antigravity) cancelAntigravityLogin(auth.antigravity); auth.antigravity = null; if (auth.workbuddy) cancelWorkBuddyLogin(auth.workbuddy); auth.workbuddy = null; if (auth.codex) cancelCodexBrowserLogin(auth.codex); auth.codex = null; auth.alive = false; auth.releaseBrowser?.(); auth.releaseBrowser = null; if (auth.claude) cancelClaudeLogin(auth.claude); auth.claude = null; auth.epoch++ }, [])

  async function changeSource(value: string) {
    try {
      if (officialEditMode) officialEditMode.setValue(EditMode.inactive())
      setSortUI(current => ({ ...current, editing: false }))
    } catch { setSortUI({ editing: false, failed: true }) }
    stopAuth()
    setSubError("")
    setParrotError("")
    const next = value as DataSource
    saveSource(next)
    setSource(next)
    ensureSourceConfig(next, statisticsSource)
    setAccounts(cachedAccounts())
    if (!await test()) await Widget.reloadAll()
  }

  async function addOfficial() {
    if (loginProvider === "deepseek") {
      if (!auth.alive || auth.running || busy || auth.claude || getSource() !== "official") return
      setBrowserError(""); setDSToken(""); setDSAdding(true); return
    }
    if (loginProvider === "workbuddy") { await startWorkBuddy(); return }
    if (loginProvider === "claude") { startClaude(); return }
    if (loginProvider === "antigravity") { startLoopback("antigravity"); return }
    startLoopback("codex")
  }
  async function startWorkBuddy() {
    if (!auth.alive || auth.running || busy || getSource() !== "official") return
    stopAuth(); setBrowserError("")
    if (typeof WebViewController !== "function") { setBrowserError(UNSUPPORTED_BROWSER); return }
    const epoch = auth.epoch
    const valid = () => auth.alive && auth.epoch === epoch && getSource() === "official"
    auth.running = true; setBusy(true); setWBPreparing(true)
    try {
      const d = await beginWorkBuddyLogin(valid)
      if (!valid()) { cancelWorkBuddyLogin(d); return }
      auth.workbuddy = d; setWorkbuddy(d)
    } catch (e: any) { if (valid()) setBrowserError(e.message || "WorkBuddy登录准备失败") }
    finally { if (valid()) { auth.running = false; setBusy(false); setWBPreparing(false) } }
  }
  async function openWorkBuddy() {
    const d = auth.workbuddy
    if (!d || auth.running) return
    const epoch = auth.epoch
    const valid = () => auth.alive && auth.epoch === epoch && auth.workbuddy === d && getSource() === "official"
    let saved = false
    const browserCancelled = new Error("WorkBuddy authorization cancelled")
    auth.running = true; setBusy(true); setBrowserError("")
    try {
      // Presentation starts before polling; its own ephemeral cookies are never copied into fetch.
      const shown = presentIsolatedAuthorization(release => { if (valid()) auth.releaseBrowser = release }, d.url, pushAuthorization)
      const completed = finishWorkBuddyLogin(d, valid).then(() => {
        if (!valid()) return
        saved = true; setLogins(officialAccounts()); auth.releaseBrowser?.(); auth.releaseBrowser = null
      })
      await Promise.all([completed, shown.then(() => { if (!saved && valid()) throw browserCancelled })])
      if (valid() && saved) { auth.workbuddy = null; setWorkbuddy(null); await test() }
    } catch (e: any) {
      if (valid()) { cancelWorkBuddyLogin(d); auth.workbuddy = null; setWorkbuddy(null); if (e !== browserCancelled) setBrowserError(e.message || "WorkBuddy登录失败，请重试"); auth.releaseBrowser?.(); auth.releaseBrowser = null }
    } finally { if (auth.alive && epoch === auth.epoch) { auth.running = false; setBusy(false) } }
  }
  const loopbackProviders = {
    codex: { label: "Codex", begin: beginCodexBrowserLogin, finish: finishCodexBrowserLogin, set: setCodexBrowser },
    antigravity: { label: "Antigravity", begin: beginAntigravityLogin, finish: finishAntigravityLogin, set: setAGBrowser },
  } as const
  function startLoopback(kind: keyof typeof loopbackProviders) {
    if (!auth.alive || getSource() !== "official" || auth.running || busy) return
    const p = loopbackProviders[kind]
    stopAuth(); setBrowserError("")
    if (typeof WebViewController !== "function") { setBrowserError(`${p.label}浏览器登录缺少WebViewController，请重新登录`); return }
    try {
      const d = p.begin(
        () => { if (auth[kind] === d) void completeLoopback(kind, d) },
        () => { if (auth[kind] === d) { stopAuth(); auth.running = false; setBusy(false); setBrowserError(`${p.label}本次本机登录等待超时，请重新登录`) } },
        () => { if (auth[kind] === d) { stopAuth(); auth.running = false; setBusy(false); setBrowserError(`${p.label}官方授权未完成，请重新登录`) } },
      )
      auth[kind] = d as any; p.set(d as any)
    } catch (e: any) { setBrowserError(e.message) }
  }
  async function completeLoopback(kind: keyof typeof loopbackProviders, d: CodexBrowserLogin) {
    const p = loopbackProviders[kind], epoch = auth.epoch
    const valid = () => auth.alive && auth[kind] === d && auth.epoch === epoch && getSource() === "official"
    if (!valid() || d.consumed) return
    auth.running = true; setBusy(true)
    try {
      await (p.finish as (d: any, active: () => boolean) => Promise<void>)(d, valid)
      if (!valid()) return
      auth[kind] = null; p.set(null); setLogins(officialAccounts()); auth.releaseBrowser?.(); auth.releaseBrowser = null; await test()
    } catch (e: any) { if (valid()) { auth[kind] = null; p.set(null); setBrowserError(e.message || `${p.label}浏览器登录失败，请重新登录`) } }
    finally { if (auth.alive && epoch === auth.epoch) { auth.running = false; setBusy(false) } }
  }
  async function openLoopback(kind: keyof typeof loopbackProviders) {
    const p = loopbackProviders[kind], d = auth[kind]
    if (!d || auth.running) return
    const epoch = auth.epoch
    const valid = () => auth.alive && auth[kind] === d && auth.epoch === epoch && getSource() === "official"
    auth.running = true; setBusy(true); setBrowserError("")
    try { await presentIsolatedAuthorization(release => { if (valid()) auth.releaseBrowser = release }, d.url, pushAuthorization) }
    catch (e: any) { if (valid()) setBrowserError((e.message || `无法打开${p.label}授权页`) + "，请重试登录") }
    finally {
      // Native back/load failure ends an unconsumed attempt, not a token exchange.
      if (valid() && !d.consumed) { stopAuth(); setBusy(false) }
    }
  }
  function startClaude(manual = false) {
    if (!auth.alive || auth.running || busy || getSource() !== "official") return
    if (claudeCooldownUntil()) return
    stopAuth(); setBrowserError("")
    try {
      const d = beginClaudeLogin(() => { if (auth.claude === d && auth.alive) void completeClaude(d) }, () => {
        if (auth.claude === d && auth.alive) { stopAuth(); setBusy(false) }
      }, manual, stage => {
        // Completed account identity is rendered only by the shared login row, never a second Text.
        if (auth.claude === d && auth.alive && getSource() === "official" && !stage.startsWith("Claude ")) setClaudeProgress(stage)
      })
      auth.claude = d; setClaude(d); setClaudeCode(""); setClaudeProgress(d.progress)
    } catch (e: any) { setBrowserError(e.message) }
  }
  async function completeClaude(attempt = auth.claude) {
    if (!attempt || attempt.consumed) return
    const epoch = auth.epoch
    const valid = () => auth.alive && auth.claude === attempt && auth.epoch === epoch && getSource() === "official"
    if (!valid()) return
    auth.running = true; setBusy(true); setBrowserError("")
    try {
      await finishClaudeLogin(attempt, claudeCode, valid)
      if (!valid()) return
      auth.claude = null; setClaude(null); setClaudeCode(""); setClaudeProgress("")
      auth.releaseBrowser?.(); auth.releaseBrowser = null
      setLogins(officialAccounts()); await test()
    } catch (e: any) {
      if (valid()) {
        setBrowserError(e.message)
        if (attempt.consumed || attempt.cancelled) setClaudeProgress(e.message?.startsWith("Claude授权交换失败（HTTP 429")
          ? "Claude授权已结束：令牌交换受限（HTTP 429），请勿立即重试"
          : "Claude授权未完成，请查看错误提示")
        if (attempt.consumed || attempt.cancelled) {
          setClaudeCode("")
          auth.claude = null; setClaude(null)
        }
      }
    } finally { if (auth.alive && epoch === auth.epoch) { auth.running = false; setBusy(false) } }
  }
  async function openClaude() {
    const d = auth.claude
    if (!d || auth.running) return
    const epoch = auth.epoch
    const valid = () => auth.alive && auth.claude === d && auth.epoch === epoch && getSource() === "official"
    auth.running = true; setBusy(true); setBrowserError("")
    try {
      await presentIsolatedAuthorization(release => { if (valid()) auth.releaseBrowser = release }, d.url, pushAuthorization)
      if (valid() && !d.consumed && d.code) await completeClaude(d)
    } catch (e: any) { if (valid()) {
      const message = e?.message === UNSUPPORTED_BROWSER || e?.message?.startsWith("授权页面加载") ? e.message : "无法打开Claude授权页，请重试"
      setBrowserError(message)
    } }
    finally {
      // Closing the browser must not unlock an exchange/profile request still in flight.
      if (valid() && !d.consumed) {
        // No loopback listener in manual fallback: keep code/state for paste, but no active I/O lock.
        if (d.manual) auth.running = false
        else stopAuth()
        setBusy(false)
      }
    }
  }

  async function test(testTarget?: "parrot" | "sub2api"): Promise<boolean> {
    let reloaded = false
    const requestSource = getSource(), requestScope = accountScope(requestSource), requestStats = getStatisticsSource()
    setBusy(true)
    try {
      const r = await loadUsage()
      const current = () => auth.alive && getSource() === requestSource && accountScope(requestSource) === requestScope && getStatisticsSource() === requestStats
      if (r.data && (!r.stale || r.partialRefresh) && current()) await refreshAppForecasts(r.data.accounts, requestSource, current).catch(() => {})
      // A late refresh from the previous source must not replace this source's account list.
      if (!current()) return false
      if (testTarget) {
        const quotaErr = requestSource === testTarget ? r.error : null
        const statsErr = requestStats === testTarget ? (r.data?.statistics?.error ?? r.statisticsError ?? null) : null
        const msg = safeRemoteTestError(testTarget, quotaErr || statsErr || "")
        if (testTarget === "parrot") setParrotError(msg)
        else setSubError(msg)
      }
      if (r.data) {
        setAccounts(cachedAccounts())
        if (requestSource === "official") setLogins(officialAccounts())
        await Widget.reloadAll()
        reloaded = true
      }
    } catch {
      if (testTarget && auth.alive && getSource() === requestSource && accountScope(requestSource) === requestScope && getStatisticsSource() === requestStats) {
        if (testTarget === "parrot") setParrotError("Parrot连接或读取失败，请检查地址与管理密钥")
        else setSubError("Sub2API连接或读取失败，请检查地址与管理员密钥")
      }
    }
    setBusy(false)
    return reloaded
  }

  // The system has already moved Observable data; persist its final stable-ID permutation.
  function commitLogins(ids: string[], previous: ReturnType<typeof officialAccounts>): boolean {
    if (busy || officialRemoval.pending || officialSwipeRevision !== officialRemoval.revision || claude || codexBrowser || workbuddy || agBrowser || getSource() !== "official") return false
    const current = sortAccounts(officialAccounts(), "official")
    if (!sameRowOrder(current, previous)) return false
    saveAccountOrder(ids, "official")
    const byId = new Map(current.map(a => [a.id, a]))
    setLogins(ids.map(id => byId.get(id)!))
    setAccounts(cachedAccounts())
    void Widget.reloadAll()
    return true
  }
  function commitRemote(ids: string[], previous: Account[], target: DataSource, scope: number): boolean {
    if (busy || getSource() !== target || accountScope(target) !== scope || !sameRowOrder(cachedAccounts(), previous)) return false
    if (!saveVisibleAccountOrder(ids, target, scope)) return false
    setAccounts(cachedAccounts())
    void Widget.reloadAll()
    return true
  }
  const loginRows = useSortableRows(sortedLogins, source === "official", commitLogins)
  // Separate bindings ensure an old native source cannot reorder the next source's data.
  const parrotRows = useSortableRows(source === "parrot" ? visible : [], source === "parrot",
    (ids, previous) => commitRemote(ids, previous, "parrot", listScope))
  const subRows = useSortableRows(source === "sub2api" ? visible : [], source === "sub2api",
    (ids, previous) => commitRemote(ids, previous, "sub2api", listScope))
  const remoteRows = source === "sub2api" ? subRows : parrotRows
  const remoteRow = (a: Account, i: number) => <HStack key={a.id} listRowSeparator="hidden" listRowBackground={separatedCard()} trailingSwipeActions={{ allowsFullSwipe: false, actions: [
    <Button title="隐藏" role="destructive" disabled={busy} action={async () => {
      if (busy || !hideAccount(a.id, source, listScope)) return
      setAccounts(cachedAccounts())
      await Widget.reloadAll()
    }} />
  ] }}>
    <NavigationLink destination={<WidgetNamePage account={a} source={source} expectedScope={listScope} onSaved={() => { if (getSource() === source && accountScope(source) === listScope) setAccounts(cachedAccounts()) }} />}>
      <VStack alignment="leading" spacing={10} padding={{ vertical: 8 }}>
        <AccountHeaderLine index={i} provider={a.provider} name={a.name} alias={widgetNames[a.id] || ""} acc={a} />
        <AccountDashboardMeta acc={a} />
      </VStack>
    </NavigationLink>
    <Spacer />
  </HStack>

  async function save() {
    const finalKey = key.trim() || getConfig().managementKey || ""
    const err = validateParrotConfig(baseUrl, finalKey)
    if (err) { setParrotError(err); return }
    setParrotError("")
    saveConfig(baseUrl, finalKey)
    setKey("")
    setKeyEditing(false)
    await test("parrot")
  }

  const loginRow = (a: ReturnType<typeof officialAccounts>[number], i: number) => {
    const detailAcc = loginAccountById.get(a.id) ?? { id: a.id, name: a.name, provider: a.provider, enabled: true, available: true, fiveHour: { usedPercent: null, remainingPercent: null, resetsAt: null }, sevenDay: { usedPercent: null, remainingPercent: null, resetsAt: null }, resetCredits: null }
    const identity = typeof accountIdentityRevision === "function" ? accountIdentityRevision(a.id) : 0
    const epoch = auth.epoch
    const deleteDisabled = busy || !!claude || !!codexBrowser || !!workbuddy || !!agBrowser
    return <HStack key={a.id} listRowSeparator="hidden" listRowBackground={separatedCard()} trailingSwipeActions={officialRemovalActive ? undefined : { allowsFullSwipe: false, actions: [
          <Button title="删除" role="destructive" disabled={deleteDisabled} action={async () => {
          if (deleteDisabled || officialRemoval.pending || officialSwipeRevision !== officialRemoval.revision
            || !auth.alive || auth.running || auth.epoch !== epoch || getSource() !== "official"
            || (typeof accountIdentityRevision === "function" && accountIdentityRevision(a.id) !== identity)
            || !officialAccounts().some(row => row.id === a.id)) return
          officialRemoval.pending = true
          try {
            logoutOfficial(a.id)
            officialRemoval.revision++
            setOfficialRemovalActive(true)
            setLogins(officialAccounts())
            setAccounts(cachedAccounts())
            if (!await test()) await Widget.reloadAll()
          } catch { /* local removal failure leaves the row in place */ }
          finally {
            officialRemoval.pending = false
            if (auth.alive) setOfficialRemovalActive(false)
          }
        }} />
        ] }}>
          <NavigationLink destination={<WidgetNamePage account={detailAcc} source="official" onSaved={() => setAccounts(cachedAccounts())} />}>
            <VStack alignment="leading" spacing={10} padding={{ vertical: 8 }}>
              <AccountHeaderLine index={i} provider={a.provider} name={a.provider === "claude" ? a.email || "邮箱未提供" : a.name} fixed alias={widgetNames[a.id] || ""} acc={detailAcc} />
              <AccountDashboardMeta acc={detailAcc} />
            </VStack>
          </NavigationLink>
          <Spacer />
        </HStack>
  }

  const preferences = <Form navigationTitle="设置" navigationBarTitleDisplayMode="inline"
    scrollContentBackground="hidden" background={tide.paper} tint={ACCENT}>
      <Section listRowBackground={rowPaper()} header={<Text>数据来源</Text>}>
        <Picker
          label={<SettingControlLabel icon="person.2" title="账号来源" fgColor={ACCENT} bgColor={SOFT_BG.blue} />}
          pickerStyle="menu"
          value={source}
          onChanged={changeSource}
          disabled={busy}
        >
          <Text tag={"official"}>OAuth,API,Token</Text>
          <Text tag={"parrot"}>Parrot</Text>
          <Text tag="sub2api">Sub2API</Text>
        </Picker>
        <Picker
          label={<SettingControlLabel icon="chart.bar" title="统计来源" fgColor={PURPLE} bgColor={SOFT_BG.purple} />}
          pickerStyle="menu"
          value={statisticsSource}
          disabled={busy}
          onChanged={async (value: string) => {
            const next = value as StatisticsSource
            setSubError(""); setParrotError(""); saveStatisticsSource(next); setStatisticsSource(next); ensureSourceConfig(source, next); await test()
          }}
        >
          <Text tag="parrot">Parrot</Text><Text tag="sub2api">Sub2API</Text>
        </Picker>
      </Section>
      {source === "parrot" || statisticsSource === "parrot" ? <Section listRowBackground={rowPaper()} header={<HStack frame={{ maxWidth: "infinity" }}><Text>Parrot 连接</Text><Spacer /><Pill text={cur.baseUrl && cur.managementKey ? "已配置" : "未配置"} color={cur.baseUrl && cur.managementKey ? GREEN : SUB} bg={cur.baseUrl && cur.managementKey ? GREEN_PILL_BG : MUTED_PILL_BG} /></HStack>}>
        <SettingInputRow icon="link" label="地址" fgColor={ACCENT}>
          <TextField title={"地址"} value={baseUrl} onChanged={(value: string) => { setParrotError(""); setBaseUrl(value) }} prompt={"填写你自己的 Parrot 地址"} autocorrectionDisabled textInputAutocapitalization="never" />
        </SettingInputRow>
        <SettingInputRow icon="key.fill" label="管理密钥" fgColor={ORANGE}>
          <TextField title={"管理密钥"} value={keyEditing ? key : maskedKey(key || cur.managementKey || "")} onFocus={() => { setKey(""); setKeyEditing(true) }} onBlur={() => setKeyEditing(false)} onChanged={(value: string) => { if (keyEditing && value !== maskedKey(cur.managementKey || "")) { setParrotError(""); setKey(value) } }} prompt="managementKey" autocorrectionDisabled textInputAutocapitalization="never" />
        </SettingInputRow>
        {parrotError ? <StatusNotice text={parrotError} icon="exclamationmark.circle.fill" color="systemRed" /> : null}
        <Button buttonStyle="plain" contentShape={{ kind: "interaction", shape: "rect" }} action={save} disabled={busy}>
          <SettingIconRow icon="checkmark.circle.fill" title={busy ? "正在测试连接…" : "保存并测试"} subtitle="保存 Parrot 配置并立即同步用量" fgColor={GREEN} bgColor={SOFT_BG.green} disabled={busy} />
        </Button>
      </Section> : null}
      {statisticsSource === "sub2api" || source === "sub2api" ? <Section listRowBackground={rowPaper()} header={<HStack frame={{ maxWidth: "infinity" }}><Text>Sub2API 连接</Text><Spacer /><Pill text={subCur.baseUrl && hasSubKey ? "已配置" : "未配置"} color={subCur.baseUrl && hasSubKey ? GREEN : SUB} bg={subCur.baseUrl && hasSubKey ? GREEN_PILL_BG : MUTED_PILL_BG} /></HStack>}>
        <SettingInputRow icon="globe" label="部署地址" fgColor={TEAL}>
          <TextField title="Sub2API地址" value={subUrl} onChanged={(value: string) => { setSubError(""); setSubUrl(value) }} prompt="https://你的部署地址" autocorrectionDisabled textInputAutocapitalization="never" />
        </SettingInputRow>
        <SettingInputRow icon="key.horizontal.fill" label="管理密钥" fgColor={ORANGE}>
          <TextField title="Sub2API管理员密钥" value={subKeyEditing ? subKey : maskedKey(subKey || subCur.adminKey || "")} onFocus={() => { setSubKey(""); setSubKeyEditing(true) }} onBlur={() => setSubKeyEditing(false)} onChanged={(value: string) => { if (subKeyEditing && value !== maskedKey(subCur.adminKey || "")) { setSubError(""); setSubKey(value) } }} prompt="Admin API Key" autocorrectionDisabled textInputAutocapitalization="never" />
        </SettingInputRow>
        {subError ? <StatusNotice text={subError} icon="exclamationmark.circle.fill" color="systemRed" /> : null}
        <Button buttonStyle="plain" contentShape={{ kind: "interaction", shape: "rect" }} disabled={busy} action={async () => {
          try { saveSub2APIConfig(subUrl, subKey.trim() || getSub2APIConfig().adminKey || "", subCur.timezone); setSubError(""); setSubKey(""); setSubKeyEditing(false); setHasSubKey(true); setAccounts(cachedAccounts()); await test("sub2api") }
          catch (e: any) { setSubError(e?.message || "Sub2API配置无效") }
        }}>
          <SettingIconRow icon="checkmark.circle.fill" title={busy ? "正在测试连接…" : "保存并测试"} subtitle="保存 Sub2API 配置并立即同步用量" fgColor={GREEN} bgColor={SOFT_BG.green} disabled={busy} />
        </Button>
        {hasSubKey ? <Button buttonStyle="plain" contentShape={{ kind: "interaction", shape: "rect" }} disabled={busy} action={async () => { clearSub2APIConfig(); setSubError(""); setSubKey(""); setSubKeyEditing(false); setSubUrl(""); setHasSubKey(false); setAccounts(cachedAccounts()); if (!await test()) await Widget.reloadAll() }}>
          <SettingIconRow icon="trash.fill" title="清除Sub2API配置" subtitle="移除本机地址、密钥与本地缓存" titleColor={RED} fgColor={RED} bgColor={SOFT_BG.red} disabled={busy} />
        </Button> : null}
      </Section> : null}

      <Section listRowBackground={rowPaper()} header={<Text>桌面小组件</Text>}>
        <Button buttonStyle="plain" contentShape={{ kind: "interaction", shape: "rect" }} disabled={busy || (!!claude && !claude.manual) || !!codexBrowser || !!workbuddy || !!wbPreparing || !!agBrowser} action={() => Widget.preview({ family: "systemSmall" })}>
          <SettingIconRow icon="rectangle.split.2x1" title="预览桌面小组件" fgColor={PURPLE} bgColor={SOFT_BG.purple} showChevron disabled={busy || (!!claude && !claude.manual) || !!codexBrowser || !!workbuddy || !!wbPreparing || !!agBrowser} />
        </Button>
        <Picker
          label={<SettingControlLabel icon="clock" title="刷新间隔" fgColor={ORANGE} bgColor={SOFT_BG.orange} />}
          pickerStyle="menu"
          value={refreshMinutes}
          disabled={busy}
          onChanged={async (value: string) => {
            setRefreshMinutes(value)
            saveRefreshMinutes(Number(value))
            await Widget.reloadAll()
          }}
        >
          {REFRESH_OPTIONS.map(m => <Text key={String(m)} tag={String(m)}>{m >= 60 && m % 60 === 0 ? `${m / 60}小时` : `${m}分钟`}</Text>)}
        </Picker>
        <Button buttonStyle="plain" contentShape={{ kind: "interaction", shape: "rect" }} disabled={busy || (!!claude && !claude.manual) || !!codexBrowser || !!workbuddy || !!wbPreparing || !!agBrowser} action={async () => {
          if (busy || auth.running || (auth.claude && !auth.claude.manual) || auth.codex || auth.workbuddy || auth.antigravity) return
          if (!await test()) await Widget.reloadAll()
        }}>
          <SettingIconRow icon="arrow.clockwise" title={busy ? "正在刷新桌面小组件…" : "立即刷新桌面小组件"} fgColor={GREEN} bgColor={SOFT_BG.green} disabled={busy || (!!claude && !claude.manual) || !!codexBrowser || !!workbuddy || !!wbPreparing || !!agBrowser} />
        </Button>
      </Section>
      <Section listRowBackground={rowPaper()}><Text font={12} foregroundStyle={SUB}>{`AI Usage  ${VERSION} · 后台刷新时间由 iOS 调度`}</Text></Section>
  </Form>

  return <NavigationStack>
    <Form scrollContentBackground="hidden" background={tide.paper} tint={ACCENT}
      // The editing list owner must receive the binding, not only its child Section.
      environments={source === "official" && loginRows && officialEditMode ? { editMode: officialEditMode } : undefined}
      navigationDestination={{
        isPresented: authorization != null,
        onChanged: (value: boolean) => { if (!value) authorization?.onBack() },
        content: authorization ? <WebView
          controller={authorization.controller}
          frame={{ maxWidth: "infinity", maxHeight: "infinity" }}
          navigationTitle="官方授权（临时会话）"
          navigationBarTitleDisplayMode="inline"
        /> : <Text />,
      }}
      navigationTitle={"AI 用量"}
      navigationBarTitleDisplayMode={"inline"}
      toolbar={{
        topBarTrailing: <NavigationLink destination={preferences} accessibilityLabel="设置">
          <Image systemName="gearshape" font={18} foregroundStyle={FG} />
        </NavigationLink>,
        cancellationAction: <Button title={"完成"} systemImage="xmark" action={dismiss} />,
        primaryAction: <Button title={busy ? "刷新中…" : "刷新"} systemImage="arrow.clockwise" disabled={busy || (!!claude && !claude.manual) || !!codexBrowser || !!workbuddy || !!agBrowser} action={async () => { if (busy || auth.running || (auth.claude && !auth.claude.manual) || auth.codex || auth.workbuddy || auth.antigravity) return; await test() }} />,
      }}
    >
      <Section listRowBackground={rowPaper()} listRowInsets={0}>
        <DashboardHeroCard source={source} statisticsSource={statisticsSource} accountCount={source === "official" ? sortedLogins.length : visible.length} hiddenCount={hiddenCount} />
      </Section>

      {source === "official" ? <Section header={<HStack frame={{ maxWidth: "infinity" }}><Text>登录账号</Text><Spacer />{loginRows && !officialRemovalActive && logins.length > 1 ? officialEditMode ? <Button title={sortUI.editing ? "完成" : "编辑排序"} action={() => {
        if (getSource() !== "official") return
        try {
          const next = officialEditMode.value.isEditing ? EditMode.inactive() : EditMode.active()
          officialEditMode.setValue(next)
          // Match the calendar sort control: notify the binding, then refresh the nested header via state.
          setSortUI({ editing: next.isEditing, failed: false })
        } catch { setSortUI({ editing: false, failed: true }) }
      }} /> : <EditButton /> : null}</HStack>}>
        <HStack frame={{ maxWidth: "infinity" }}>
          {!dsAdding && (!claude || claude.manual && !busy) && !codexBrowser && !workbuddy && !wbPreparing && !agBrowser
            ? <Button title={"添加账号"} systemImage="plus.circle.fill" action={addOfficial} disabled={busy || (loginProvider === "claude" && claudeCooling)} />
            : <Text foregroundStyle="secondaryLabel">{loginProvider === "deepseek" ? "API Key" : "授权进行中"}</Text>}
          <Spacer />
          <Picker title="" pickerStyle="menu" tint="secondaryLabel" value={loginProvider} onChanged={(value: string) => { stopAuth(); setLoginProvider(value); setBusy(false); setBrowserError("") }} disabled={busy}>
            <Text tag="antigravity">Antigravity</Text><Text tag="codex">Codex</Text><Text tag="claude">Claude</Text><Text tag="deepseek">DeepSeek</Text><Text tag="workbuddy">WorkBuddy</Text>
          </Picker>
        </HStack>
        {loginProvider === "deepseek" && dsAdding ? <>
          <SecureField title="DeepSeek凭据" value={dsToken} onChanged={(value: string) => { setBrowserError(""); setDSToken(value) }} prompt="填入api key" />
          <Button title="保存" systemImage="checkmark.circle.fill" disabled={busy || !!claude} action={async () => {
            if (!auth.alive || busy || auth.running || auth.claude || getSource() !== "official" || loginProvider !== "deepseek" || !dsAdding) return
            try { setBrowserError(""); addDeepSeekAccount("DeepSeek", "api", dsToken); setDSAdding(false); setDSToken(""); setLogins(officialAccounts()); await test() }
            catch (e: any) { setBrowserError(e?.message || "DeepSeek凭据保存失败") }
          }} />
        </> : null}
        {loginProvider === "claude" && claudeCooling ? <StatusNotice text={claudeCooldownMessage()} icon="clock.fill" color={ORANGE} /> : null}
        {loginProvider === "claude" && claudeProgress && claudeProgress !== "等待Claude回调（尚未收到）" ? <StatusNotice text={claudeProgress} icon="info.circle" color={SUB} /> : null}
        {wbPreparing ? <Button title="取消登录" role="destructive" action={() => { stopAuth(); setBusy(false) }} /> : null}
        {workbuddy ? <>
          <Button title="点击登录" systemImage="safari" action={openWorkBuddy} disabled={busy} />
          <Button title="取消登录" role="destructive" action={() => { stopAuth(); auth.running = false; setBusy(false) }} />
        </> : null}
        {agBrowser ? <>
          <Button title="点击登录" systemImage="safari" action={() => openLoopback("antigravity")} disabled={busy} />
          {browserError ? <StatusNotice text={browserError} icon="exclamationmark.circle.fill" color="systemRed" /> : null}
          <Button title="取消登录" role="destructive" action={() => { stopAuth(); setBusy(false) }} />
        </> : null}
        {codexBrowser ? <>
          <Button title="点击登录" systemImage="safari" action={() => openLoopback("codex")} disabled={busy} />
          {browserError ? <StatusNotice text={browserError} icon="exclamationmark.circle.fill" color="systemRed" /> : null}
          <Button title="取消登录" role="destructive" action={() => { stopAuth(); setBusy(false) }} />
        </> : null}
        {claude ? <>
          {claude.fallback ? <StatusNotice text={claude.fallback} icon="info.circle" color={SUB} /> : null}
          <Button title="点击登录" systemImage="safari" action={() => openClaude()} disabled={busy} />
          {browserError ? <StatusNotice text={browserError} icon="exclamationmark.circle.fill" color="systemRed" /> : null}
          {claude.manual ? <>
            <SecureField title="本次完整授权码" value={claudeCode} onChanged={setClaudeCode} prompt="code#state" />
            <Button title="完成Claude授权" systemImage="checkmark.circle.fill" action={() => completeClaude()} disabled={busy || !claudeCode.trim()} />
          </> : null}
          <Button title="取消登录" role="destructive" action={() => { stopAuth(); setBusy(false) }} />
        </> : null}
        {!claude && !codexBrowser && !workbuddy && !agBrowser && browserError ? <StatusNotice text={browserError} icon="exclamationmark.circle.fill" color="systemRed" /> : null}
        {/* While deletion refreshes, keep the current rows visible without a native swipe/reorder host.
            The new key prevents the previous host from carrying its open swipe state into the new list. */}
        {loginRows && !officialRemovalActive ? <ForEach key={`official:${officialSwipeRevision}`} data={loginRows} editActions="move" builder={loginRow} />
          : sortedLogins.map(loginRow)}
        {!loginRows && !officialRemovalActive && logins.length > 1 ? <NavigationLink destination={<AccountOrderPage key="official" source="official" onSaved={() => { setAccounts(cachedAccounts()); setLogins(sortAccounts(officialAccounts(), "official")) }} />}>
          <Text>账号排序</Text>
        </NavigationLink> : null}
      </Section> : null}

      {source !== "official" ? <Section header={<HStack frame={{ maxWidth: "infinity" }}><Text>目前账号</Text><Spacer />{remoteRows && visible.length > 1 ? <EditButton /> : null}</HStack>}>
        {remoteRows ? <ForEach key={`${source}:${listScope}`} data={remoteRows} editActions="move" builder={remoteRow} /> : visible.map(remoteRow)}
        {!remoteRows && visible.length > 1 ? <NavigationLink destination={<AccountOrderPage key={source} source={source} expectedScope={listScope} onSaved={() => { if (getSource() === source && accountScope(source) === listScope) setAccounts(cachedAccounts()) }} />}>
          <Text>账号排序</Text>
        </NavigationLink> : null}
        {hiddenCount > 0 ? <Button title={`恢复全部隐藏账号（${hiddenCount}）`} systemImage="eye" disabled={busy} action={async () => {
          if (busy || !restoreHiddenAccounts(source, listScope)) return
          setAccounts(cachedAccounts())
          await Widget.reloadAll()
        }} /> : null}
        {!visible.length ? <HStack spacing={8} padding={{ vertical: 4 }}>
          <Image systemName={hiddenCount ? "eye.slash" : "tray"} font={14} foregroundStyle={SUB} />
          <Text font={13} foregroundStyle={SUB}>{hiddenCount ? "账号已全部在本机隐藏，可恢复；服务器账号未删除。" : "连接成功后显示账号列表"}</Text>
        </HStack> : null}
      </Section> : null}

    </Form>
  </NavigationStack>
}

async function run() {
  await Navigation.present({ element: <SettingsView />, modalPresentationStyle: "fullScreen" })
  Script.exit()
}

run()
