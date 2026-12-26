import type { ReactNode } from 'react'
import './TopBar.css'

/** 위 줄. 왼쪽에는 이름과 메뉴, 오른쪽에는 상태와 단추가 들어간다. */
export function TopBar({ left, right }: { left: ReactNode; right: ReactNode }) {
  return (
    <header className="top">
      <div className="tl">
        <div className="logo">Jay</div>
        {left}
      </div>
      <div className="set">{right}</div>
    </header>
  )
}
