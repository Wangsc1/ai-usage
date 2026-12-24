import { Button, Gauge, HStack, VStack, ZStack, Text, Spacer, Image, SVG, RoundedRectangle, Rectangle, GeometryReader, Widget, VirtualNode, modifiers } from "scripting"
import { staleQuotaLabel, cacheTokens, cacheRateText, tide, tideBanner, quotaTone, accountPlan, isWeeklyOnly, quotaForecast, forecastText, visibleAccounts, cachedLocalWidgetProjection, cachedWidgetUsage, loadUsage, getSource, refreshWidgetForecasts, LoadResult, Account, QuotaWindow, UsageData, fmtPct, fmtReset, fmtResetDays, fmtTime, fmtTokens, fmtUsd, widgetAccounts, getRefreshMinutes, getWidgetName, fmtDeepSeekMoney, fmtWorkBuddyNumber, fmtWorkBuddyCheckin, workBuddyBrandImage, antigravityBrandImage, CLAUDE_PATH, OPENAI_PATH, iconSvg, CLAUDE_SVG, OPENAI_SVG, DEEPSEEK_SVG } from "./api"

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
const banner = tideBanner(20)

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
    segs.push(fixedHeight
      ? <RoundedRectangle fill={color} cornerRadius={height * 0.3}
          modifiers={modifiers().frame({ height }).frame({ maxWidth: "infinity" })} />
      : <RoundedRectangle fill={color} cornerRadius={height * 0.3} frame={{ maxWidth: "infinity", height }} />)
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
    background={compact ? undefined : <SVG code={banner} resizable />}>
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
    modifiers={modifiers().fixedSize({ horizontal: false, vertical: !hasCredits })
      .frame({ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" })}>
    {columns ? <PeriodStats columns={columns} compact={denseCredits && data.accounts.filter(a => a.provider === "workbuddy").length > 1} /> : <Text font={10} foregroundStyle={SUB}>今日/本月统计未提供</Text>}
    <VStack alignment="leading" spacing={dense ? 1 : 5} fixedSize={{ horizontal: false, vertical: true }} frame={{ maxWidth: "infinity" }}>
      {data.accounts.slice(0, 4).map((acc, i) => <VStack alignment="leading" spacing={dense ? 1 : 4}
        fixedSize={{ horizontal: false, vertical: true }} frame={{ maxWidth: "infinity" }}>
        {i > 0 ? <Rectangle fill={DIVIDER}
          modifiers={modifiers().frame({ height: 1 }).frame({ maxWidth: "infinity" }).padding({ top: 1 })} /> : null}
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

run()
