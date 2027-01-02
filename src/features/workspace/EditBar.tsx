// 편집할 때의 윗줄: 탭 이름과 시작 종목, 되돌리기, 빈틈 채우기, 블록 목록, 탭 복제·삭제, 완료
import { Icon } from '../../shared/ui/Icon'
import { SureButton } from '../../shared/ui/SureButton'
import { useStockNames } from '../stock/catalog'
import { useWatched } from '../stock/watch'
import { fill } from './edit'
import { COPY, FILL, LIST, REDO, TRASH, UNDO } from './icons'
import { addTab, canStep, changeTab, commitItems, getTabs, MAX_TABS, NAME_LENGTH, removeTab, renameTab, setTabs, stepItems, type Tab } from './tabs'

type Props = {
  tab: Tab
  /** 지금 탭 수. 가득 차면 복제를 끈다 */
  count: number
  listOpen: boolean
  onList: () => void
  /** 다른 탭을 이어서 편집하거나(복제), 편집을 끝낸다(null) */
  onEdit: (id: number | null) => void
}

export function EditBar({ tab, count, listOpen, onList, onEdit }: Props) {
  const watched = useWatched().symbols
  const { undo, redo } = canStep(tab.id)
  const symbols = tab.start && !watched.includes(tab.start) ? [tab.start, ...watched] : watched
  const nameOf = useStockNames()

  // 비우면 쓰던 이름을 그대로 둔다
  const rename = (input: HTMLInputElement) => {
    const next = renameTab(getTabs(), tab.id, input.value)
    setTabs(next)
    input.value = next.list.find((each) => each.id === tab.id)!.name
  }
  const duplicate = () => {
    const next = addTab(getTabs(), tab.name, tab.items.map((item) => ({ ...item })))
    setTabs(changeTab(next, next.current, { start: tab.start }))
    onEdit(next.current)
  }
  const remove = () => {
    setTabs(removeTab(getTabs(), tab.id))
    onEdit(null)
  }

  return (
    <div className="my-editbar" role="toolbar" aria-label="배치 바꾸기">
      <input
        key={`name-${tab.id}`}
        className="my-name"
        defaultValue={tab.name}
        maxLength={NAME_LENGTH}
        aria-label="탭 이름"
        autoComplete="off"
        onBlur={(event) => rename(event.currentTarget)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Escape') event.currentTarget.value = tab.name
          if (event.key === 'Enter' || event.key === 'Escape') {
            event.preventDefault()
            event.currentTarget.blur()
          }
        }}
      />
      <label className="my-first">
        시작 종목
        <select value={tab.start ?? ''} onChange={(event) => setTabs(changeTab(getTabs(), tab.id, { start: event.target.value || undefined }))}>
          <option value="">마지막에 보던 종목</option>
          {symbols.map((symbol) => (
            <option key={symbol} value={symbol}>
              {nameOf(symbol)}
            </option>
          ))}
        </select>
      </label>
      <span className="my-space" />
      <button type="button" className="my-icon" aria-label="되돌리기" title="되돌리기 (Ctrl+Z)" disabled={!undo} onClick={() => stepItems(tab.id, false)}>
        <Icon d={UNDO} />
      </button>
      <button type="button" className="my-icon" aria-label="다시 실행" title="다시 실행 (Ctrl+Shift+Z)" disabled={!redo} onClick={() => stepItems(tab.id, true)}>
        <Icon d={REDO} />
      </button>
      <button type="button" className="my-icon" aria-label="빈틈 채우기" disabled={tab.items.length === 0} onClick={() => commitItems(tab.id, fill(tab.items))}>
        <Icon d={FILL} />
      </button>
      <button type="button" className="my-icon" aria-label="블록 목록" aria-pressed={listOpen} onClick={onList}>
        <Icon d={LIST} />
      </button>
      <i className="my-rule" aria-hidden="true" />
      <button type="button" className="my-icon" aria-label="탭 복제" disabled={count >= MAX_TABS} onClick={duplicate}>
        <Icon d={COPY} />
      </button>
      <SureButton key={`delete-${tab.id}`} label={`${tab.name} 탭 삭제`} onSure={remove}>
        <Icon d={TRASH} />
      </SureButton>
      <button type="button" className="my-primary" onClick={() => onEdit(null)}>
        완료
      </button>
    </div>
  )
}
