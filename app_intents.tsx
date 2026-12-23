import { AppIntentManager, AppIntentProtocol, Widget } from "scripting"
import { getSource, loadUsage, refreshWidgetForecasts } from "./api"

// Scripting discovers interactive-widget intents in this required file/environment.
export const RefreshUsageIntent = AppIntentManager.register({
  name: "RefreshUsageIntent",
  protocol: AppIntentProtocol.AppIntent,
  perform: async (params: { positions: string } | undefined) => {
    try {
      const source = getSource(), result = await loadUsage()
      await refreshWidgetForecasts(result, source, params?.positions ?? "", () => true, true).catch(() => {})
    } finally { await Widget.reloadAll() }
  },
})
