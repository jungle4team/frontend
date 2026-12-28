// 대화창이 보고 바꿀 수 있는 화면 값. 주문은 주문 칸을 채우는 것만 넣는다
import { loadSettings, saveSettings } from '../features/chart/settings'
import type { Controls } from '../features/chat/types'
import { watchList } from '../features/stock/watch'
import type { ThemeMode } from '../shared/ui/theme'
import { accountTab, rememberAccountTab } from './accountView'
import { goPage, pageFromHash, type TabId } from './routes'
import { rememberStockView, setOrderFill, stockView } from './stockView'

export function viewControls(lastTab: TabId, theme: ThemeMode, setTheme: (theme: ThemeMode) => void): Controls {
  return {
    read() {
      const screen = pageFromHash(location.hash)
      return {
        screen,
        under: screen === 'stock' ? lastTab : screen,
        accountTab: accountTab(),
        ...stockView(),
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
    fill(order) {
      setOrderFill({ ...order, by: 'chat' })
    },
  }
}
