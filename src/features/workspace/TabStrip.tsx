// 윗줄의 내 탭들. 메뉴와 선으로 나눠, 사용자가 만든 것임을 알 수 있게 한다
import { sideScroll } from '../../shared/ui/sideScroll'
import { askNewTab, MAX_TABS, setTabs, useTabs } from './tabs'
import './TabStrip.css'

/** on은 지금 보는 화면이 내 탭인가 */
export function TabStrip({ on, onOpen }: { on: boolean; onOpen: () => void }) {
  const tabs = useTabs()
  const full = tabs.list.length >= MAX_TABS
  return (
    <div className="my-strip">
      <div className="my-strip-list" role="group" aria-label="내 탭" ref={sideScroll}>
        {tabs.list.map((tab) => (
          <button
            key={tab.id}
            type="button"
            title={tab.name}
            aria-pressed={on && tabs.current === tab.id}
            onClick={() => {
              setTabs({ ...tabs, current: tab.id })
              onOpen()
            }}
          >
            {tab.name}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="my-strip-add"
        disabled={full}
        title={full ? `탭은 ${MAX_TABS}개까지 만들 수 있어요` : undefined}
        onClick={() => {
          askNewTab(true)
          onOpen()
        }}
      >
        + 내 탭
      </button>
    </div>
  )
}
