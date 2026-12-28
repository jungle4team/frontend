import { useEffect, useId, useState, type InputHTMLAttributes, type SubmitEvent } from 'react'
import { connectAccount, EMPTY_FORM, kisErrorText, linkState, listAccounts, readForm, type KisErrors, type KisForm, type LinkState } from './kisAccount'
import './KisConnect.css'
import { refreshSession } from './session'

/** csrfToken은 로그인 응답에서 받아 넘긴다. 서버에 로그인 상태를 묻지 못했으면 없다 */
export function KisConnect({ csrfToken }: { csrfToken?: string }) {
  const [link, setLink] = useState<LinkState>({ kind: 'loading' })
  const [checks, setChecks] = useState(0)
  const [form, setForm] = useState<KisForm>(EMPTY_FORM)
  const [errors, setErrors] = useState<KisErrors>({})
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    const abort = new AbortController()
    void listAccounts(abort.signal).then((result) => {
      if (!abort.signal.aborted) setLink(linkState(result))
    })
    return () => abort.abort()
  }, [checks])

  const check = () => {
    setLink({ kind: 'loading' })
    setChecks((count) => count + 1)
  }

  // 그만둘 때 적던 키와 오류가 남지 않게 지운다
  const toggleEditing = () => {
    setForm(EMPTY_FORM)
    setErrors({})
    setMessage('')
    setEditing(!editing)
  }

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending) return
    const read = readForm(form)
    setErrors(read.ok ? {} : read.errors)
    setMessage('')
    if (!read.ok) {
      const first = event.currentTarget.elements.namedItem(Object.keys(read.errors)[0])
      if (first instanceof HTMLInputElement) first.focus()
      return
    }
    setPending(true)
    const result = await connectAccount(read.value, csrfToken)
    setPending(false)
    if (!result.ok) {
      // 토큰이 바뀌었으면 새로 받는다. 계정이 바뀐 것이면 이 화면이 새로 만들어진다
      if (result.error.code === 'CSRF_INVALID') void refreshSession()
      return setMessage(kisErrorText(result.error))
    }
    // 적은 값은 연결되면 바로 지운다
    setForm(EMPTY_FORM)
    setEditing(false)
    check()
  }

  const field = (name: keyof KisForm) => ({
    name,
    value: form[name],
    error: errors[name],
    onChange: (event: { target: HTMLInputElement }) => setForm({ ...form, [name]: event.target.value }),
  })

  const showForm = link.kind === 'none' || link.kind === 'unknown' || link.kind === 'blocked' || (link.kind === 'linked' && editing)

  return (
    <section className="kis" aria-labelledby="kis-title">
      <div className="kis-head">
        <h2 id="kis-title">KIS API 연결</h2>
        {link.kind === 'linked' && <span className="kis-badge on">연결됨</span>}
        {link.kind === 'none' && <span className="kis-badge">연결 안 됨</span>}
      </div>

      {link.kind === 'loading' && (
        <p className="sub" role="status">
          연결 상태를 확인하고 있어요.
        </p>
      )}
      {link.kind === 'blocked' && <p role="status">{link.text}</p>}
      {link.kind === 'unknown' && (
        <p role="status">
          연결 상태를 확인하지 못했어요.{' '}
          <button
            type="button"
            className="kis-sub"
            onClick={() => {
              void refreshSession()
              check()
            }}
          >
            다시 확인
          </button>
        </p>
      )}
      {link.kind === 'linked' && (
        <>
          <p>KIS 실계좌가 연결돼 있어요.</p>
          <button type="button" className="kis-sub" aria-expanded={editing} onClick={toggleEditing}>
            {editing ? '그만두기' : '키 다시 등록'}
          </button>
        </>
      )}

      {showForm && (
        <form noValidate onSubmit={submit}>
          <p className="sub">
            한국투자증권 KIS Developers에서 발급받은 값을 적어 주세요. 실계좌만 연결할 수 있고, 앱키와 앱시크릿은 서버로만 보내요.
          </p>
          {!csrfToken && link.kind !== 'blocked' && (
            <p className="sub" role="status">
              로그인 상태를 확인해야 연결할 수 있어요.
            </p>
          )}
          <fieldset disabled={link.kind === 'blocked' || !csrfToken}>
            <Field label="앱키" {...field('appKey')} />
            <Field label="앱시크릿" type="password" autoComplete="new-password" {...field('appSecret')} />
            <Field label="계좌번호" inputMode="numeric" placeholder="00000000-00" {...field('account')} />
            <Field label="HTS ID" {...field('htsId')} />
            <button type="submit" className="kis-main" aria-disabled={pending}>
              {pending ? '확인하고 있어요' : '연결하기'}
            </button>
          </fieldset>
          {message && (
            <p className="kis-error" role="alert">
              {message}
            </p>
          )}
        </form>
      )}
    </section>
  )
}

function Field({ label, error, ...input }: { label: string; error?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId()
  return (
    <div className="kis-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        {...input}
      />
      {error && (
        <p id={`${id}-error`} className="kis-error">
          {error}
        </p>
      )}
    </div>
  )
}
