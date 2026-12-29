// 탭 나누기: 안쪽 탭 줄. 담긴 블록은 격자가 이 위에 겹쳐 놓는다
import type { Panes } from './layout'
import './Pane.css'

type Props = {
  panes: Panes
  /** 편집 중인데 지금 탭이 비었다 */
  empty?: boolean
  onPane: (pane: number) => void
  onTake?: () => void
}

export function PaneBlock({ panes, empty, onPane, onTake }: Props) {
  return (
    <div className="my-area" data-color={panes.color}>
      <div role="tablist" aria-label="안쪽 탭">
        {panes.names.map((name, pane) => (
          <button key={pane} type="button" role="tab" aria-selected={pane === panes.current} onClick={() => onPane(pane)}>
            {name}
          </button>
        ))}
      </div>
      {empty && (
        <div className="my-area-empty">
          <button type="button" onClick={onTake}>
            + 있는 블록 넣기
          </button>
          <span className="sub">또는 블록을 여기로 끌어 놓아요</span>
        </div>
      )}
    </div>
  )
}
