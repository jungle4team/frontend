// 분석 화면의 칸. 제목 줄은 왼쪽에 제목, 오른쪽에 설명
import { useId, type ReactNode } from 'react'
import './Analysis.css'

type Props = {
  title: string
  /** 제목 줄 오른쪽 */
  meta?: ReactNode
  /** AI가 지은 칸에 붙는 표시 */
  ai?: boolean
  className?: string
  children: ReactNode
}

export function Panel({ title, meta, ai, className, children }: Props) {
  const id = useId()
  return (
    <section className={className ? `an-panel ${className}` : 'an-panel'} aria-labelledby={id}>
      <header>
        {ai && <i className="an-mark" aria-hidden="true" />}
        <h2 id={id}>{title}</h2>
        {meta && <span className="an-meta sub">{meta}</span>}
      </header>
      {children}
    </section>
  )
}
