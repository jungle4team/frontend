// 구매 이유 점검: 살 때 적은 이유를 최근 뉴스·공시와 견준다
import { useState, type KeyboardEvent } from 'react'
import { changeClass } from '../../shared/format'
import { percent } from './format'
import { Panel } from './Panel'
import { checkOf, draftOf, GOALS, saveReason, setReasonAlerts, TAGS, useReasons, type Draft, type Verdict } from './reasons'
import type { Row } from './risk'

const ORDER: Verdict[] = ['사라짐', '강해짐', '유지']

type Props = {
  rows: Row[]
  /** 새로 적을 때 남기는 날짜 "12.24" */
  today: string
  onOpenStock: (symbol: string) => void
}

export function ReasonCheck({ rows, today, onOpenStock }: Props) {
  const { list, alerts } = useReasons()
  const [editing, setEditing] = useState<{ symbol: string; draft: Draft; empty: boolean } | null>(null)
  const [open, setOpen] = useState<string | null>(null)

  const have = rows
    .filter((row) => list[row.symbol] || editing?.symbol === row.symbol)
    .sort((a, b) => ORDER.indexOf(checkOf(a.symbol).verdict) - ORDER.indexOf(checkOf(b.symbol).verdict))
  const without = rows.filter((row) => !list[row.symbol] && editing?.symbol !== row.symbol)
  const count = (verdict: Verdict) => have.filter((row) => list[row.symbol] && checkOf(row.symbol).verdict === verdict).length
  const all = have.length > 0 && have.every((row) => alerts[row.symbol])

  const edit = (symbol: string) => setEditing({ symbol, draft: draftOf(list[symbol]), empty: false })
  const change = (draft: Partial<Draft>) => setEditing((now) => now && { ...now, draft: { ...now.draft, ...draft }, empty: false })
  const save = () => {
    if (!editing) return
    if (saveReason(editing.symbol, editing.draft, today)) setEditing(null)
    else setEditing({ ...editing, empty: true })
  }
  // Enter는 저장, Shift+Enter는 줄바꿈. 한글을 합치는 중의 Enter는 넘긴다
  const keys = (event: KeyboardEvent) => {
    if (event.key === 'Escape') setEditing(null)
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    save()
  }

  return (
    <Panel
      id="an-why"
      title="구매 이유 점검"
      ai
      meta={
        <>
          <span>
            사라짐 {count('사라짐')} · 강해짐 {count('강해짐')} · 유지 {count('유지')}
          </span>
          <button type="button" className="an-button" aria-pressed={all} onClick={() => setReasonAlerts(have.map((row) => row.symbol), !all)}>
            {all ? '전체 알림 신청됨' : '전체 알림 신청'}
          </button>
        </>
      }
    >
      <p className="sub">살 때 적은 이유를 최근 뉴스·공시와 견줘요. 근거를 눌러 원문을 볼 수 있어요.</p>
      {have.length ? (
        <ul className="an-why">
          {have.map((row) => {
            const reason = list[row.symbol]
            const { verdict, say, evidence } = checkOf(row.symbol)
            const draft = editing?.symbol === row.symbol ? editing.draft : null
            return (
              <li key={row.symbol}>
                <div>
                  <p className="an-head-line">
                    <button type="button" className="an-name" onClick={() => onOpenStock(row.symbol)}>
                      {row.name}
                    </button>
                    <span className={changeClass(row.day)}>{percent(row.day)}</span>
                  </p>
                  {draft ? (
                    <div className="an-edit">
                      <p className="sub">목적</p>
                      <div className="an-chips" role="radiogroup" aria-label={`${row.name} 산 목적`}>
                        {GOALS.map((goal) => (
                          <label key={goal}>
                            <input type="radio" name={`goal-${row.symbol}`} checked={draft.goal === goal} onChange={() => change({ goal })} />
                            <span>{goal}</span>
                          </label>
                        ))}
                      </div>
                      <p className="sub">이유</p>
                      <div className="an-chips">
                        {TAGS.map((tag) => (
                          <label key={tag}>
                            <input
                              type="checkbox"
                              checked={draft.tags.includes(tag)}
                              onChange={(event) => change({ tags: event.target.checked ? [...draft.tags, tag] : draft.tags.filter((item) => item !== tag) })}
                            />
                            <span>{tag}</span>
                          </label>
                        ))}
                      </div>
                      <textarea
                        rows={2}
                        maxLength={300}
                        aria-label={`${row.name} 산 이유`}
                        placeholder="직접 적어도 돼요. Enter로 저장, Shift+Enter로 줄바꿈"
                        value={draft.text}
                        onChange={(event) => change({ text: event.target.value })}
                        onKeyDown={keys}
                      />
                      <p className="an-edit-end">
                        <button type="button" className="an-button an-main" onClick={save}>
                          저장
                        </button>
                        <button type="button" className="an-button" onClick={() => setEditing(null)}>
                          취소
                        </button>
                        {editing?.empty && <small className="sub">이유를 하나 고르거나 직접 적어 주세요</small>}
                      </p>
                    </div>
                  ) : (
                    <>
                      <p className="an-quote">“{reason.text}”</p>
                      <p className="sub an-said">
                        목적 {reason.goal}
                        {reason.tags.length > 0 && `, ${reason.tags.join(', ')}`}, {reason.at}에 적음{' '}
                        <button type="button" className="an-link" onClick={() => edit(row.symbol)}>
                          수정
                        </button>
                      </p>
                      <p>
                        <button type="button" className="an-button" aria-pressed={alerts[row.symbol] ?? false} onClick={() => setReasonAlerts([row.symbol], !alerts[row.symbol])}>
                          {alerts[row.symbol] ? '알림 신청됨' : '이유가 바뀌면 알림 받기'}
                        </button>
                      </p>
                    </>
                  )}
                </div>
                <div>
                  <p>
                    <em className="an-badge" data-tone={verdict === '사라짐' ? 'bad' : verdict === '강해짐' ? 'good' : undefined}>
                      {verdict}
                    </em>{' '}
                    {say}
                  </p>
                  {evidence.map(([kind, title, date, body]) => {
                    const key = `${row.symbol} ${title}`
                    return (
                      <div key={title}>
                        <button type="button" className="an-evidence" aria-expanded={open === key} onClick={() => setOpen(open === key ? null : key)}>
                          <em className="sub">{kind}</em>
                          <span>{title}</span>
                          <small className="sub">{date}, 예시</small>
                        </button>
                        {open === key && <p className="an-body sub">{body}</p>}
                      </div>
                    )
                  })}
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="an-void sub">적어 둔 구매 이유가 없어요</p>
      )}
      {without.length > 0 && (
        <p className="an-miss">
          <span className="sub">이유를 안 적은 종목</span>
          {without.map((row) => (
            <span key={row.symbol}>
              {row.name}{' '}
              <button type="button" className="an-link" aria-label={`${row.name} 이유 적기`} onClick={() => edit(row.symbol)}>
                적기
              </button>
            </span>
          ))}
        </p>
      )}
      <p className="sub an-caution">AI 판정은 틀릴 수 있어요. 근거를 눌러 확인해 주세요.</p>
    </Panel>
  )
}
