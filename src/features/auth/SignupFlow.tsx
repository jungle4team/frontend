import { useEffect, useRef, useState, type FormEvent } from 'react'
import './auth.css'
import {
  agreeAll,
  allState,
  clearDraft,
  hasRequired,
  INTERESTS,
  isProfileReady,
  loadDraft,
  saveDraft,
  STYLES,
  TERMS,
  type SignupDraft,
  type TermKey,
} from './signup'

type Props = {
  onCancel: () => void
  onDone: () => void
}

/** 약관 → 프로필. 처음 로그인한 사람이 거치는 두 단계 */
export function SignupFlow({ onCancel, onDone }: Props) {
  const [draft, setDraft] = useState(loadDraft)
  const change = (next: Partial<SignupDraft>) => setDraft((current) => ({ ...current, ...next }))
  const terms = draft.step === 'terms'

  useEffect(() => saveDraft(draft), [draft])

  function submit(event: FormEvent) {
    event.preventDefault()
    if (terms) {
      if (hasRequired(draft.agreed)) change({ step: 'profile' })
    } else if (isProfileReady(draft)) {
      clearDraft()
      onDone()
    }
  }

  return (
    <form className="signup" onSubmit={submit}>
      <div className="signup-head">
        <button type="button" onClick={() => (terms ? onCancel() : change({ step: 'terms' }))}>
          이전
        </button>
        <span className="sub">가입 {terms ? 1 : 2} / 2</span>
      </div>
      {terms ? <Terms draft={draft} change={change} /> : <Profile draft={draft} change={change} />}
      <button type="submit" className="signup-next" disabled={terms ? !hasRequired(draft.agreed) : !isProfileReady(draft)}>
        {terms ? '다음' : '가입 완료'}
      </button>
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
      <p className="sub">필수 항목에 모두 동의하면 다음으로 갈 수 있어요. 선택 항목은 동의하지 않아도 가입돼요.</p>
      <label className="signup-all">
        <input ref={all} type="checkbox" checked={state === 'all'} onChange={(e) => change({ agreed: agreeAll(e.target.checked) })} />
        <b>모두 동의</b>
        <small className="sub">선택 항목까지 한 번에</small>
      </label>
      <ul className="signup-terms">
        {TERMS.map(({ key, required, name, summary }) => (
          <li key={key}>
            <label>
              <input
                type="checkbox"
                required={required}
                checked={draft.agreed[key] ?? false}
                onChange={(e) => change({ agreed: { ...draft.agreed, [key]: e.target.checked } })}
              />
              <em>{required ? '필수' : '선택'}</em>
              {name}
            </label>
            <button type="button" className="sub" aria-expanded={open === key} aria-controls={`term-${key}`} onClick={() => setOpen(open === key ? null : key)}>
              {open === key ? '접기' : '보기'}
            </button>
            <p id={`term-${key}`} className="sub" hidden={open !== key}>
              {summary} 약관 전문은 정해지면 넣어요.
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
