import { useEffect, useRef, useState, type FormEvent } from 'react'
import './auth.css'
import { refreshSession, signUp } from './session'
import {
  agreeAll,
  allState,
  hasRequired,
  INTERESTS,
  isProfileReady,
  loadDraft,
  saveDraft,
  startSignup,
  STYLES,
  TERMS,
  termText,
  type SignupDraft,
  type TermKey,
} from './signup'

type Props = {
  userId?: number
  version: string
  /** 첫 단계의 이전. 나가지 못했으면 화면에 보일 말을 돌려준다 */
  onCancel: () => Promise<string | void>
}

/** 약관 → 프로필. 처음 로그인한 사람이 거치는 두 단계 */
export function SignupFlow({ userId, version, onCancel }: Props) {
  const [initial] = useState(() => startSignup(loadDraft(userId), version))
  const [draft, setDraft] = useState(initial.draft)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(initial.notice)
  const change = (next: Partial<SignupDraft>) => setDraft((current) => ({ ...current, ...next }))
  const terms = draft.step === 'terms'

  useEffect(() => {
    if (version && userId !== undefined) saveDraft(draft, userId)
  }, [draft, userId, version])

  // 서버의 답을 기다리는 동안 다시 누르지 못하게 한다. 저장이 되면 App이 이 화면을 치운다
  async function send(request: () => Promise<string | void>) {
    setBusy(true)
    setError('')
    setError((await request()) || '')
    setBusy(false)
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || !version) return
    if (terms) {
      if (hasRequired(draft.agreed)) {
        setError('')
        change({ step: 'profile' })
      }
    } else if (isProfileReady(draft)) {
      void send(() => signUp(draft, userId))
    }
  }

  return (
    <form className="signup" onSubmit={submit}>
      <div className="signup-head">
        <button type="button" disabled={busy} onClick={() => (terms ? void send(onCancel) : change({ step: 'terms' }))}>
          이전
        </button>
        <span className="sub">가입 {terms ? 1 : 2} / 2</span>
      </div>
      {version ? (
        terms ? <Terms draft={draft} change={change} /> : <Profile draft={draft} change={change} />
      ) : (
        <p role="alert">약관 버전을 확인할 수 없어요. 다시 불러와 주세요.</p>
      )}
      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
      {version ? (
        <button type="submit" className="signup-next" disabled={busy || (terms ? !hasRequired(draft.agreed) : !isProfileReady(draft))}>
          {terms ? '다음' : '가입 완료'}
        </button>
      ) : (
        <button
          type="button"
          className="signup-next"
          disabled={busy}
          onClick={() => void send(async () => { await refreshSession() })}
        >
          다시 불러오기
        </button>
      )}
    </form>
  )
}

type StepProps = { draft: SignupDraft; change: (next: Partial<SignupDraft>) => void }

function Terms({ draft, change }: StepProps) {
  const all = useRef<HTMLInputElement>(null)
  const state = allState(draft.agreed)
  const [open, setOpen] = useState<TermKey | null>(null)

  // 일부만 골랐으면 줄표로 보인다
  useEffect(() => {
    if (all.current) all.current.indeterminate = state === 'some'
  }, [state])

  return (
    <>
      <h1>약관에 동의해 주세요</h1>
      <p className="sub">약관 버전 {draft.termsVersion}</p>
      <p className="sub">필수 항목에 모두 동의하면 다음으로 갈 수 있어요. 선택 항목은 동의하지 않아도 가입돼요.</p>
      <label className="signup-all">
        <input ref={all} type="checkbox" checked={state === 'all'} onChange={(e) => change({ agreed: agreeAll(e.target.checked) })} />
        <b>모두 동의</b>
        <small className="sub">선택 항목까지 한 번에</small>
      </label>
      <ul className="signup-terms">
        {TERMS.map((term) => (
          <li key={term.key}>
            <label>
              <input
                type="checkbox"
                required={term.required}
                checked={draft.agreed[term.key] === true}
                onChange={(e) => change({ agreed: { ...draft.agreed, [term.key]: e.target.checked } })}
              />
              <em>{term.required ? '필수' : '선택'}</em>
              {term.name}
            </label>
            <button type="button" className="sub" aria-expanded={open === term.key} aria-controls={`term-${term.key}`} onClick={() => setOpen(open === term.key ? null : term.key)}>
              {open === term.key ? '접기' : '보기'}
            </button>
            <p id={`term-${term.key}`} className="sub" hidden={open !== term.key}>
              {termText(draft.termsVersion, term)}
            </p>
          </li>
        ))}
      </ul>
    </>
  )
}

function Profile({ draft, change }: StepProps) {
  const toggle = (interest: string, on: boolean) =>
    change({ interests: on ? [...draft.interests, interest] : draft.interests.filter((item) => item !== interest) })

  return (
    <>
      <h1>프로필을 설정해 주세요</h1>
      <label className="signup-field">
        닉네임
        <input
          autoFocus
          maxLength={12}
          autoComplete="off"
          placeholder="닉네임을 입력해 주세요"
          value={draft.nickname}
          onChange={(e) => change({ nickname: e.target.value })}
        />
      </label>
      <fieldset>
        <legend>
          어떤 분야에 관심이 있나요? <span className="sub">(선택, 여러 개 가능)</span>
        </legend>
        <div className="signup-chips">
          {INTERESTS.map((interest) => (
            <label key={interest}>
              <input type="checkbox" checked={draft.interests.includes(interest)} onChange={(e) => toggle(interest, e.target.checked)} />
              <span>{interest}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>어떤 투자 스타일을 선호하나요?</legend>
        <div className="signup-styles">
          {STYLES.map(({ value, note }) => (
            <label key={value}>
              <input type="radio" name="style" checked={draft.style === value} onChange={() => change({ style: value })} />
              <span>
                <b>{value}</b>
                <small className="sub">{note}</small>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </>
  )
}
