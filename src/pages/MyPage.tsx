import { KisConnect } from '../features/auth/KisConnect'
import { useSession } from '../features/auth/session'
import './MyPage.css'

export function MyPage() {
  const session = useSession()
  const me = session.status === 'member' ? session.me : undefined
  return (
    <div className="mypage">
      <h1>마이페이지</h1>
      {/* 계정이 바뀌면 적던 키가 남지 않게 새로 만든다 */}
      <KisConnect key={me?.userId ?? 'none'} csrfToken={me?.csrfToken} />
    </div>
  )
}
