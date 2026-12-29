import { AppIntentManager, AppIntentProtocol, Widget } from "scripting"
import { getSource, loadUsage, refreshWidgetForecasts, shareWidgetSnapshot, widgetReadGuard } from "./api"

// Scripting discovers interactive-widget intents in this required file/environment.
export const RefreshUsageIntent = AppIntentManager.register({
  name: "RefreshUsageIntent",
  protocol: AppIntentProtocol.AppIntent,
  perform: async (params: { positions: string } | undefined) => {
    try {
      const source = getSource(), current = widgetReadGuard(source), result = await loadUsage()
      await refreshWidgetForecasts(result, source, params?.positions ?? "", current, true).catch(() => {})
      if (current() && result.data && (!result.stale || result.partialRefresh)) shareWidgetSnapshot(source)
    } finally { await Widget.reloadAll() }
  },
})
