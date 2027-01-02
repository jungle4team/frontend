import { Component, type ReactNode } from 'react'
import './ErrorScreen.css'
import { useTheme } from './theme'

// 같은 화면을 다시 불러와도 또 막힐 수 있어 홈으로 가는 길을 함께 둔다
function goHome() {
  location.hash = 'home'
  location.reload()
}

function ErrorScreen() {
  // 첫 화면부터 막히면 App이 색상 모드를 적용하지 못한다. 그때는 App이 없어 여기서 불러도 한 곳이다
  useTheme()
  return (
    <main className="error-screen" role="alert">
      <h1>화면을 그리지 못했어요</h1>
      <div>
        <button type="button" className="primary" onClick={() => location.reload()}>
          다시 불러오기
        </button>
        <button type="button" onClick={goHome}>
          홈으로
        </button>
      </div>
    </main>
  )
}

/** 그리다 난 오류 하나가 화면 전체를 하얗게 지우지 않게 막는다. 누를 때나 비동기로 난 오류는 여기로 오지 않는다 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? <ErrorScreen /> : this.props.children
  }
}
