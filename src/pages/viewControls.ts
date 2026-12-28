// 대화창이 보고 바꿀 수 있는 화면 값. 주문에 관한 것은 넣지 않는다
import { loadSettings, saveSettings } from '../features/chart/settings'
import type { Controls } from '../features/chat/types'
import { watchList } from '../features/stock/watch'
import type { ThemeMode } from '../shared/ui/theme'
import { accountTab, rememberAccountTab } from './accountView'
import { goPage, pageFromHash, type TabId } from './routes'
import { rememberStockView, stockView } from './stockView'

export function viewControls(lastTab: TabId, theme: ThemeMode, setTheme: (theme: ThemeMode) => void): Controls {
  return {
    read() {
      const screen = pageFromHash(location.hash)
      return {
        screen,
        under: screen === 'stock' ? lastTab : screen,
        accountTab: accountTab(),
        symbol: stockView().symbol,
        frame: stockView().frame ?? 'day',
        chart: loadSettings(),
        theme,
        watch: watchList.get(),
      }
    },
    apply({ screen, accountTab: tab, symbol, frame, chart, theme: next, watch }) {
      if (symbol || frame) rememberStockView({ ...(symbol && { symbol }), ...(frame && { frame }) })
      if (chart) saveSettings(chart)
      if (watch) watchList.set(watch)
      if (tab) rememberAccountTab(tab)
      if (next) setTheme(next)
      if (screen) goPage(screen)
    },
  }
}
