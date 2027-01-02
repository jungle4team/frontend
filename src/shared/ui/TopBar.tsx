import type { ReactNode } from 'react'
import { useServerDown } from '../api/health'
import './TopBar.css'

/** 위 줄. 왼쪽에는 이름과 메뉴, 오른쪽에는 상태와 단추가 들어간다. */
export function TopBar({ left, right }: { left: ReactNode; right: ReactNode }) {
  const down = useServerDown()
  return (
    <header className="top">
      <div className="tl">
        <div className="logo">Jay</div>
        {left}
      </div>
      <div className="set">
        {/* 서버에 닿지 않을 때만 글자가 생긴다. 화면 읽기 도구가 알아채도록 칸은 늘 둔다 */}
        <span className="server-state" role="status">
          {down && '서버 연결 안 됨'}
        </span>
        {right}
      </div>
    </header>
  )
}
