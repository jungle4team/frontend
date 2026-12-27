import { KisConnect } from '../features/auth/KisConnect'
import './MyPage.css'

export function MyPage() {
  return (
    <div className="mypage">
      <h1>마이페이지</h1>
      <KisConnect />
    </div>
  )
}
