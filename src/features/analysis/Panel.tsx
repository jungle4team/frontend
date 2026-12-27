// 분석 화면의 칸. 제목 줄은 왼쪽에 제목, 오른쪽에 설명
import { useId, type ReactNode } from 'react'
import './Analysis.css'

type Props = {
  title: string
  /** '먼저 볼 것'에서 옮겨 올 때 찾는 이름 */
  id?: string
  /** 말로 조작하는 에이전트가 손댈 수 없는 칸 */
  offLimits?: boolean
  /** 제목 줄 오른쪽 */
  meta?: ReactNode
  /** AI가 지은 칸에 붙는 표시 */
  ai?: boolean
  className?: string
  children: ReactNode
}

export function Panel({ title, id, offLimits, meta, ai, className, children }: Props) {
  const heading = useId()
  return (
    <section id={id} className={className ? `an-panel ${className}` : 'an-panel'} aria-labelledby={heading} data-agent={offLimits ? 'off-limits' : undefined}>
      <header>
        {ai && <i className="an-mark" aria-hidden="true" />}
        <h2 id={heading}>{title}</h2>
        {meta && <span className="an-meta sub">{meta}</span>}
      </header>
      {children}
    </section>
  )
}
