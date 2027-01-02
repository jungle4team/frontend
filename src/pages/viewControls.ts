// 대화창이 보고 바꿀 수 있는 화면 값. 주문에 관한 것은 넣지 않는다
import type { AccountData } from '../features/account/live'
import { currentSession } from '../features/auth/session'
import { loadSettings, saveSettings } from '../features/chart/settings'
import type { Controls } from '../features/chat/types'
import { knownQuote } from '../features/stock/quotes'
import { changeWatch, watchList } from '../features/stock/watch'
import type { ThemeMode } from '../shared/ui/theme'
import { goPage, pageFromHash, type TabId } from './routes'
import { isPairShown, rememberStockView, shownFrame, stockView } from './stockView'

/** 이 사람이 마지막으로 받은 현재가 */
function quoteOf(symbol: string) {
  const session = currentSession()
  return session.status === 'member' ? knownQuote(session.me.userId, symbol) : undefined
}

export function viewControls(lastTab: TabId, theme: ThemeMode, setTheme: (theme: ThemeMode) => void, account?: AccountData): Controls {
  return {
    read() {
      const page = pageFromHash(location.hash)
      // 대화창은 로그인한 뒤의 화면에만 있다. 로그인·가입 화면에서는 읽지 않는다
      const screen = page === 'login' || page === 'signup' ? 'home' : page
      return {
        screen,
        isPair: isPairShown(),
        pair: stockView().pair,
        under: screen === 'stock' ? lastTab : screen,
        symbol: stockView().symbol,
        // 화면에 보이는 주기를 읽는다. 창이 닫혀 있고 고른 적이 없으면 실시간 기본값인 1분으로 본다.
        // 일봉으로 보면 "일봉으로 바꿔줘"를 바꿀 것이 없다고 여겨 1분봉이 남는다
        frame: shownFrame() ?? stockView().frame ?? '1m',
        chart: loadSettings(),
        theme,
        watch: watchList.get(),
        watchReady: watchList.ready(),
        account,
        quoteOf,
      }
    },
    apply(change) {
      const { screen, symbol, frame, chart, theme: next, watch } = change
      if (symbol || frame || 'pair' in change) {
        rememberStockView({ ...(symbol && { symbol }), ...(frame && { frame }), ...('pair' in change && { pair: change.pair }) })
      }
      if (chart) saveSettings(chart)
      if (watch) void changeWatch(watch)
      if (next) setTheme(next)
      if (screen) goPage(screen)
    },
  }
}
