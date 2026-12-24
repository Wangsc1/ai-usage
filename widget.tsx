import { Button, Gauge, HStack, VStack, ZStack, Text, Spacer, Image, SVG, RoundedRectangle, Rectangle, GeometryReader, Widget, VirtualNode, modifiers } from "scripting"
import { staleQuotaLabel, cacheTokens, cacheRateText, tide, quotaTone, accountPlan, isWeeklyOnly, quotaForecast, forecastText, visibleAccounts, cachedLocalWidgetProjection, cachedWidgetUsage, loadUsage, getSource, refreshWidgetForecasts, LoadResult, Account, QuotaWindow, UsageData, fmtPct, fmtReset, fmtResetDays, fmtTime, fmtTokens, fmtUsd, widgetAccounts, getRefreshMinutes, getWidgetName, fmtDeepSeekMoney, fmtWorkBuddyNumber, fmtWorkBuddyCheckin, workBuddyBrandImage, antigravityBrandImage, CLAUDE_PATH, OPENAI_PATH, iconSvg, CLAUDE_SVG, OPENAI_SVG, DEEPSEEK_SVG } from "./api"

import { RefreshUsageIntent } from "./app_intents"

// ---------- 配色（浅色 / 深色自动切换） ----------
type DC = { light: string; dark: string }
const C = (light: string, dark: string): DC => ({ light, dark })

// 纯白 / G53 墨炭黑
const BG = {
  light: { gradient: [{ color: "#FFFFFF", location: 0 }, { color: "#FFFFFF", location: 1 }], startPoint: { x: 0, y: 0 }, endPoint: { x: 1, y: 1 } },
  dark: { gradient: [{ color: "#313131", location: 0 }, { color: "#0C0C0C", location: 1 }], startPoint: { x: 0, y: 0 }, endPoint: { x: 1, y: 1 } },
} as any
const FG = tide.ink, SUB = tide.secondary, SEG_OFF = tide.track, DIVIDER = tide.rule
const ORANGE = tide.low, RED = C("#C3383E", "#FF7979")
const levelColor = quotaTone
// Large statistics only. Decode the pre-rendered wave once, not the 1080×420
// gradient, clip path and 24 vector curves inside the widget extension.
let statsWave: UIImage | null | undefined
function statsBackground() {
  if (statsWave === undefined) {
    try { statsWave = UIImage.fromBase64String(STATS_WAVE_PNG) ?? null }
    catch { statsWave = null }
  }
  return statsWave ? <Image image={statsWave} resizable renderingMode="original" />
    : <RoundedRectangle cornerRadius={10} fill="#104F50" />
}

function Percent({ value, height, muted = false }: { value: number | null; height: number; muted?: boolean }) {
  return <Text font={height + 1} fontWeight="bold" monospacedDigit foregroundStyle={muted ? SUB : levelColor(value)}
    frame={{ height }} lineLimit={1} minScaleFactor={0.78}>{fmtPct(value)}</Text>
}

// ---------- 分段进度条（剩余额度） ----------
function SegBar({ remaining, count, height, fixedHeight = false, muted = false }: { remaining: number | null; count: number; height: number; fixedHeight?: boolean; muted?: boolean }) {
  const lit = remaining == null ? 0 : Math.round((Math.max(0, Math.min(100, remaining)) / 100) * count)
  const head = levelColor(remaining)
  const segs: VirtualNode[] = []
  for (let i = 0; i < count; i++) {
    const color = i < lit ? (muted ? SUB : head) : SEG_OFF
    segs.push(<RoundedRectangle fill={color} cornerRadius={height * 0.3}
      frame={fixedHeight ? { maxWidth: "infinity", minHeight: height, maxHeight: height } : { maxWidth: "infinity", height }} />)
  }
  return <HStack spacing={height * 0.45}>{segs}</HStack>
}

// A large row reserves 100pt for the timer, 35pt for the readout and two 6pt gaps.
const TIME_WIDTH = 100, PCT_WIDTH = 35, COLUMN_GAP = 6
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
  if (provider === "antigravity") return <Image image={antigravityBrandImage(muted)} renderingMode="original" resizable frame={{ width: size, height: size }} />
  if (provider === "workbuddy") return <Image image={workBuddyBrandImage(muted)} renderingMode="original" resizable frame={{ width: size, height: size }} />
  if (provider === "deepseek") return <SVG code={DEEPSEEK_SVG} resizable frame={{ width: size, height: size }} />
  if (provider === "claude") return <SVG code={muted ? graySvg(CLAUDE_PATH) : CLAUDE_SVG} resizable frame={{ width: size, height: size }} />
  if (provider === "openai" || provider === "codex") return <SVG code={muted ? graySvg(OPENAI_PATH) : OPENAI_SVG} resizable frame={{ width: size, height: size }} />
  return <Image systemName="sparkle" font={size * 0.85} foregroundStyle={muted ? SUB : FG} frame={{ width: size, height: size }} />
}

function shortName(acc: Account) {
  return getWidgetName(acc.id) || accountPlan(acc) || acc.name.replace(/@.*$/, "")
}

function providerName(p: string) {
  return p === "antigravity" ? "Antigravity" : p === "workbuddy" ? "WorkBuddy" : p === "claude" ? "Claude" : p === "openai" || p === "codex" ? "Codex" : p === "deepseek" ? "DeepSeek" : p
}

export function isQuotaExhausted(acc: Account): boolean {
  if (acc.provider === "workbuddy") return acc.credits?.reliable === true && acc.credits?.remaining === 0
  return [acc.fiveHour.remainingPercent, acc.sevenDay.remainingPercent].some(v => typeof v === "number" && Number.isFinite(v) && v === 0)
}

// DeepSeek balances are money, never rolling quota percentages or fabricated subscription limits.
function BalanceRows({ acc, font = 9, compact = false }: { acc: Account; font?: number; compact?: boolean }) {
  const b = acc.balance
  const main = b?.money.map(m => `账户余额 ${fmtDeepSeekMoney(m.currency, m.total)}`).join(" · ") || "余额未提供"
  const detail = b?.money.map(m => b.auth === "网页Token" ? `7日 ${fmtDeepSeekMoney(m.currency, m.weekCost)}` : `充值 ${fmtDeepSeekMoney(m.currency, m.toppedUp)} 赠送 ${fmtDeepSeekMoney(m.currency, m.granted)}`).join(" · ") || "明细未提供"
  const status = `${b?.available === false ? "不可用" : b?.available == null ? "状态未提供" : ""}${b?.error ? " 读取失败/可重试" : ""}`.trim()
  return <VStack alignment="leading" spacing={compact ? 3 : 6}>
    <Text font={font + 3} fontWeight="semibold" monospacedDigit foregroundStyle={FG} lineLimit={2} minScaleFactor={0.65}>{main}</Text>
    <Text font={font} foregroundStyle={SUB} lineLimit={1} minScaleFactor={0.65}>{detail}</Text>
    {status ? <Text font={font - 1} foregroundStyle={b?.error ? RED : SUB} lineLimit={1} minScaleFactor={0.65}>{status}</Text> : null}
  </VStack>
}

// Credits retain their own observation time and expiry; never label package expiry as quota reset.
function CreditsRows({ acc, font = 8, compact = false, fullWidth = false, alignExpiryBottom = false }: { acc: Account; font?: number; compact?: boolean; fullWidth?: boolean; alignExpiryBottom?: boolean }) {
  const c = acc.credits, muted = isQuotaExhausted(acc)
  const amount = (n: number | null | undefined) => c?.reliable && typeof n === "number" && Number.isFinite(n) && n >= 0 ? n.toFixed(2) : "未提供"
  const remaining = amount(c?.remaining), capacity = amount(c?.capacity)
  const usedPct = c?.reliable && typeof c.used === "number" && Number.isFinite(c.used) && c.used >= 0 && typeof c.capacity === "number" && Number.isFinite(c.capacity) && c.capacity > 0 ? (c.used / c.capacity * 100).toFixed(2) + "%" : "未提供"
  const packages = (c?.packages ?? []).filter(p => p.expiresAt && Date.parse(p.expiresAt) > Date.now() && p.remaining != null && p.remaining > 0).sort((a,b) => a.expiresAt!.localeCompare(b.expiresAt!))
  const expiry = packages[0]
  const stamp = (iso: string) => new Date(Date.parse(iso) + 8 * 3600000).toISOString().slice(2,16).replace("T", " ")
  const status = c?.error?.includes("重新登录") ? "登录失效/请重新登录" : c?.error ? c.reliable ? "读取失败/此前快照" : "读取失败/积分未知" : c?.reliable ? "" : c?.status === "partial" ? "积分明细不完整" : "积分未可靠提供"
  const checkin = fmtWorkBuddyCheckin(c?.checkin)
  const expiryAmount = expiry && typeof expiry.remaining === "number" && Number.isFinite(expiry.remaining) && expiry.remaining >= 0 ? expiry.remaining.toFixed(2) : "未提供"
  return <VStack alignment="leading" spacing={compact ? 3 : 6}
    frame={fullWidth ? { maxWidth: "infinity", alignment: "leading" as any } : undefined}>
    <Text font={font + 3} fontWeight="semibold" monospacedDigit foregroundStyle={muted ? SUB : FG} lineLimit={1} minScaleFactor={0.65}>{`账户: 个人 · 中国区 | ${checkin}`}</Text>
    <Text font={font + 3} fontWeight="semibold" monospacedDigit foregroundStyle={muted ? SUB : FG} lineLimit={1} minScaleFactor={0.65}
      offset={alignExpiryBottom ? { x: 0, y: 1 } : undefined}>{`积分：已用 ${usedPct}（${capacity}/${remaining}）`}</Text>
    <Text font={font + 3} fontWeight="semibold" monospacedDigit foregroundStyle={SUB} lineLimit={1} minScaleFactor={0.65}
      offset={alignExpiryBottom ? { x: 0, y: 2 } : undefined}>{expiry ? `${expiryAmount}积分 到期 ${stamp(expiry.expiresAt!)}${packages.length > 1 ? ` 等${packages.length}包` : ""}` : "有效期未提供"}</Text>
    {status ? <Text font={font - 1} foregroundStyle={c?.error ? RED : SUB} lineLimit={1} minScaleFactor={0.6}>{status}</Text> : null}
  </VStack>
}

function AccountTitle({ acc, font }: { acc: Account; font: number }) {
  const showReset = typeof acc.resetCredits === "number" && Number.isFinite(acc.resetCredits) && acc.resetCredits > 0
  // Same full-width container as the quota rows: trailing reset text aligns to the percentage right edge.
  // Only the two text labels share a baseline. Keep the icon and trailing items centered.
  return <HStack spacing={5}
    frame={showReset ? { maxWidth: "infinity" } : undefined}>
    <ProviderIcon provider={acc.provider} size={font + 1} muted={isQuotaExhausted(acc)} />
    <HStack alignment="firstTextBaseline" spacing={5}>
      <Text font={font} fontWeight="semibold" foregroundStyle={isQuotaExhausted(acc) ? SUB : FG} lineLimit={1}>{providerName(acc.provider)}</Text>
      <Text font={font - 3} foregroundStyle={SUB} minScaleFactor={0.68} lineLimit={1}>{shortName(acc)}</Text>
      {acc.quotaStale ? <Text font={font - 4} foregroundStyle={ORANGE} lineLimit={1} minScaleFactor={0.7}>{staleQuotaLabel(acc)}</Text> : null}
    </HStack>
    {acc.enabled && !acc.available ? <Text font={font - 3} foregroundStyle={RED}>不可用</Text> : null}
    {showReset ? <Spacer /> : null}
    {showReset ? <HStack spacing={2} fixedSize={{ horizontal: true, vertical: true }}>
      <Image systemName="ticket" font={font - 2} foregroundStyle={tide.accent} />
      <Text font={font - 3} fontWeight="semibold" monospacedDigit foregroundStyle={tide.accent} lineLimit={1}
        accessibilityLabel={`重置卡 ${acc.resetCredits} 张`}>{String(acc.resetCredits)}</Text>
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
      <Image systemName="arrow.triangle.2.circlepath" font={9} foregroundStyle={SUB} frame={{ width: 12, height: 12 }} />
      <Text font={9} monospacedDigit foregroundStyle={SUB}>{fmtTime(data.fetchedAt)}</Text>
    </HStack>
  </Button>
}

const DUAL_LINE = 9
// At 3× the last statistics digits end 5 pixels below the compact forecast.
const FORECAST_BASELINE = 5 / 3
type Win = { compactDual?: { bar: number; gap: number }; muted?: boolean; label: string; w: QuotaWindow; fmt: (iso: string | null) => string; prediction?: { text: string; height: number } }
// Reserve the same two-window height even when the week has no forecast. Keep the title fixed.
function quotaRows(a: Account, render: (w: Win) => VirtualNode, rowHeight: number, gap: number, stackedBar = 0, alignForecast = false, extra = 0) {
  const muted = isQuotaExhausted(a)
  const week: Win = { label: "7d", w: a.sevenDay, muted, fmt: fmtResetDays }
  const height = 2 * rowHeight + gap
  const forecast = quotaForecast(a)
  if (!isWeeklyOnly(a)) {
    const five: Win = { label: "5h", w: a.fiveHour, muted, fmt: fmtReset }
    if (!forecast) return [render(five), render(week)]
    // Reuse the two-window slot. Compact rows have the same gap within and
    // between windows, including both sides of the weekly progress bar.
    // Large uses inline bars; smaller sizes stack two bars between three text lines.
    const large = stackedBar === 0
    const bar = large ? 0 : stackedBar - 1
    const expanded = height + extra
    const compactDual = { bar, gap: (expanded - 3 * DUAL_LINE - 2 * bar) / (large ? 2 : 4) }
    const line = forecastLine(forecastText(forecast), large ? 8.5 : QUOTA_TEXT_FONT)
    const rows = <VStack alignment="leading" spacing={compactDual.gap} frame={{ height: expanded }}>
      {render({ ...five, compactDual })}
      {render({ ...week, compactDual })}
      <VStack spacing={0} alignment="leading" frame={{ height: DUAL_LINE, maxWidth: "infinity", alignment: "leading" as any }}
        padding={large ? { leading: TIME_WIDTH + COLUMN_GAP, trailing: PCT_WIDTH + COLUMN_GAP } : undefined}>
        {line}
      </VStack>
    </VStack>
    // Keep the original measured slot and top anchor. Only the bottom row
    // can draw into the clear space above the refresh label.
    return extra ? <VStack spacing={0} frame={{ height, alignment: "topLeading" as any }}>{rows}</VStack> : rows
  }
  // The top-right forecast shares the month baseline; lower slots share the same extension.
  if (forecast) week.prediction = { text: forecastText(forecast), height: height + extra + (alignForecast ? FORECAST_BASELINE : 0) }
  return <VStack spacing={0} frame={{ height, alignment: "topLeading" as any }}>
    {render(week)}
  </VStack>
}

function forecastLine(text: string, font: number) {
  return <Text font={font} monospacedDigit foregroundStyle={SUB} lineLimit={1} minScaleFactor={0.62}
    fixedSize={{ horizontal: false, vertical: true }}>{text}</Text>
}

// Keep the first row at the same top anchor as 5h. Share spare height on both sides of the bar.
function forecastStack(time: VirtualNode, bar: VirtualNode, prediction: NonNullable<Win["prediction"]>, font: number) {
  return <VStack alignment="leading" spacing={0} frame={{ height: prediction.height }}>
    {time}
    <Spacer minLength={MEDIUM_SCALE.gap} />
    {bar}
    <Spacer minLength={MEDIUM_SCALE.gap} />
    {forecastLine(prediction.text, font)}
  </VStack>
}

type StatColumn = { label: string; today: string; month: string }
// Fixed reading order across periods. Equal flexible tracks keep the values in their own columns.
function PeriodStats({ columns, compact = false }: { columns: StatColumn[]; compact?: boolean }) {
  const label = compact ? 8 : 9, value = compact ? 9 : 10.5
  const heading = compact ? SUB : "#BDE9E7", ink = compact ? FG : "#FFFFFF"
  return <HStack spacing={3} padding={compact ? 0 : 11} frame={{ maxWidth: "infinity" }}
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
  const period = (key: "today" | "month") => <VStack spacing={medium ? rowGap : 1}>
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
  return <VStack spacing={medium ? rowGap : 6} frame={{ maxWidth: "infinity" }}>{period("today")}{period("month")}</VStack>
}

// ---------- 小号：上下两个账号，各自5h在上、7d在下 ----------
// Shared single/double geometry: 1.7.13 moved up 3pt, 1.7.14 another 2pt; lower account retains its 4pt inset.
function smallRegionLayout(height: number) {
  const dividerY = Math.max(74, Math.min(height * 0.56, height - 57)) - 5
  return { dividerY, lowerY: dividerY + 1 + 4, lowerHeight: height - dividerY - 1, fits: height >= 131 }
}
function Small({ data }: { data: UsageData }) {
  const s: Scale = { title: 11, label: 8, digits: 11, bar: 3, segs: 14, gap: 1 }
  const accounts = data.accounts.slice(0, 2), single = accounts.length === 1
  const account = (acc: Account) => <VStack alignment="leading" spacing={acc.provider === "deepseek" ? 6 : 3}>
    <AccountTitle acc={acc} font={s.title} />
    {acc.provider === "workbuddy" ? <CreditsRows acc={acc} font={7} compact alignExpiryBottom /> : acc.provider === "deepseek" ? <BalanceRows acc={acc} font={8} /> : quadRows(acc, s, 3)}
  </VStack>
  return <GeometryReader>
    {(proxy: { size: { width: number; height: number } }) => {
      const region = smallRegionLayout(proxy.size.height)
      return <VStack alignment="leading" spacing={0} frame={{ width: proxy.size.width, height: proxy.size.height }}>
        <VStack alignment="leading" spacing={0}
          frame={{ height: region.dividerY, maxWidth: "infinity", alignment: "topLeading" as any }}>
          {single ? <SmallStats data={data} /> : account(accounts[0])}
        </VStack>
        <Rectangle fill={DIVIDER} frame={{ maxWidth: "infinity", height: 1 }} />
        <VStack alignment="leading" spacing={0} padding={{ top: 4 }}
          frame={{ height: region.lowerHeight, maxWidth: "infinity", alignment: "topLeading" as any }}>
          {account(single ? accounts[0] : accounts[1])}
        </VStack>
      </VStack>
    }}
  </GeometryReader>
}

// ---------- 四宫格：每格一个账号，5小时在上、7d在下 ----------
type Scale = { title: number; label: number; digits: number; bar: number; segs: number; gap: number }
const MEDIUM_SCALE: Scale = { title: 12, label: 9, digits: 11, bar: 4, segs: 14, gap: 2 }

// "5h/7d" label and countdown use the Small two-account baseline in Small and Medium:
// 8pt monospaced text, zero layout gap; the separator supplies exactly one space on either side.
const QUOTA_TEXT_FONT = 8
function quadRows(acc: Account, s: Scale, gap: number, fixedDigits = false, alignForecast = false, extra = 0) {
  // Keep the quota region stable when a week is the only window.
  const rowHeight = Math.max(s.digits, 11) + MEDIUM_SCALE.gap + s.bar
  return quotaRows(acc, x => <QuadWindow {...x} s={s} fixedDigits={fixedDigits} />, rowHeight, gap, s.bar, alignForecast, extra)
}
function QuadWindow({ label, w, fmt, prediction, s, compactDual, muted = false, fixedDigits = false }: Win & { s: Scale; fixedDigits?: boolean }) {
  const digits = <Percent value={w.remainingPercent} height={compactDual ? DUAL_LINE : Math.max(11, s.digits)} muted={muted} />
  const time = <HStack alignment="bottom" spacing={0} frame={compactDual ? { height: DUAL_LINE } : undefined}>
    <Text font={QUOTA_TEXT_FONT} fontWeight="semibold" monospaced foregroundStyle={muted ? SUB : FG} lineLimit={1}>{label}</Text>
    <Text font={QUOTA_TEXT_FONT} monospaced monospacedDigit foregroundStyle={SUB} lineLimit={1}>{` · ${fmt(w.resetsAt)}`}</Text>
    <Spacer />
    {fixedDigits ? <HStack spacing={0} fixedSize={{ horizontal: true, vertical: false }}>{digits}</HStack> : digits}
  </HStack>
  const bar = <SegBar remaining={w.remainingPercent} count={s.segs} height={compactDual?.bar ?? s.bar} muted={muted} />
  if (prediction) return forecastStack(time, bar, prediction, QUOTA_TEXT_FONT)
  return <VStack alignment="leading" spacing={compactDual?.gap ?? MEDIUM_SCALE.gap}>
    {time}
    {bar}
  </VStack>
}

function Quad({ acc, s, fixedDigits = false, intrinsic = false, alignForecast = false, alignCreditsBottom = false, lower = false, share = 0 }: { acc?: Account; s: Scale; fixedDigits?: boolean; intrinsic?: boolean; alignForecast?: boolean; alignCreditsBottom?: boolean; lower?: boolean; share?: number }) {
  if (!acc) return <VStack frame={{ maxWidth: "infinity", maxHeight: "infinity" }}><Spacer /></VStack>
  const gap = s.gap + (acc.provider === "deepseek" ? 4 : 1)
  const extra = lower ? mediumSummaryLayout(Widget.displaySize.height).forecastExtra : 0
  return <VStack alignment="leading" spacing={gap}
    fixedSize={intrinsic ? { horizontal: false, vertical: true } : undefined}
    frame={intrinsic ? { maxWidth: "infinity", alignment: "leading" as any } : { maxWidth: "infinity", maxHeight: "infinity", alignment: "leading" as any }}>
    <AccountTitle acc={acc} font={s.title} />
    {acc.provider === "workbuddy" ? <CreditsRows acc={acc} font={7} compact alignExpiryBottom={alignCreditsBottom} /> : acc.provider === "deepseek" ? <BalanceRows acc={acc} font={8} /> : quadRows(acc, s, gap + share, fixedDigits, alignForecast, extra)}
  </VStack>
}

// 十字分隔线画在底层，竖线贯穿整个高度、横线贯穿整个宽度
function QuadGrid({ accounts, s, fixedDigits = false, statsData, share }: { accounts: Account[]; s: Scale; fixedDigits?: boolean; statsData?: UsageData; share: number }) {
  const a = accounts.slice(0, 4)
  const pad = s.gap * 2 + 3
  // The left column keeps its top anchor. Match its bottom to the dual
  // forecast by adjusting the three stats gaps, not the four quota gaps.
  const filled = !!statsData?.today && !!statsData.month
  const correction = filled && hasDualForecast(a[0]) ? FORECAST_BASELINE : 0
  const statsBottom = filled ? pad - STATS_EDGE + correction : pad
  const rowGap = STATS_GAP + (share - correction) / 3
  const cell = (acc?: Account, top = false, left = false, statistics = false) =>
    <VStack
      padding={{ top: top ? 0 : pad, bottom: statistics ? statsBottom : top ? pad : 0, leading: left ? 0 : 10, trailing: left ? 10 : 0 }}
      frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: statsData && top ? "bottomLeading" as any : "topLeading" as any }}
    >
      {statistics && statsData ? <SmallStats data={statsData} medium rowGap={rowGap} />
        : <Quad acc={acc} s={s} fixedDigits={fixedDigits} intrinsic={!!statsData && top} alignForecast={filled && top}
            alignCreditsBottom share={share} lower={!share && !top} />}
    </VStack>
  return <ZStack frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>
    <Rectangle fill={DIVIDER} frame={{ width: 1, maxHeight: "infinity" }} />
    <Rectangle fill={DIVIDER} frame={{ maxWidth: "infinity", height: 1 }} />
    <VStack spacing={0}>
      <HStack alignment={statsData ? "bottom" : undefined} spacing={0}>{statsData ? cell(undefined, true, true, true) : cell(a[0], true, true)}{cell(a[statsData ? 0 : 1], true, false)}</HStack>
      <HStack spacing={0}>{cell(a[statsData ? 1 : 2], false, true)}{cell(a[statsData ? 2 : 3], false, false)}</HStack>
    </VStack>
  </ZStack>
}

// Shared source-wide Parrot six-column summary, not selected-account totals.
function summaryColumns(data: UsageData): StatColumn[] | null {
  if (!data.today || !data.month) return null
  const values = (m: NonNullable<UsageData["today"]>) => {
    return [fmtTokens(m.inputTokens), fmtTokens(m.outputTokens), fmtTokens(cacheTokens(m)),
      cacheRateText(m), fmtTokens(m.totalTokens), fmtUsd(m.costUsd)]
  }
  const today = values(data.today), month = values(data.month)
  return ["输入", "输出", "缓存", "缓存率", "Token", "花费"].map((label, i) => ({ label, today: today[i], month: month[i] }))
}

function mediumSummaryLayout(height: number) {
  // Root vertical padding 12×2 + refresh reservation 14; divider remains halfway.
  const contentHeight = Math.max(1, height - 38), half = contentHeight / 2
  // 164pt medium: 63pt per half, up to 2pt more per gap. Reclaim less
  // on shorter displays so the last line stays clear of the footer.
  const forecastExtra = Math.max(0, Math.min(8, half - 55))
  return { contentHeight, half, forecastExtra }
}
function MediumSummary({ data }: { data: UsageData }) {
  const width = Widget.displaySize.width - 28
  const { contentHeight, half } = mediumSummaryLayout(Widget.displaySize.height)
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
          padding={{ top: 7, bottom: 0, leading: split && i === 1 ? 10 : 0, trailing: split && i === 0 ? 10 : 0 }}
          frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" as any }}>
          <Quad acc={acc} s={MEDIUM_SCALE} fixedDigits alignCreditsBottom lower />
        </VStack>)}
      </HStack>
    </VStack>
  </ZStack>
}

// ---------- 中号：1–2 个账号上方为统计，3–4 个账号使用四宫格 ----------
function hasDualForecast(acc: Account) {
  return !isWeeklyOnly(acc) && !!quotaForecast(acc)
}
function Medium({ data, share }: { data: UsageData; share: number }) {
  if (data.accounts.length <= 2) return <MediumSummary data={data} />
  return <QuadGrid accounts={data.accounts} s={MEDIUM_SCALE} fixedDigits share={share}
    statsData={data.accounts.length === 3 ? data : undefined} />
}

// ---------- 大号：顶部今日统计 + 从上到下四个账号 ----------
const LARGE_ROW_HEIGHT = 14
function LargeQuota({ label, w, fmt, prediction, compactDual, muted = false }: Win) {
  const font = compactDual ? 8 : 9
  return <VStack spacing={3} alignment="leading">
    <HStack spacing={COLUMN_GAP} frame={{ height: compactDual ? DUAL_LINE : LARGE_ROW_HEIGHT, maxWidth: "infinity" }}>
      <HStack spacing={0} frame={{ width: TIME_WIDTH, alignment: "leading" as any }}>
        <Text font={font} monospaced fontWeight="semibold" foregroundStyle={muted ? SUB : FG} lineLimit={1}>{label}</Text>
        <Text font={font} monospaced monospacedDigit foregroundStyle={SUB} lineLimit={1} minScaleFactor={0.74}>{` · ${fmt(w.resetsAt)}`}</Text>
      </HStack>
      <LargeSegBar remaining={w.remainingPercent} muted={muted} />
      <HStack frame={{ width: PCT_WIDTH, alignment: "trailing" as any }}><Percent value={w.remainingPercent} height={compactDual ? DUAL_LINE : 12} muted={muted} /></HStack>
    </HStack>
    {prediction ? <VStack padding={{ leading: TIME_WIDTH + COLUMN_GAP, trailing: PCT_WIDTH + COLUMN_GAP }} frame={{ height: LARGE_ROW_HEIGHT }}>
      {forecastLine(prediction.text, 9.5)}
    </VStack> : null}
  </VStack>
}

function Large({ data }: { data: UsageData }) {
  const columns = summaryColumns(data)
  const hasCredits = data.accounts.slice(0, 4).some(acc => acc.provider === "workbuddy")
  const denseCredits = hasCredits && data.accounts.length >= 4
  const dense = data.accounts.length >= 4 && (denseCredits || Widget.displaySize.height < 348 || data.accounts.some(a => a.provider === "deepseek"))
  return <VStack alignment="leading" spacing={dense ? 3 : 8}
    fixedSize={{ horizontal: false, vertical: !hasCredits }}
    frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" as any }}>
    {columns ? <PeriodStats columns={columns} compact={denseCredits && data.accounts.filter(a => a.provider === "workbuddy").length > 1} /> : <Text font={10} foregroundStyle={SUB}>今日/本月统计未提供</Text>}
    <VStack alignment="leading" spacing={dense ? 1 : 5} fixedSize={{ horizontal: false, vertical: true }} frame={{ maxWidth: "infinity" }}>
      {data.accounts.slice(0, 4).map((acc, i) => <VStack alignment="leading" spacing={dense ? 1 : 4}
        fixedSize={{ horizontal: false, vertical: true }} frame={{ maxWidth: "infinity" }}>
        {i > 0 ? <Rectangle fill={DIVIDER}
          frame={{ minHeight: 1, maxHeight: 1, maxWidth: "infinity" }} padding={{ top: 1 }} /> : null}
        <VStack spacing={0} fixedSize={{ horizontal: false, vertical: true }}><AccountTitle acc={acc} font={12} /></VStack>
        <VStack alignment="leading" spacing={3} padding={acc.provider === "deepseek" ? { top: 3 } : undefined} fixedSize={{ horizontal: false, vertical: true }} frame={{ maxWidth: "infinity" }}>
          {acc.provider === "workbuddy" ? <CreditsRows acc={acc} compact fullWidth /> : acc.provider === "deepseek" ? <BalanceRows acc={acc} font={8} /> : quotaRows(acc, x => <LargeQuota {...x} />, LARGE_ROW_HEIGHT, 3)}
        </VStack>
      </VStack>)}
    </VStack>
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
    <Image systemName="exclamationmark.triangle" font={20} foregroundStyle={ORANGE} />
    <Text font={11} multilineTextAlignment="center" foregroundStyle={SUB}>{text}</Text>
    <Spacer />
  </VStack>
}

// ---------- 锁屏 accessory：只显示排序/参数后的第一个账号 ----------
// No home-screen gradient, padding, dividers, statistics or footer; the system renders these in vibrant/tinted mode.
const isAccessory = (f: string) => f.startsWith("accessory")
function AccessoryRectangular({ acc }: { acc: Account }) {
  const s: Scale = { title: 11, label: 8, digits: 11, bar: 3, segs: 14, gap: 1 }
  return <VStack alignment="leading" spacing={2} frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "leading" as any }}>
    <AccountTitle acc={acc} font={s.title} />
    {acc.provider === "workbuddy" ? <CreditsRows acc={acc} font={7} compact /> : acc.provider === "deepseek" ? <BalanceRows acc={acc} font={8} compact /> : quadRows(acc, s, 2, true)}
  </VStack>
}
function AccessoryCircular({ acc }: { acc: Account }) {
  if (acc.provider === "workbuddy") return <VStack spacing={1}><ProviderIcon provider="workbuddy" size={12} muted={isQuotaExhausted(acc)} /><Text font={12} fontWeight="semibold" monospacedDigit foregroundStyle={isQuotaExhausted(acc) ? SUB : undefined} lineLimit={2} minScaleFactor={0.6}>{acc.credits?.reliable ? fmtWorkBuddyNumber(acc.credits.remaining) : "未提供"}</Text><Text font={7}>{acc.credits?.error ? acc.credits.reliable ? "此前积分" : "积分未知" : "剩余积分"}</Text></VStack>
  if (acc.provider === "deepseek") return <VStack spacing={1}><Text font={9}>DeepSeek</Text><Text font={11} monospacedDigit lineLimit={3} minScaleFactor={0.6}>{acc.balance?.money.map(m => `账户余额 ${fmtDeepSeekMoney(m.currency, m.total)}`).join(" · ") || "未提供"}</Text><Text font={7}>{acc.balance?.error ? "读取失败" : acc.balance?.available === false ? "不可用" : "余额"}</Text></VStack>
  const weekly = isWeeklyOnly(acc)
  const v = (weekly ? acc.sevenDay : acc.fiveHour).remainingPercent
  return <Gauge value={v == null ? 0 : Math.max(0, Math.min(100, v)) / 100} min={0} max={1}
    gaugeStyle="accessoryCircularCapacity" foregroundStyle={isQuotaExhausted(acc) ? SUB : undefined}
    label={<Text font={9}>{acc.quotaStale ? (acc.quotaAt ? "缓存" : "失败") : weekly ? "7d" : "5h"}</Text>}
    currentValueLabel={<VStack spacing={1}>
      <ProviderIcon provider={acc.provider} size={11} muted={isQuotaExhausted(acc)} />
      <Text font={11} fontWeight="semibold" monospacedDigit>{fmtPct(v)}</Text>
    </VStack>} />
}
function AccessoryInline({ acc }: { acc: Account }) {
  if (acc.provider === "workbuddy") return <Text lineLimit={1} foregroundStyle={isQuotaExhausted(acc) ? SUB : undefined}>{`WorkBuddy 剩余积分 ${acc.credits?.reliable ? fmtWorkBuddyNumber(acc.credits.remaining) : "未提供"}${acc.credits?.error ? acc.credits.reliable ? " 此前快照" : " 读取失败" : ""}`}</Text>
  if (acc.provider === "deepseek") return <Text lineLimit={1}>{`DeepSeek ${acc.balance?.money.map(m => `账户余额 ${fmtDeepSeekMoney(m.currency, m.total)}`).join(" · ") || "余额未提供"}${acc.balance?.available === false ? " 不可用" : ""}${acc.balance?.error ? " 读取失败" : ""}`}</Text>
  const quota = isWeeklyOnly(acc) ? `7d ${fmtPct(acc.sevenDay.remainingPercent)}`
    : `5h ${fmtPct(acc.fiveHour.remainingPercent)} · 周 ${fmtPct(acc.sevenDay.remainingPercent)}`
  return <Text lineLimit={1} fontWeight="medium" monospacedDigit foregroundStyle={isQuotaExhausted(acc) ? SUB : undefined}>{`${acc.quotaStale ? staleQuotaLabel(acc) + " · " : ""}${providerName(acc.provider)} · ${quota}`}</Text>
}
function AccessoryRoot({ data, error, family }: { data: UsageData | null; error: string | null; family: string }) {
  const acc = data ? widgetAccounts(data.accounts, Widget.parameter ?? "")[0] : undefined
  if (!acc) return <Text font={11} lineLimit={2} multilineTextAlignment="center">
    {!data ? accountEmptyText(error) : data.accounts.length ? "请检查小组件参数" : "账号未配置"}
  </Text>
  if (family === "accessoryCircular") return <AccessoryCircular acc={acc} />
  if (family === "accessoryInline") return <AccessoryInline acc={acc} />
  return <AccessoryRectangular acc={acc} />
}

function Root({ data, error }: { data: UsageData | null; error: string | null }) {
  if (data) data = { ...data, accounts: visibleAccounts(data.accounts) }
  if (isAccessory(String(Widget.family ?? ""))) return <AccessoryRoot data={data} error={error} family={String(Widget.family)} />
  let body: VirtualNode
  let largeCredits = false, gridExtra = 0
  if (!data) body = <Message text={accountEmptyText(error)} />
  else if (data.accounts.length === 0) body = <Message text="账号未配置" />
  else {
    const selected = widgetAccounts(data.accounts, Widget.parameter ?? "")
    const sorted = { ...data, accounts: selected }
    const f = Widget.family
    largeCredits = (f === "systemLarge" || f === "systemExtraLarge") && selected.slice(0, 4).some(acc => acc.provider === "workbuddy")
    if (!selected.length) body = <Message text="请按脚本账号列表检查小组件参数中的账号序号" />
    else if (f === "systemSmall") body = <Small data={sorted} />
    else if (f === "systemLarge" || f === "systemExtraLarge") body = <Large data={sorted} />
    else {
      // Grow the grid itself so the divider stays centered in the enlarged
      // area. The footer is an independent overlay and keeps its position.
      if (selected.length >= 3 && selected.some(hasDualForecast)) {
        gridExtra = mediumSummaryLayout(Widget.displaySize.height).forecastExtra
      }
      body = <Medium data={sorted} share={gridExtra / 2} />
    }
  }
  return <ZStack
    padding={{ horizontal: 14, vertical: 12 }}
    frame={{ maxWidth: "infinity", maxHeight: "infinity" }}
    widgetBackground={BG}
  >
    {largeCredits ? <VStack alignment="leading" spacing={0}
      frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" as any }}>
      <VStack alignment="leading" spacing={0}
        frame={{ height: Math.max(1, Widget.displaySize.height - 24 - 18), maxWidth: "infinity", alignment: "topLeading" as any }}>{body}</VStack>
      <Spacer />
    </VStack> : <ZStack padding={{ bottom: data ? 14 - gridExtra : 0 }} frame={{ maxWidth: "infinity", maxHeight: "infinity" }}>{body}</ZStack>}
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
    const readFresh = async () => {
      const source = getSource(), result = await loadUsage()
      if (!expired && result.data) {
        const positions = Widget.family === "accessoryCircular" || Widget.family === "accessoryInline" ? null : forecastPositions(result.data)
        await refreshWidgetForecasts(result, source, positions, () => !expired).catch(() => {})
      }
      return source === getSource() ? result : cachedWidgetUsage()
    }
    const read = Promise.resolve().then(() => cachedLocalWidgetProjection() ?? readFresh())
    const result = await Promise.race([read, deadline])
    if (result == null) fallback = true
    r = result ?? { data: null, stale: false, error: null }
  } catch {
    fallback = true
    r = { data: null, stale: false, error: null }
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
  if (fallback) {
    // Read CURRENT source/config caches, not the source captured by the losing request.
    try { r = cachedWidgetUsage() }
    catch { r = { data: null, stale: false, error: null } }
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

// Original tide design, transparent corners, 720×150 RGBA.
const STATS_WAVE_PNG = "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"

run()
