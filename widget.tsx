import { Button, Gauge, HStack, VStack, ZStack, Text, Spacer, Image, SVG, RoundedRectangle, Rectangle, GeometryReader, Widget, VirtualNode, modifiers } from "scripting"
import { isGlobalWorkBuddy, workBuddyTitle, staleQuotaLabel, cacheTokens, cacheRateText, tide, quotaTone, quotaSegment, accountPlan, isWeeklyOnly, weeklyForecastLabel, visibleAccounts, cachedLocalWidgetProjection, cachedWidgetUsage, loadUsage, getSource, widgetReadGuard, refreshWidgetForecasts, LoadResult, Account, QuotaWindow, UsageData, fmtPct, fmtReset, fmtResetDays, fmtTime, fmtTokens, fmtUsd, widgetAccounts, getRefreshMinutes, getWidgetName, fmtDeepSeekMoney, fmtWorkBuddyNumber, fmtWorkBuddyUsed, fmtWorkBuddyCheckin, workBuddyBrandImage, antigravityBrandImage, CLAUDE_PATH, OPENAI_PATH, iconSvg, CLAUDE_SVG, OPENAI_SVG, openCodeIcon, openDesignIcon, DEEPSEEK_SVG } from "./api"

import { RefreshUsageIntent } from "./app_intents"

// ---------- 配色（浅色 / 深色自动切换） ----------
type DC = { light: string; dark: string }
const C = (light: string, dark: string): DC => ({ light, dark })

// 纯白 / G53 墨炭黑
const BG = {
  light: { gradient: [{ color: "#FFFFFF", location: 0 }, { color: "#FFFFFF", location: 1 }], startPoint: { x: 0, y: 0 }, endPoint: { x: 1, y: 1 } },
  dark: { gradient: [{ color: "#313131", location: 0 }, { color: "#0C0C0C", location: 1 }], startPoint: { x: 0, y: 0 }, endPoint: { x: 1, y: 1 } },
} as any
const FG = tide.ink, SUB = tide.secondary, DIVIDER = tide.rule
const ORANGE = tide.low, RED = C("#C3383E", "#FF7979")
// Crop of the App's neural artwork. The native clip uses points, not
// stretched corner pixels, and the extension only decodes one small bitmap.
let statsArt: UIImage | null | undefined
function statsBackground() {
  if (statsArt === undefined) {
    try { statsArt = UIImage.fromBase64String(STATS_NEURAL_PNG) ?? null }
    catch { statsArt = null }
  }
  return statsArt ? <Image image={statsArt} resizable renderingMode="original"
    clipShape={{ type: "rect", cornerRadius: 16, style: "continuous" }} />
    : <RoundedRectangle cornerRadius={16} fill="#104F50" />
}

function Percent({ provider, value, height, font, muted = false }: { provider: string; value: number | null; height: number; font?: number; muted?: boolean }) {
  return <Text font={font ?? height + 1} fontWeight="bold" monospacedDigit foregroundStyle={quotaTone(value, muted)}
    fixedSize={font != null ? { horizontal: false, vertical: true } : undefined}
    frame={{ height }} lineLimit={1} minScaleFactor={0.78}>{fmtPct(value, provider)}</Text>
}

// ---------- 分段进度条（剩余额度） ----------
function SegBar({ remaining, count, height, fixedHeight = false, muted = false }: { remaining: number | null; count: number; height: number; fixedHeight?: boolean; muted?: boolean }) {
  const lit = remaining == null ? 0 : Math.round((Math.max(0, Math.min(100, remaining)) / 100) * count)
  const segs: VirtualNode[] = []
  for (let i = 0; i < count; i++) {
    const color = quotaSegment(i, lit, remaining, muted)
    segs.push(<RoundedRectangle fill={color} cornerRadius={height * 0.3}
      frame={fixedHeight ? { maxWidth: "infinity", minHeight: height, maxHeight: height } : { maxWidth: "infinity", height }} />)
  }
  return <HStack spacing={height * 0.45}>{segs}</HStack>
}

// Keep a full 7d · 6d 23h 59m timer and the percentage clear of the bar.
const TIME_WIDTH = 112, PCT_WIDTH = 42, COLUMN_GAP = 6
const LARGE_QUOTA_FONT = 10, HOME_QUOTA_FONT = 8
const FORECAST_INSET = { leading: TIME_WIDTH + COLUMN_GAP }
function LargeSegBar({ remaining, muted = false }: { remaining: number | null; muted?: boolean }) {
  const width = Widget.displaySize.width - 28 - TIME_WIDTH - PCT_WIDTH - 2 * COLUMN_GAP
  const count = Math.max(10, Math.round(width / 10))
  return <SegBar remaining={remaining} count={count} height={5} fixedHeight muted={muted} />
}

// ---------- 图标 / 名称 ----------
// 图标路径来自 Simple Icons（CC0）
function ProviderIcon({ provider, size, muted = false }: { provider: string; size: number; muted?: boolean }) {
  // SVG paths have explicit fills; changing only the parent's foregroundStyle cannot gray them.
  const graySvg = (path: string) => ({ light: iconSvg(path, SUB.light), dark: iconSvg(path, SUB.dark) })
  if (provider === "antigravity") return <Image image={antigravityBrandImage(muted)} renderingMode="original" resizable antialiased interpolation="high" frame={{ width: size, height: size }} />
  if (provider === "opencode") return <SVG code={openCodeIcon(muted)} resizable antialiased interpolation="high" frame={{ width: size, height: size }} />
  if (provider === "opendesign") return <SVG code={openDesignIcon(muted)} resizable antialiased interpolation="high" frame={{ width: size, height: size }} />
  if (provider === "workbuddy") return <Image image={workBuddyBrandImage(muted)} renderingMode="original" resizable antialiased interpolation="high" frame={{ width: size, height: size }} />
  if (provider === "deepseek") return <SVG code={DEEPSEEK_SVG} resizable antialiased interpolation="high" frame={{ width: size, height: size }} />
  if (provider === "claude") return <SVG code={muted ? graySvg(CLAUDE_PATH) : CLAUDE_SVG} resizable antialiased interpolation="high" frame={{ width: size, height: size }} />
  if (provider === "openai" || provider === "codex") return <SVG code={muted ? graySvg(OPENAI_PATH) : OPENAI_SVG} resizable antialiased interpolation="high" frame={{ width: size, height: size }} />
  return <Image systemName="sparkle" antialiased interpolation="high" font={size * 0.85} foregroundStyle={muted ? SUB : FG} frame={{ width: size, height: size }} />
}

function shortName(acc: Account) {
  return getWidgetName(acc.id) || accountPlan(acc) || acc.name.replace(/@.*$/, "")
}

function providerName(acc: Account) {
  const p = acc.provider
  return p === "opencode" ? "OpenCode" : p === "opendesign" ? "OpenDesign" : p === "antigravity" ? "Antigravity" : p === "workbuddy" ? workBuddyTitle(acc) : p === "claude" ? "Claude" : p === "openai" || p === "codex" ? "Codex" : p === "deepseek" ? "DeepSeek" : p
}

export function isQuotaExhausted(acc: Account): boolean {
  if (acc.provider === "opencode" && (acc.openCode?.limited || acc.openCode?.monthly?.remainingPercent === 0)) return true
  if (acc.provider === "workbuddy") return acc.credits?.reliable === true && acc.credits?.remaining === 0
  return [acc.fiveHour.remainingPercent, acc.sevenDay.remainingPercent].some(v => typeof v === "number" && Number.isFinite(v) && v === 0)
}

// Keep the first line at the top and the last on the common caption baseline.
function mediumTextRows(height: number, lines: VirtualNode[]) {
  const rows: VirtualNode[] = []
  lines.forEach((line, i) => {
    if (i || lines.length === 1) rows.push(<Spacer minLength={0} />)
    rows.push(i === lines.length - 1 ? <VStack spacing={0} offset={{ x: 0, y: CAPTION_BASELINE }}>{line}</VStack> : line)
  })
  return <VStack alignment="leading" spacing={0} frame={{ height, maxWidth: "infinity", alignment: "leading" as any }}>{rows}</VStack>
}

// DeepSeek balances are money, never rolling quota percentages or fabricated subscription limits.
function BalanceRows({ acc, font = 9, compact = false, bodyHeight }: { acc: Account; font?: number; compact?: boolean; bodyHeight?: number }) {
  const b = acc.balance
  const main = b?.money.map(m => `账户余额 ${fmtDeepSeekMoney(m.currency, m.total)}`).join(" · ") || "余额未提供"
  const detail = b?.money.map(m => b.auth === "网页Token" ? `7日 ${fmtDeepSeekMoney(m.currency, m.weekCost)}` : `充值 ${fmtDeepSeekMoney(m.currency, m.toppedUp)} 赠送 ${fmtDeepSeekMoney(m.currency, m.granted)}`).join(" · ") || "明细未提供"
  const status = `${b?.available === false ? "不可用" : b?.available == null ? "状态未提供" : ""}${b?.error ? " 读取失败/可重试" : ""}`.trim()
  const balance = <Text font={bodyHeight && status ? font + 1 : font + 3} fontWeight="semibold" monospacedDigit foregroundStyle={FG} lineLimit={2} minScaleFactor={0.65}>{main}</Text>
  const breakdown = <Text font={font} foregroundStyle={SUB} lineLimit={1} minScaleFactor={0.65}>{detail}</Text>
  const warning = status ? <Text font={font - 1} foregroundStyle={b?.error ? RED : SUB} lineLimit={1} minScaleFactor={0.65}>{status}</Text> : null
  if (bodyHeight) return mediumTextRows(bodyHeight, warning ? [balance, breakdown, warning] : [balance, breakdown])
  return <VStack alignment="leading" spacing={compact ? 3 : 6}>{balance}{breakdown}{warning}</VStack>
}

// Credits retain their own observation time and expiry; never label package expiry as quota reset.
function CreditsRows({ acc, font = 8, compact = false, fullWidth = false, alignExpiryBottom = false, bodyHeight }: { acc: Account; font?: number; compact?: boolean; fullWidth?: boolean; alignExpiryBottom?: boolean; bodyHeight?: number }) {
  const c = acc.credits, muted = isQuotaExhausted(acc)
  const amount = (n: number | null | undefined) => c?.reliable && typeof n === "number" && Number.isFinite(n) && n >= 0 ? n.toFixed(2) : "未提供"
  const remaining = amount(c?.remaining)
  const consumption = c?.reliable && c.capacity != null && c.used != null ? fmtWorkBuddyUsed(c.used, c.capacity) : ""
  const packages = (isGlobalWorkBuddy(acc) && c?.complete === false ? [] : c?.packages ?? []).filter(p => p.expiresAt && Date.parse(p.expiresAt) > Date.now() && p.remaining != null && p.remaining > 0).sort((a,b) => a.expiresAt!.localeCompare(b.expiresAt!))
  const expiry = packages[0]
  const stamp = (iso: string) => new Date(Date.parse(iso) + 8 * 3600000).toISOString().slice(2,16).replace("T", " ")
  const status = c?.error?.includes("重新登录") ? "登录失效/请重新登录" : c?.error ? c.reliable ? "读取失败/此前快照" : "读取失败/积分未知" : c?.reliable ? "" : c?.status === "partial" ? "积分明细不完整" : "积分未可靠提供"
  const checkin = fmtWorkBuddyCheckin(c?.checkin)
  const expiryAmount = expiry && typeof expiry.remaining === "number" && Number.isFinite(expiry.remaining) && expiry.remaining >= 0 ? expiry.remaining.toFixed(2) : "未提供"
  const size = bodyHeight && status ? font + 1 : font + 3
  const profile = <Text font={size} fontWeight="semibold" monospacedDigit foregroundStyle={muted ? SUB : FG} lineLimit={1} minScaleFactor={0.65}>{isGlobalWorkBuddy(acc) ? "账户: 个人 · 国际区" : `账户: 个人 · 中国区 | ${checkin}`}</Text>
  const points = <Text font={size} fontWeight="semibold" monospacedDigit foregroundStyle={muted ? SUB : FG} lineLimit={1} minScaleFactor={0.65}
    offset={alignExpiryBottom ? { x: 0, y: 1 } : undefined}>{consumption ? `剩余积分 ${remaining} · ${consumption}` : `剩余积分 ${remaining}`}</Text>
  const expires = <Text font={size} fontWeight="semibold" monospacedDigit foregroundStyle={SUB} lineLimit={1} minScaleFactor={0.65}
    offset={alignExpiryBottom ? { x: 0, y: 2 } : undefined}>{expiry ? `${expiryAmount}积分 到期 ${stamp(expiry.expiresAt!)}${packages.length > 1 ? ` 等${packages.length}包` : ""}` : "有效期未提供"}</Text>
  const warning = status ? <Text font={font - 1} foregroundStyle={c?.error ? RED : SUB} lineLimit={1} minScaleFactor={0.6}>{status}</Text> : null
  if (bodyHeight) return mediumTextRows(bodyHeight, warning ? [profile, points, expires, warning] : [profile, points, expires])
  return <VStack alignment="leading" spacing={compact ? 3 : 6}
    frame={fullWidth ? { maxWidth: "infinity", alignment: "leading" as any } : undefined}>
    {profile}{points}{expires}{warning}
  </VStack>
}

function AccountTitle({ acc, font }: { acc: Account; font: number }) {
  const muted = isQuotaExhausted(acc)
  const cachedCard = acc.resetCardCached || (acc.provider === "opendesign" && !!acc.openDesignCardError)
  const showReset = typeof acc.resetCredits === "number" && Number.isFinite(acc.resetCredits) && acc.resetCredits > 0
  // Same full-width container as the quota rows: trailing reset text aligns to the percentage right edge.
  // Only the two text labels share a baseline. Keep the icon and trailing items centered.
  return <HStack spacing={5}
    frame={showReset ? { maxWidth: "infinity" } : undefined}>
    <ProviderIcon provider={acc.provider} size={font + 1} muted={muted} />
    <HStack alignment="firstTextBaseline" spacing={5}>
      <Text font={font} fontWeight="semibold" foregroundStyle={muted ? SUB : FG} lineLimit={1} minScaleFactor={acc.provider === "workbuddy" ? 0.75 : undefined}>{providerName(acc)}</Text>
      <Text font={font - 3} foregroundStyle={SUB} minScaleFactor={0.68} lineLimit={1}>{shortName(acc)}</Text>
      {acc.quotaStale ? <Text font={font - 4} foregroundStyle={ORANGE} lineLimit={1} minScaleFactor={0.7}>{staleQuotaLabel(acc)}</Text> : null}
    </HStack>
    {acc.enabled && !acc.available ? <Text font={font - 3} foregroundStyle={RED}>不可用</Text> : null}
    {showReset ? <Spacer /> : null}
    {showReset ? <HStack spacing={2} fixedSize={{ horizontal: true, vertical: true }}>
      <Image systemName="ticket" antialiased interpolation="high" font={font - 4} foregroundStyle={FG} />
      <Text font={font - 3} fontWeight="semibold" monospacedDigit foregroundStyle={FG} lineLimit={1}
        accessibilityLabel={`重置卡 ${acc.resetCredits} 张${cachedCard ? "（缓存）" : ""}`}>{String(acc.resetCredits)}</Text>
      {cachedCard ? <Image systemName="clock" font={font - 3} foregroundStyle={ORANGE} /> : null}
    </HStack> : null}
  </HStack>
}

// Pass only visible 1-based positions to the intent, never account IDs, names or raw widget parameters.
function forecastPositions(data: UsageData): string {
  const family = String(Widget.family)
  const count = family === "systemSmall" ? 2 : family === "accessoryRectangular" ? 1 : 4
  if (!Widget.parameter?.trim()) return count === 4 ? "" : count === 2 ? "1,2" : "1"
  const selected = widgetAccounts(data.accounts, Widget.parameter).slice(0, count)
  return selected.map(a => data.accounts.findIndex(item => item.id === a.id) + 1).join(",") || "0"
}

function RefreshTime({ data }: { data: UsageData }) {
  const positions = forecastPositions(data)
  // Grow inward from the old footer anchor; keep the visible icon slot and time unchanged.
  return <Button intent={RefreshUsageIntent(positions ? { positions } : undefined)} buttonStyle="plain">
    <HStack spacing={3} frame={{ width: 60, height: 32, alignment: "bottomTrailing" }}
      contentShape={{ kind: "interaction", shape: "rect" }}>
      <Image systemName="arrow.triangle.2.circlepath" antialiased interpolation="high" font={9} foregroundStyle={SUB} frame={{ width: 12, height: 12 }} />
      <Text font={9} monospacedDigit foregroundStyle={SUB}>{fmtTime(data.fetchedAt)}</Text>
    </HStack>
  </Button>
}

// Caption glyphs end about 5 px inside their line box at 3×; bars fill it.
const CAPTION_BASELINE = 5 / 3
type Win = { provider: string; singleHeight?: number; compactDual?: { bar: number; gap: number; lineHeight: number }; muted?: boolean; label: string; w: QuotaWindow; fmt: (iso: string | null) => string; prediction?: { text: string; height: number; medium?: boolean } }
// Reserve the same two-window height even when the week has no forecast. Keep the title fixed.
function quotaRows(a: Account, render: (w: Win) => VirtualNode, rowHeight: number, gap: number, scale?: Scale, bodyHeight?: number) {
  if (a.provider === "opencode" && !a.openCode?.monthly) {
    const message = <Text font={scale?.quotaFont ?? 10} foregroundStyle={SUB}>{a.openCode ? "未提供 Go 额度" : "Go 额度未知"}</Text>
    return bodyHeight ? mediumTextRows(bodyHeight, [message]) : message
  }
  const muted = isQuotaExhausted(a)
  const week: Win = { provider: a.provider, label: "7d", w: a.sevenDay, muted, fmt: fmtResetDays }
  const height = bodyHeight ?? 2 * rowHeight + gap
  const text = weeklyForecastLabel(a)
  if (!isWeeklyOnly(a)) {
    const five: Win = { provider: a.provider, label: "5h", w: a.fiveHour, muted, fmt: fmtReset }
    if (!text) return bodyHeight ? <VStack alignment="leading" spacing={height - 2 * rowHeight} frame={{ height }}>
      {render(five)}{render(week)}
    </VStack> : [render(five), render(week)]
    // Reuse the two-window slot. Compact rows have the same gap within and
    // between windows, including both sides of the weekly progress bar.
    // Large uses inline bars; smaller sizes stack two bars between three text lines.
    const large = !scale
    const font = large ? LARGE_QUOTA_FONT : scale.quotaFont ?? 8
    // Reserve room for three lines before sharing the rest evenly. Keep the
    // lock-screen metrics intact and trim the stacked bars on short displays.
    const bar = large ? 0 : Math.min(scale.bar - 1, height < 42 ? 2 : 3)
    const lineHeight = large ? 13 : !scale.quotaFont ? 9 : Math.min(11, (height - 2 * bar - 4) / 3)
    const compactDual = { bar, lineHeight, gap: (height - 3 * lineHeight - 2 * bar) / (large ? 2 : 4) }
    const line = forecastLine(text, font, !!bodyHeight)
    return <VStack alignment="leading" spacing={compactDual.gap} frame={{ height }}>
      {render({ ...five, compactDual })}
      {render({ ...week, compactDual })}
      <VStack spacing={0} alignment="leading" frame={{ height: lineHeight, maxWidth: "infinity", alignment: bodyHeight ? "bottomLeading" as any : "leading" as any }}
        padding={large ? FORECAST_INSET : undefined}>
        {line}
      </VStack>
    </VStack>
  }
  if (text) week.prediction = bodyHeight ? { text, height, medium: true } : { text, height }
  else if (bodyHeight) week.singleHeight = height
  return <VStack spacing={0} frame={{ height, alignment: "topLeading" as any }}>
    {render(week)}
  </VStack>
}

function forecastLine(text: string, font: number, medium = false) {
  return <Text font={font} monospacedDigit foregroundStyle={SUB} lineLimit={1} minScaleFactor={0.62}
    offset={medium ? { x: 0, y: CAPTION_BASELINE } : undefined} fixedSize={{ horizontal: false, vertical: true }}>{text}</Text>
}

// Keep the first row at the same top anchor as 5h. Share spare height on both sides of the bar.
function forecastStack(time: VirtualNode, bar: VirtualNode, prediction: NonNullable<Win["prediction"]>, font: number) {
  return <VStack alignment="leading" spacing={0} frame={{ height: prediction.height }}>
    {time}
    <Spacer minLength={MEDIUM_SCALE.gap} />
    {bar}
    <Spacer minLength={MEDIUM_SCALE.gap} />
    {forecastLine(prediction.text, font, prediction.medium)}
  </VStack>
}

type StatColumn = { label: string; today: string; month: string }
// Fixed reading order across periods. Equal flexible tracks keep the values in their own columns.
function PeriodStats({ columns, compact = false, tight = false }: { columns: StatColumn[]; compact?: boolean; tight?: boolean }) {
  const label = compact ? 8 : 9, value = compact ? 9 : 10.5
  const heading = compact ? SUB : "#BDE9E7", ink = compact ? FG : "#FFFFFF"
  return <HStack spacing={3} padding={compact ? 0 : tight ? { horizontal: 11, vertical: 5 } : 11} frame={{ maxWidth: "infinity" }}
    background={compact ? undefined : statsBackground()}>
    {[{ label: "", today: "今日", month: "本月" }, ...columns].map((c, i) => <VStack key={String(i)} alignment={i ? "trailing" : "leading"} spacing={4}
      frame={i ? { maxWidth: "infinity" } : { width: 23 }}>
      <Text font={label} foregroundStyle={heading} lineLimit={1} opacity={i ? 1 : 0}>{c.label || "日"}</Text>
      {[c.today, c.month].map((v,j) => <Text key={String(j)} font={i === 0 ? label : i === columns.length ? value - 1 : value} fontWeight="semibold" monospacedDigit
        lineLimit={1} minScaleFactor={0.58} foregroundStyle={ink}>{v}</Text>)}
    </VStack>)}
  </HStack>
}

// In the three-account grid both edges of the stats text were 8 px inside
// the adjacent text at 3×. Share that extra space across all three row gaps.
const STATS_EDGE = 8 / 3
const STATS_GAP = (1 + 6 + 1 + 2 * STATS_EDGE) / 3
function SmallStats({ data, medium = false, rowGap = STATS_GAP }: { data: UsageData; medium?: boolean; rowGap?: number }) {
  const columns = summaryColumns(data)
  if (!columns) return <Text font={7} foregroundStyle={SUB} lineLimit={2}>今日/本月统计未提供</Text>
  const width = medium ? (Widget.displaySize.width - 28) / 2 - 10 : Widget.displaySize.width - 28
  const scale = Math.min(1, Math.max(0.84, width / 145))
  const period = (key: "today" | "month") => <VStack spacing={rowGap}>
    <HStack spacing={4}>
      <Rectangle fill={key === "today" ? tide.high : SUB} frame={{ width: 2.5, height: 8 }} />
      <Text font={9} fontWeight="semibold" foregroundStyle={FG}>{key === "today" ? "今日" : "本月"}</Text>
      <Spacer minLength={1} />
      <Text font={10} fontWeight="bold" monospacedDigit foregroundStyle={FG} lineLimit={1} minScaleFactor={0.72}>{columns[5][key]}</Text>
    </HStack>
    <HStack spacing={4}>
      {columns.slice(2, 5).map(c => <HStack key={c.label} spacing={2}>
        <Text font={7 * scale} foregroundStyle={SUB} lineLimit={1} fixedSize={{ horizontal: true, vertical: false }}>{c.label}</Text>
        <Text font={8 * scale} fontWeight="semibold" monospacedDigit foregroundStyle={FG} lineLimit={1} minScaleFactor={0.6}>{c[key]}</Text>
      </HStack>)}
    </HStack>
  </VStack>
  return <VStack spacing={rowGap} frame={{ maxWidth: "infinity" }}>{period("today")}{period("month")}</VStack>
}

// ---------- 小号：上下两个账号，各自5h在上、7d在下 ----------
// The two equal halves have matching insets on opposite sides of the rule.
// Share each half's remaining space across the statistics or the quota rows.
function smallRegionLayout(height: number) {
  const half = (height - 1) / 2
  const inset = Math.min(5, Math.max(2, half - 52))
  const available = half - inset
  // Four statistics lines ≈42pt; title and two timer + bar pairs ≈41.5pt.
  return { half, inset, statsGap: Math.max(1, (available - 42) / 3), gap: Math.max(2, (available - 41.5) / 4) }
}
function Small({ data }: { data: UsageData }) {
  const accounts = data.accounts.slice(0, 2), single = accounts.length === 1
  return <GeometryReader>
    {(proxy: { size: { width: number; height: number } }) => {
      const { half, inset, statsGap, gap } = smallRegionLayout(proxy.size.height)
      const s: Scale = { title: 11, quotaFont: HOME_QUOTA_FONT, digits: 11, bar: 3, segs: 14, gap }
      const account = (acc: Account) => <VStack alignment="leading" spacing={acc.provider === "deepseek" ? 6 : gap}>
        <AccountTitle acc={acc} font={s.title} />
        {acc.provider === "workbuddy" ? <CreditsRows acc={acc} font={7} compact alignExpiryBottom /> : acc.provider === "deepseek" ? <BalanceRows acc={acc} font={8} /> : quadRows(acc, s, gap)}
      </VStack>
      return <VStack alignment="leading" spacing={0} frame={{ width: proxy.size.width, height: proxy.size.height }}>
        <VStack alignment="leading" spacing={0} padding={{ bottom: inset }}
          frame={{ height: half, maxWidth: "infinity", alignment: "topLeading" as any }}>
          {single ? <SmallStats data={data} rowGap={statsGap} /> : account(accounts[0])}
        </VStack>
        <Rectangle fill={DIVIDER} frame={{ maxWidth: "infinity", height: 1 }} />
        <VStack alignment="leading" spacing={0} padding={{ top: inset }}
          frame={{ height: half, maxWidth: "infinity", alignment: "topLeading" as any }}>
          {account(single ? accounts[0] : accounts[1])}
        </VStack>
      </VStack>
    }}
  </GeometryReader>
}

// ---------- 四宫格：每格一个账号，5小时在上、7d在下 ----------
type Scale = { title: number; quotaFont?: number; digits: number; bar: number; segs: number; gap: number }
const MEDIUM_SCALE: Scale = { title: 12, quotaFont: HOME_QUOTA_FONT, digits: 11, bar: 4, segs: 14, gap: 2 }

// Home widgets share one font per size; the rectangular accessory retains its own defaults.
function quadRows(acc: Account, s: Scale, gap: number, fixedDigits = false, bodyHeight?: number) {
  // Keep the quota region stable when a week is the only window.
  const rowHeight = Math.max(s.digits, 11) + s.gap + s.bar
  return quotaRows(acc, x => <QuadWindow {...x} s={s} fixedDigits={fixedDigits} />, rowHeight, gap, s, bodyHeight)
}
function QuadWindow({ provider, label, w, fmt, prediction, singleHeight, s, compactDual, muted = false, fixedDigits = false }: Win & { s: Scale; fixedDigits?: boolean }) {
  const font = s.quotaFont ?? 8
  const height = compactDual?.lineHeight ?? Math.max(11, s.digits)
  const digits = <Percent provider={provider} value={w.remainingPercent} height={height} font={s.quotaFont} muted={muted} />
  const time = <HStack alignment="bottom" spacing={0} frame={compactDual || s.quotaFont ? { height } : undefined}>
    <Text font={font} fontWeight="semibold" monospaced foregroundStyle={muted ? SUB : FG} lineLimit={1}>{label}</Text>
    <Text font={font} monospaced monospacedDigit foregroundStyle={SUB} lineLimit={1}>{` · ${fmt(w.resetsAt)}`}</Text>
    <Spacer minLength={s.quotaFont ? 1 : undefined} />
    {fixedDigits ? <HStack spacing={0} fixedSize={{ horizontal: true, vertical: false }}>{digits}</HStack> : digits}
  </HStack>
  const bar = <SegBar remaining={w.remainingPercent} count={s.segs} height={compactDual?.bar ?? s.bar} muted={muted} />
  if (prediction) return forecastStack(time, bar, prediction, font)
  if (singleHeight) return <VStack alignment="leading" spacing={0} frame={{ height: singleHeight }}>
    {time}<Spacer minLength={s.gap} />{bar}
  </VStack>
  return <VStack alignment="leading" spacing={compactDual?.gap ?? s.gap}>
    {time}
    {bar}
  </VStack>
}

// Every medium cell uses the same header and body, independent of provider or neighbours.
function Quad({ acc, bodyHeight }: { acc: Account; bodyHeight: number }) {
  const s = MEDIUM_SCALE
  return <VStack alignment="leading" spacing={3}
    frame={{ maxWidth: "infinity", height: MEDIUM_TITLE_HEIGHT + 3 + bodyHeight, alignment: "topLeading" as any }}>
    <VStack alignment="leading" spacing={0} frame={{ height: MEDIUM_TITLE_HEIGHT }}>
      <AccountTitle acc={acc} font={s.title} />
    </VStack>
    <VStack alignment="leading" spacing={0} frame={{ height: bodyHeight, maxWidth: "infinity", alignment: "topLeading" as any }}>
      {acc.provider === "workbuddy" ? <CreditsRows acc={acc} font={7} compact bodyHeight={bodyHeight} />
        : acc.provider === "deepseek" ? <BalanceRows acc={acc} font={8} bodyHeight={bodyHeight} />
        : quadRows(acc, s, 3, true, bodyHeight)}
    </VStack>
  </VStack>
}

// 十字分隔线画在底层，竖线贯穿整个高度、横线贯穿整个宽度
function QuadGrid({ accounts, statsData, layout }: { accounts: Account[]; statsData?: UsageData; layout: MediumLayout }) {
  const a = accounts.slice(0, 4)
  const { half, bodyHeight, pad } = layout
  const filled = !!statsData?.month && !!(statsData.today || statsData.statistics?.monthOnly)
  const statsBottom = filled ? pad - STATS_EDGE : pad
  const rowGap = STATS_GAP + (bodyHeight - 37) / 3
  const cell = (acc?: Account, top = false, left = false, statistics = false) =>
    <VStack
      padding={{ top: top ? 0 : pad, bottom: statistics ? statsBottom : top ? pad : 0, leading: left ? 0 : 10, trailing: left ? 10 : 0 }}
      frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: top ? "bottomLeading" as any : "topLeading" as any }}
    >
      {statistics && statsData ? <SmallStats data={statsData} medium rowGap={rowGap} />
        : <Quad acc={acc!} bodyHeight={bodyHeight} />}
    </VStack>
  return <ZStack frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
    <Rectangle fill={DIVIDER} frame={{ width: 1, maxHeight: "infinity" }} />
    <Rectangle fill={DIVIDER} frame={{ maxWidth: "infinity", height: 1 }} />
    <VStack spacing={0}>
      <HStack alignment="bottom" spacing={0} frame={{ height: half }}>{statsData ? cell(undefined, true, true, true) : cell(a[0], true, true)}{cell(a[statsData ? 0 : 1], true, false)}</HStack>
      <HStack alignment="top" spacing={0} frame={{ height: half }}>{cell(a[statsData ? 1 : 2], false, true)}{cell(a[statsData ? 2 : 3], false, false)}</HStack>
    </VStack>
  </ZStack>
}

// Shared source-wide Parrot six-column summary, not selected-account totals.
function summaryColumns(data: UsageData): StatColumn[] | null {
  if (!data.month || (!data.today && !data.statistics?.monthOnly)) return null
  const values = (m: NonNullable<UsageData["today"]>) => {
    return [fmtTokens(m.inputTokens), fmtTokens(m.outputTokens), fmtTokens(cacheTokens(m)),
      cacheRateText(m), fmtTokens(m.totalTokens), fmtUsd(m.costUsd)]
  }
  const today = data.today ? values(data.today) : Array(6).fill("--"), month = values(data.month)
  return ["输入", "输出", "缓存", "缓存率", "Token", "花费"].map((label, i) => ({ label, today: today[i], month: month[i] }))
}

const MEDIUM_TITLE_HEIGHT = 15
type MediumLayout = ReturnType<typeof mediumSummaryLayout>
function mediumSummaryLayout(height: number) {
  // Reserve the footer first. A text baseline may extend into the inset, never into another row.
  const contentHeight = Math.max(1, height - 38), half = contentHeight / 2
  const available = half - MEDIUM_TITLE_HEIGHT - 3
  const pad = Math.min(7, Math.max(2, available - 38))
  const bodyHeight = Math.min(41, Math.max(38, available - pad))
  return { contentHeight, half, pad, bodyHeight }
}
function MediumSummary({ data, layout }: { data: UsageData; layout: MediumLayout }) {
  const width = Widget.displaySize.width - 28
  const { contentHeight, half, pad, bodyHeight } = layout
  const split = data.accounts.length === 2
  const columns = summaryColumns(data)
  return <ZStack frame={{ width, height: contentHeight }}>
    {split ? <VStack spacing={0}>
      <Spacer frame={{ height: half }} />
      <Rectangle fill={DIVIDER} modifiers={modifiers().frame({ width: 1, height: half })} />
    </VStack> : null}
    <Rectangle fill={DIVIDER} modifiers={modifiers().frame({ height: 1 }).frame({ maxWidth: "infinity" })} />
    <VStack spacing={0}>
      <VStack alignment="leading" spacing={0}
        modifiers={modifiers().padding({ bottom: 4 }).frame({ height: half }).frame({ maxWidth: "infinity", alignment: "topLeading" })}>
        {columns ? <PeriodStats columns={columns} compact />
          : <Text font={7} foregroundStyle={SUB}>今日/本月统计未提供</Text>}
      </VStack>
      <HStack spacing={0} modifiers={modifiers().frame({ height: half }).frame({ maxWidth: "infinity" })}>
        {data.accounts.map((acc, i) => <VStack
          padding={{ top: pad, bottom: 0, leading: split && i === 1 ? 10 : 0, trailing: split && i === 0 ? 10 : 0 }}
          frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" as any }}>
          <Quad acc={acc} bodyHeight={bodyHeight} />
        </VStack>)}
      </HStack>
    </VStack>
  </ZStack>
}

// ---------- 中号：1–2 个账号上方为统计，3–4 个账号使用四宫格 ----------
function Medium({ data }: { data: UsageData }) {
  const layout = mediumSummaryLayout(Widget.displaySize.height)
  if (data.accounts.length <= 2) return <MediumSummary data={data} layout={layout} />
  return <QuadGrid accounts={data.accounts} layout={layout} statsData={data.accounts.length === 3 ? data : undefined} />
}

// ---------- 大号：顶部今日统计 + 从上到下四个账号 ----------
const LARGE_ROW_HEIGHT = 20
function LargeQuota({ provider, label, w, fmt, prediction, compactDual, muted = false }: Win) {
  return <VStack spacing={3} alignment="leading">
    <HStack spacing={COLUMN_GAP} frame={{ height: compactDual?.lineHeight ?? LARGE_ROW_HEIGHT, maxWidth: "infinity" }}>
      <HStack spacing={0} fixedSize={{ horizontal: false, vertical: true }} frame={{ width: TIME_WIDTH, alignment: "leading" as any }}>
        <Text font={LARGE_QUOTA_FONT} monospaced fontWeight="semibold" foregroundStyle={muted ? SUB : FG} lineLimit={1}>{label}</Text>
        <Text font={LARGE_QUOTA_FONT} monospaced monospacedDigit foregroundStyle={SUB} lineLimit={1} minScaleFactor={0.74}>{` · ${fmt(w.resetsAt)}`}</Text>
      </HStack>
      <LargeSegBar remaining={w.remainingPercent} muted={muted} />
      <HStack frame={{ width: PCT_WIDTH, alignment: "trailing" as any }}><Percent provider={provider} value={w.remainingPercent} height={compactDual?.lineHeight ?? 14} font={LARGE_QUOTA_FONT} muted={muted} /></HStack>
    </HStack>
    {prediction ? <VStack alignment="leading" padding={FORECAST_INSET} frame={{ height: LARGE_ROW_HEIGHT, maxWidth: "infinity", alignment: "leading" as any }}>
      {forecastLine(prediction.text, LARGE_QUOTA_FONT)}
    </VStack> : null}
  </VStack>
}

function Large({ data }: { data: UsageData }) {
  const columns = summaryColumns(data)
  const accounts = data.accounts.slice(0, 4)
  const credits = accounts.filter(a => a.provider === "workbuddy").length
  const compact = accounts.length === 4 && credits > 1
  const tight = accounts.length === 4 && Widget.displaySize.height < (credits ? 364 : 352)
  // Allocate slack after measuring actual content, including optional credit
  // status and wrapped balances. Each separator has the same space on both sides.
  const rows: VirtualNode[] = []
  accounts.forEach((acc, i) => {
    if (i) rows.push(<Rectangle fill={DIVIDER} frame={{ minHeight: 1, maxHeight: 1, maxWidth: "infinity" }} />)
    rows.push(
      <Spacer minLength={1} />,
      <VStack spacing={0} fixedSize={{ horizontal: false, vertical: true }}><AccountTitle acc={acc} font={12} /></VStack>,
      <Spacer minLength={1} frame={{ maxHeight: 5 }} />,
      <VStack alignment="leading" spacing={3} padding={acc.provider === "deepseek" ? { top: 3 } : undefined}
        fixedSize={{ horizontal: false, vertical: true }} frame={{ maxWidth: "infinity" }}>
        {acc.provider === "workbuddy" ? <CreditsRows acc={acc} compact fullWidth /> : acc.provider === "deepseek" ? <BalanceRows acc={acc} font={8} /> : quotaRows(acc, x => <LargeQuota {...x} />, LARGE_ROW_HEIGHT, 3)}
      </VStack>,
      <Spacer minLength={1} />,
    )
  })
  return <VStack alignment="leading" spacing={0}
    frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" as any }}>
    {columns ? <PeriodStats columns={columns} compact={compact} tight={tight} /> : <Text font={10} foregroundStyle={SUB}>今日/本月统计未提供</Text>}
    <VStack alignment="leading" spacing={0} frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>{rows}</VStack>
  </VStack>
}

// Normalize only account setup empty states; statistics and network errors keep their real text.
function accountEmptyText(error: string | null): string {
  return error === "未配置：请在 Scripting 中运行本脚本进行设置" || error === "Sub2API额度未配置" || error === "请在脚本中添加官方账号" || error === "未配置"
    ? "账号未配置" : error ?? "无数据"
}

function Message({ text }: { text: string }) {
  return <VStack spacing={6}>
    <Spacer />
    <Image systemName="exclamationmark.triangle" antialiased interpolation="high" font={20} foregroundStyle={ORANGE} />
    <Text font={11} multilineTextAlignment="center" foregroundStyle={SUB}>{text}</Text>
    <Spacer />
  </VStack>
}

// ---------- 锁屏 accessory：只显示排序/参数后的第一个账号 ----------
// No home-screen gradient, padding, dividers, statistics or footer; the system renders these in vibrant/tinted mode.
const isAccessory = (f: string) => f.startsWith("accessory")
function AccessoryRectangular({ acc }: { acc: Account }) {
  const s: Scale = { title: 11, digits: 11, bar: 3, segs: 14, gap: 2 }
  return <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "leading" as any }}>
    <AccountTitle acc={acc} font={s.title} />
    {acc.provider === "workbuddy" ? <CreditsRows acc={acc} font={7} compact /> : acc.provider === "deepseek" ? <BalanceRows acc={acc} font={8} compact /> : quadRows(acc, s, 2, true)}
  </VStack>
}
function AccessoryCircular({ acc }: { acc: Account }) {
  if (acc.provider === "workbuddy") return <VStack spacing={1}>
    <ProviderIcon provider="workbuddy" size={12} muted={isQuotaExhausted(acc)} />
    <Text font={12} fontWeight="semibold" monospacedDigit foregroundStyle={isQuotaExhausted(acc) ? SUB : undefined} lineLimit={2} minScaleFactor={0.6}>
      {acc.credits?.reliable ? `${fmtWorkBuddyNumber(acc.credits.remaining)} 积分` : "未提供"}
    </Text>
    <Text font={7} lineLimit={1} minScaleFactor={0.65}>{acc.credits?.error ? acc.credits.reliable ? "此前积分" : "积分未知" : workBuddyTitle(acc)}</Text>
  </VStack>
  if (acc.provider === "deepseek") return <VStack spacing={1}><Text font={9}>DeepSeek</Text><Text font={11} monospacedDigit lineLimit={3} minScaleFactor={0.6}>{acc.balance?.money.map(m => `账户余额 ${fmtDeepSeekMoney(m.currency, m.total)}`).join(" · ") || "未提供"}</Text><Text font={7}>{acc.balance?.error ? "读取失败" : acc.balance?.available === false ? "不可用" : "余额"}</Text></VStack>
  const weekly = isWeeklyOnly(acc)
  const v = (weekly ? acc.sevenDay : acc.fiveHour).remainingPercent
  return <Gauge value={v == null ? 0 : Math.max(0, Math.min(100, v)) / 100} min={0} max={1}
    gaugeStyle="accessoryCircularCapacity" foregroundStyle={isQuotaExhausted(acc) ? SUB : undefined}
    label={<Text font={9}>{acc.quotaStale ? (acc.quotaAt ? "缓存" : "失败") : weekly ? "7d" : "5h"}</Text>}
    currentValueLabel={<VStack spacing={1}>
      <ProviderIcon provider={acc.provider} size={11} muted={isQuotaExhausted(acc)} />
      <Text font={11} fontWeight="semibold" monospacedDigit>{fmtPct(v, acc.provider)}</Text>
    </VStack>} />
}
function AccessoryInline({ acc }: { acc: Account }) {
  if (acc.provider === "workbuddy") return <Text lineLimit={1} foregroundStyle={isQuotaExhausted(acc) ? SUB : undefined}>{`${workBuddyTitle(acc)} 剩余积分 ${acc.credits?.reliable ? fmtWorkBuddyNumber(acc.credits.remaining) : "未提供"}${acc.credits?.error ? acc.credits.reliable ? " 此前快照" : " 读取失败" : ""}`}</Text>
  if (acc.provider === "deepseek") return <Text lineLimit={1}>{`DeepSeek ${acc.balance?.money.map(m => `账户余额 ${fmtDeepSeekMoney(m.currency, m.total)}`).join(" · ") || "余额未提供"}${acc.balance?.available === false ? " 不可用" : ""}${acc.balance?.error ? " 读取失败" : ""}`}</Text>
  const quota = isWeeklyOnly(acc) ? `7d ${fmtPct(acc.sevenDay.remainingPercent, acc.provider)}`
    : `5h ${fmtPct(acc.fiveHour.remainingPercent, acc.provider)} · 周 ${fmtPct(acc.sevenDay.remainingPercent, acc.provider)}`
  return <Text lineLimit={1} fontWeight="medium" monospacedDigit foregroundStyle={isQuotaExhausted(acc) ? SUB : undefined}>{`${acc.quotaStale ? staleQuotaLabel(acc) + " · " : ""}${providerName(acc)} · ${quota}`}</Text>
}
function AccessoryRoot({ data, error, family }: { data: UsageData | null; error: string | null; family: string }) {
  const acc = data ? widgetAccounts(data.accounts, Widget.parameter ?? "")[0] : undefined
  if (!acc) return <Text font={11} lineLimit={2} multilineTextAlignment="center">
    {!data ? accountEmptyText(error) : data.accounts.length ? "请检查小组件参数" : "账号未配置"}
  </Text>
  if (acc.provider === "opencode" && !acc.openCode?.monthly && family !== "accessoryRectangular")
    return <Text font={10} lineLimit={2} minScaleFactor={0.65}>{acc.openCode ? "OpenCode · 未提供 Go 额度" : "OpenCode · 额度未知"}</Text>
  if (family === "accessoryCircular") return <AccessoryCircular acc={acc} />
  if (family === "accessoryInline") return <AccessoryInline acc={acc} />
  return <AccessoryRectangular acc={acc} />
}

function Root({ data, error }: { data: UsageData | null; error: string | null }) {
  if (data) data = { ...data, accounts: visibleAccounts(data.accounts) }
  if (isAccessory(String(Widget.family ?? ""))) return <AccessoryRoot data={data} error={error} family={String(Widget.family)} />
  let body: VirtualNode
  let largeCredits = false, footer = data ? 14 : 0
  if (!data) body = <Message text={accountEmptyText(error)} />
  else if (data.accounts.length === 0) body = <Message text="账号未配置" />
  else {
    const selected = widgetAccounts(data.accounts, Widget.parameter ?? "")
    const sorted = { ...data, accounts: selected }
    const f = Widget.family
    largeCredits = (f === "systemLarge" || f === "systemExtraLarge") && selected.slice(0, 4).some(acc => acc.provider === "workbuddy")
    if (!selected.length) body = <Message text="请按脚本账号列表检查小组件参数中的账号序号" />
    else if (f === "systemSmall") {
      footer = 6 // refresh glyphs sit 6pt below the body anchor
      body = <Small data={sorted} />
    }
    else if (f === "systemLarge" || f === "systemExtraLarge") {
      // 12pt refresh glyphs are offset down 6pt. Keep 2pt clear, plus the
      // list's last flexible spacer, in both the quota and credit layouts.
      footer = 8
      body = <Large data={sorted} />
    }
    else body = <Medium data={sorted} />
  }
  return <ZStack
    padding={{ horizontal: 14, vertical: 12 }}
    frame={{ maxWidth: "infinity", maxHeight: "infinity" }}
    widgetBackground={BG}
  >
    {largeCredits ? <VStack alignment="leading" spacing={0}
      frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" as any }}>
      <VStack alignment="leading" spacing={0}
        frame={{ height: Math.max(1, Widget.displaySize.height - 24 - footer), maxWidth: "infinity", alignment: "topLeading" as any }}>{body}</VStack>
      <Spacer />
    </VStack> : <ZStack padding={{ bottom: footer }} frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>{body}</ZStack>}
    {data ? <VStack frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
      <Spacer />
      <HStack offset={{ x: 3, y: 6 }}><Spacer /><RefreshTime data={data} /></HStack>
    </VStack> : null}
  </ZStack>
}

// Conservative pre-view budget, not a claimed iOS deadline. Timers cannot preempt synchronous JS/native stalls.
const WIDGET_LOAD_BUDGET_MS = 8000
async function run() {
  let timer: ReturnType<typeof setTimeout> | undefined
  let r: LoadResult
  let fallback = false
  try {
    // Install before invoking any cache/config/network initialization; catch synchronous failures too.
    let expired = false
    const deadline = new Promise<null>(resolve => { timer = setTimeout(() => {
      expired = true
      resolve(null)
    }, WIDGET_LOAD_BUDGET_MS) })
    const local = cachedLocalWidgetProjection()
    if (local) r = local // Synchronous projection: no suspension before presentation.
    else {
      const source = getSource(), current = widgetReadGuard(source)
      const readFresh = async () => {
        const result = await loadUsage()
        if (!expired && current() && result.data) {
          const positions = Widget.family === "accessoryCircular" || Widget.family === "accessoryInline" ? null : forecastPositions(result.data)
          await refreshWidgetForecasts(result, source, positions, () => !expired && current()).catch(() => {})
        }
        return result
      }
      const result = await Promise.race([readFresh(), deadline])
      // A separate execution can delete a login or replace a row without touching
      // our counters. Reproject committed data after the last await; a cache miss
      // must never fall back to the old object, even for the same source name.
      fallback = result == null
      if (!result || !current()) r = cachedWidgetUsage()
      else if (!result.data) r = result
      else {
        r = cachedWidgetUsage()
        if (r.data) {
          const ids = new Set(result.data.accounts.map(a => a.id))
          if (ids.size === r.data.accounts.length && r.data.accounts.every(a => ids.has(a.id))) r.error = result.error
          if (result.data.statistics && r.data.statistics?.fetchedAt === result.data.statistics.fetchedAt)
            r.data.statistics = result.data.statistics
        }
      }
    }
  } catch {
    fallback = true
    try { r = cachedWidgetUsage() }
    catch { r = { data: null, stale: false, error: null } }
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
  let minutes = 60
  try { minutes = getRefreshMinutes() } catch { /* storage unavailable: keep the existing default */ }
  const view = fallback && !r.data
    ? <Text font={11} lineLimit={3} multilineTextAlignment="center">暂时无法读取用量，请打开脚本刷新</Text>
    : <Root data={r.data} error={r.error} />
  // Only this path submits a view. Do not schedule another present or depend on JS surviving it.
  Widget.present(view, {
    reloadPolicy: { policy: "after", date: new Date(Date.now() + minutes * 60 * 1000) },
  })
}

// App banner, cropped to 720×150 with highlights softened for the small statistics text.
const STATS_NEURAL_PNG = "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"

run()
