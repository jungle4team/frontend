import { useState } from 'react'
import type { News } from './types'
import './NewsList.css'

type Props = {
  title: string
  items: News[]
  /** 소식에 붙은 종목의 이름. 없는 종목은 단추를 만들지 않는다 */
  nameOf: (symbol: string) => string | undefined
  onOpenStock: (symbol: string) => void
  onAll: () => void
}

/** 누르면 그 자리에서 내용과 관련 종목이 펼쳐진다 */
export function NewsList({ title, items, nameOf, onOpenStock, onAll }: Props) {
  const [open, setOpen] = useState<string | null>(null)
  return (
    <section className="home-panel news-list" aria-labelledby="news-title">
      <header>
        <h2 id="news-title">{title}</h2>
        <button type="button" className="more sub" onClick={onAll}>
          전체 보기
        </button>
      </header>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <button type="button" className="head" aria-expanded={open === item.id} onClick={() => setOpen(open === item.id ? null : item.id)}>
              <em className="sub">{item.kind}</em>
              {item.title}
              <small className="sub">
                {item.date.slice(5).replace('-', '.')} {item.time}, {item.source}
              </small>
            </button>
            {open === item.id && (
              <div className="body">
                <p className="sub">{item.text}</p>
                <p className="chips">
                  {item.symbols.map((symbol) => {
                    const name = nameOf(symbol)
                    return name ? (
                      <button key={symbol} type="button" onClick={() => onOpenStock(symbol)}>
                        {name}
                      </button>
                    ) : null
                  })}
                </p>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
