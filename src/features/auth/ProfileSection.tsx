import { useState } from 'react'
import './auth.css'
import { logOut, useSession } from './session'

/** 설정 화면의 프로필과 로그아웃. 로그인한 회원에게만 보인다 */
export function ProfileSection() {
  const session = useSession()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (session.status !== 'member') return null
  const { profile } = session.me

  async function leave() {
    setBusy(true)
    setError('')
    setError(await logOut())
    setBusy(false)
  }

  return (
    <section className="profile" aria-labelledby="profile-title">
      <h2 id="profile-title">내 프로필</h2>
      <button type="button" disabled={busy} onClick={leave}>
        로그아웃
      </button>
      {profile && (
        <dl>
          <dt className="sub">닉네임</dt>
          <dd>{profile.nickname}</dd>
          <dt className="sub">투자 스타일</dt>
          <dd>{profile.style}</dd>
          <dt className="sub">관심 분야</dt>
          <dd>{profile.interests.join(', ') || '고르지 않음'}</dd>
        </dl>
      )}
      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
