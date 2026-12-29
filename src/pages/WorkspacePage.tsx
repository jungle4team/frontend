// 내 탭: 사용자가 만든 탭에 블록을 놓아 본다
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent, type PointerEvent } from 'react'
import { useAccount } from '../features/account/live'
import { useMarket } from '../features/market/useMarket'
import { quote } from '../features/stock/mock'
import { recentList, remembered, useList, watchList } from '../features/stock/watch'
import { readDeco } from '../features/workspace/deco'
import { addBlock, addPane, colorPane, copyBlock, grow, movable, insertSet, moveInto, nudge, openPane, pickSet, removeBlock, removePane, renamePane, templateOf, turnLine, type Edge } from '../features/workspace/edit'
import { EditBar } from '../features/workspace/EditBar'
import { Grid, type Editor, type GridProps } from '../features/workspace/Grid'
import { PLUS } from '../features/workspace/icons'
import { absOf, blockInfo, follows, isShown, presetItems, PRESETS, type BlockType, type Item, type PresetId } from '../features/workspace/layout'
import { Palette } from '../features/workspace/Palette'
import { dropSet, getSets, kindOf, saveSet, useSets, type BlockSet } from '../features/workspace/sets'
import { addTab, changeTab, clearPicked, commitItems, currentTab, getTabs, MAX_TABS, NAME_LENGTH, openedPicked, setTabs, stepItems, useTabs } from '../features/workspace/tabs'
import { useBlockDrag } from '../features/workspace/useBlockDrag'
import { Icon } from '../shared/ui/Icon'
import { Segmented } from '../shared/ui/Segmented'
import { sideScroll } from '../shared/ui/sideScroll'
import { goPage } from './routes'
import { rememberStockView, stockView, subscribeStockView } from './stockView'
import './WorkspacePage.css'
import './WorkspaceEdit.css'

const CHOICES = Object.keys(PRESETS) as PresetId[]
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

/** 배치를 작은 그림으로. 빈 탭은 점선 칸 하나 */
function Thumb({ items }: { items: readonly Item[] }) {
  return (
    <svg viewBox="0 0 48 24" preserveAspectRatio="none" aria-hidden="true">
      {items.length === 0 && <rect className="none" x="0.5" y="0.5" width="47" height="23" rx="0.8" vectorEffect="non-scaling-stroke" />}
      {items
        .filter((item) => isShown([...items], item))
        .map((item) => {
          const { x, y, w, h } = absOf([...items], item)
          return <rect key={item.id} x={x + 0.5} y={y + 0.5} width={w - 1} height={Math.max(0.5, h - 1)} rx="0.8" />
        })}
    </svg>
  )
}

/** 새 탭의 바탕: 정해 둔 배치이거나 내가 저장한 것 */
type Choice = PresetId | `set:${string}`
const ownChoice = (set: BlockSet): Choice => `set:${set.id}`

function Card({ items, label, about }: { items: readonly Item[]; label: string; about: string }) {
  return (
    <>
      <Thumb items={items} />
      <b>{label}</b>
      <small className="sub">{about}</small>
    </>
  )
}

const presetCard = (id: PresetId) => <Card items={PRESETS[id].items} label={PRESETS[id].label} about={PRESETS[id].about} />
const ownCard = (set: BlockSet) => <Card items={set.items} label={set.name} about={`${kindOf(set)} · 블록 ${set.items.length}개`} />

/** 새 탭을 만들고 그 번호를 돌려준다 */
function create(choice: Choice, name = '') {
  const own = getSets().find((set) => ownChoice(set) === choice)
  const preset = choice as PresetId
  // 저장해 둔 것은 왼쪽 위에 붙여 놓는다
  const next = own ? addTab(getTabs(), name || own.name, insertSet([], own.items)?.items ?? []) : addTab(getTabs(), name || PRESETS[preset].name, presetItems(preset))
  setTabs(next)
  return next.current
}

function NewTabDialog({ onCreate, onClose }: { onCreate: (choice: Choice, name: string) => void; onClose: () => void }) {
  const sets = useSets()
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState('')
  const [choice, setChoice] = useState<Choice>('mix')
  const placeholder = sets.find((set) => ownChoice(set) === choice)?.name ?? PRESETS[choice as PresetId].name
  useEffect(() => {
    if (!dialog.current!.open) dialog.current!.showModal()
  }, [])
  const submit = (event: FormEvent) => {
    event.preventDefault()
    onCreate(choice, name.trim())
  }

  return (
    <dialog ref={dialog} className="my-dialog" aria-labelledby="my-new-title" onClose={onClose} onClick={(event) => event.target === dialog.current && onClose()}>
      <form onSubmit={submit}>
        <h2 id="my-new-title">새 탭</h2>
        <input value={name} onChange={(event) => setName(event.target.value)} maxLength={NAME_LENGTH} placeholder={placeholder} aria-label="탭 이름" autoComplete="off" autoFocus />
        <div className="my-choices" role="radiogroup" aria-label="배치">
          {CHOICES.map((id) => (
            <label key={id} className="my-card">
              <input type="radio" name="preset" className="sr-only" checked={choice === id} onChange={() => setChoice(id)} />
              {presetCard(id)}
            </label>
          ))}
        </div>
        {sets.length > 0 && (
          <>
            <h3 className="my-own-title">내 템플릿</h3>
            <div className="my-choices" role="radiogroup" aria-label="내 템플릿">
              {sets.map((set) => (
                <label key={set.id} className="my-card">
                  <input type="radio" name="preset" className="sr-only" checked={choice === ownChoice(set)} onChange={() => setChoice(ownChoice(set))} />
                  {ownCard(set)}
                </label>
              ))}
            </div>
          </>
        )}
        <div className="my-actions">
          <button type="button" onClick={onClose}>
            취소
          </button>
          <button type="submit">만들기</button>
        </div>
      </form>
    </dialog>
  )
}

/** 지금 종목을 따라가는 블록이 있을 때만 시세에 붙는다. 그 블록들은 한 연결을 함께 쓴다 */
function LiveGrid(props: Omit<GridProps, 'market'>) {
  const view = useSyncExternalStore(subscribeStockView, stockView)
  const market = useMarket(view.symbol, view.venue)
  return <Grid {...props} market={market} />
}

export function WorkspacePage() {
  const tabs = useTabs()
  const tab = currentTab(tabs)
  const account = useAccount()
  const followed = useSyncExternalStore(subscribeStockView, stockView).symbol
  const watched = useList(watchList)
  const [adding, setAdding] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [listOpen, setListOpen] = useState(true)
  const [fresh, setFresh] = useState('')
  const [selected, setSelected] = useState('')
  const [taking, setTaking] = useState('')
  const sets = useSets()
  const [freshSet, setFreshSet] = useState('')
  const [picking, setPicking] = useState<string[] | null>(null)
  const plane = useRef<HTMLDivElement>(null)
  const editing = tab !== undefined && editingId === tab.id
  const tabId = tab?.id
  const startSymbol = tab?.start

  const { drag, start } = useBlockDrag(plane, (items, id) => {
    commitItems(tab!.id, items)
    if (!tab!.items.some((item) => item.id === id)) {
      setFresh(id)
      setSelected(id)
    }
  })

  // 시작 종목을 정한 탭은 열 때 그 종목을 띄운다
  useEffect(() => {
    // 홈에서 종목을 눌러 열었으면 그대로 둔다. 개발 모드는 효과를 두 번 돌려서 표시는 조금 뒤에 지운다
    if (openedPicked()) {
      setTimeout(clearPicked)
      return
    }
    if (startSymbol) rememberStockView({ symbol: startSymbol })
  }, [tabId, startSymbol])

  useEffect(() => {
    if (!fresh) return
    plane.current?.querySelector(`[data-id="${fresh}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    const timer = setTimeout(() => setFresh(''), 1200)
    return () => clearTimeout(timer)
  }, [fresh])

  useEffect(() => {
    if (!editing) return
    const press = (event: globalThis.KeyboardEvent) => {
      const target = event.target as Element
      if (event.defaultPrevented || target.closest?.('input,textarea,dialog')) return
      // 고르는 상자의 Esc는 펼친 목록만 닫는다
      if (event.key === 'Escape') {
        if (target.closest?.('select,option')) return
        // 모음에 담을 블록을 고르는 중이면 그만두고, 고른 블록이 있으면 먼저 고르기를 푼다
        if (picking) return setPicking(null)
        return selected ? setSelected('') : setEditingId(null)
      }
      // 한글 상태에서도 되게 자판 자리로 본다
      if (!(event.ctrlKey || event.metaKey) || event.altKey || (event.code !== 'KeyZ' && event.code !== 'KeyY')) return
      event.preventDefault()
      stepItems(tabId!, event.code === 'KeyY' || event.shiftKey)
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [editing, tabId, selected, picking])

  // 편집을 시작할 때마다 블록 목록을 펼쳐 둔다
  const edit = (id: number | null) => {
    setEditingId(id)
    setListOpen(true)
    setSelected('')
    setPicking(null)
  }
  const createAndEdit = (choice: Choice, name?: string) => {
    edit(create(choice, name))
    setAdding(false)
  }

  if (!tab) {
    return (
      <div className="my-page">
        <h1 className="sr-only">내 탭</h1>
        <div className="my-start">
          <h2>어떤 탭을 만들까요?</h2>
          <div className="my-choices">
            {CHOICES.map((id) => (
              <button key={id} type="button" className="my-card" onClick={() => createAndEdit(id)}>
                {presetCard(id)}
              </button>
            ))}
          </div>
          {sets.length > 0 && (
            <>
              <h3 className="my-own-title">내 템플릿</h3>
              <div className="my-choices">
                {sets.map((set) => (
                  <button key={set.id} type="button" className="my-card" onClick={() => createAndEdit(ownChoice(set))}>
                    {ownCard(set)}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    )
  }

  const seen = { followed, watched }
  const put = (made: ReturnType<typeof addBlock>) => {
    if (!made) return
    commitItems(tab.id, made.items)
    setFresh(made.added.id)
    setSelected(made.added.id)
  }
  const remove = (id: string) => commitItems(tab.id, removeBlock(tab.items, id))
  const pick = (id: string) => setPicking((now) => (now ? (now.includes(id) ? now.filter((each) => each !== id) : [...now, id]) : now))
  const insert = (set: BlockSet) => {
    const made = insertSet(tab.items, set.items)
    if (!made) return
    commitItems(tab.id, made.items)
    setFresh(made.added.find((item) => !item.inside)!.id)
    setSelected('')
  }
  const press = (event: PointerEvent, item: Item, edge?: Edge) => start(event, tab.items, item, edge)
  const onKey = (event: KeyboardEvent, id: string) => {
    if (event.target !== event.currentTarget || event.ctrlKey || event.metaKey || event.altKey) return
    if (picking) {
      if (event.key !== 'Enter' && event.key !== ' ') return
      event.preventDefault()
      return pick(id)
    }
    if (event.key === 'Delete') return remove(id)
    const step = ARROWS[event.key]
    if (!step) return
    event.preventDefault()
    commitItems(tab.id, (event.shiftKey ? grow : nudge)(tab.items, id, ...step))
  }
  // 글 칸을 벗어나며 저장한 바로 뒤에도 눌린 단추가 이어서 바꾸므로, 저장한 값을 다시 읽는다
  const change = (make: (items: Item[]) => Item[]) => {
    const now = currentTab(getTabs())!
    const next = make(now.items)
    if (next !== now.items) commitItems(now.id, next)
  }
  const select = (id: string) => {
    setSelected(id)
    // 넣기 단추를 누르면 열기와 고르기가 한 번에 온다. 지금 값을 보고 정한다
    setTaking((open) => (open === id ? open : ''))
  }
  const editor: Editor = {
    selected,
    onSelect: select,
    pane: (area) => ({
      inner: tab.items.filter((item) => item.inside?.id === area.id && item.inside.pane === area.panes?.current).length,
      outside: movable(tab.items, area.id).map((item) => ({ id: item.id, name: item.type === 'txt' && item.deco?.text ? `글 · ${item.deco.text.slice(0, 12)}` : item.symbol ? `${blockInfo(item.type).name} · ${quote(item.symbol).name}` : blockInfo(item.type).name })),
      taking: taking === area.id,
      onTaking: (open) => {
        setSelected(area.id)
        setTaking(open ? area.id : '')
      },
      onTake: (ids) => {
        change((items) => moveInto(items, area.id, ids))
        setTaking('')
      },
      onRename: (name) => change((items) => renamePane(items, area.id, name)),
      onAdd: () => change((items) => addPane(items, area.id)),
      onRemove: () => change((items) => removePane(items, area.id)),
      onColor: (color) => change((items) => colorPane(items, area.id, color)),
      onSave: (name) => {
        // 이름 칸을 고치던 중이었을 수 있어 저장한 값을 다시 읽는다
        setFreshSet(saveSet(name, templateOf(currentTab(getTabs())!.items, area.id), true))
        setListOpen(true)
      },
    }),
    picked: picking,
    onPick: pick,
    onDeco: (id, patch) => change((items) => items.map((item) => (item.id === id ? { ...item, deco: readDeco({ ...item.deco, ...patch }) } : item))),
    onTurn: (id, dir) => change((items) => turnLine(items, id, dir)),
    drag,
    fresh,
    onPress: press,
    onKey,
    onCopy: (id) => put(copyBlock(tab.items, id, seen)),
    onRemove: remove,
    onSymbol: (id, symbol) =>
      commitItems(
        tab.id,
        tab.items.map((item) => (item.id === id ? { ...item, symbol } : item)),
      ),
  }
  // 차트나 호가가 지금 종목을 따라가면 그 자리에서 종목만 바꾸고, 없으면 상세 창을 연다
  const openStock = (symbol: string) => {
    rememberStockView({ symbol })
    recentList.set(remembered(recentList.get(), symbol))
    if (!tab.items.some(follows)) goPage('stock')
  }
  const props = {
    items: tab.items,
    account,
    plane,
    editor: editing ? editor : undefined,
    // 안쪽 탭을 여는 것은 되돌리기에 남기지 않는다
    onPane: (id: string, pane: number) => setTabs(changeTab(getTabs(), tab.id, { items: openPane(currentTab(getTabs())!.items, id, pane) })),
    onFrame: (id: string, frame: string) => setTabs(changeTab(getTabs(), tab.id, { items: tab.items.map((item) => (item.id === id ? { ...item, frame } : item)) })),
    onOpenStock: openStock,
  }
  const usesMarket = tab.items.some((item) => item.type === 'watch' || follows(item))
  // 증시 소식은 아직 예시고, 계좌는 연결하기 전에 예시다. 차트의 예시 값은 차트가 직접 적는다
  const sample = tab.items.some((item) => item.type.startsWith('br') || (item.type.startsWith('ac') && account.kind === 'sample'))

  return (
    <div className="my-page" data-editing={editing || undefined}>
      <h1 className="sr-only">내 탭</h1>
      {editing ? (
        <EditBar tab={tab} count={tabs.list.length} listOpen={listOpen} onList={() => {
          setListOpen(!listOpen)
          setPicking(null)
        }} onEdit={edit} />
      ) : (
        <div className="my-bar">
          <div className="my-tabs" ref={sideScroll}>
            <Segmented label="내 탭 고르기" options={tabs.list.map((item) => ({ value: String(item.id), label: item.name }))} value={String(tab.id)} onChange={(id) => setTabs({ ...tabs, current: Number(id) })} />
          </div>
          {tabs.list.length < MAX_TABS && (
            <button type="button" className="my-add" aria-label="새 탭" onClick={() => setAdding(true)}>
              <Icon d={PLUS} />
            </button>
          )}
          {sample && <span className="mock-tag">예시 데이터</span>}
        </div>
      )}
      <div className="my-work">
        {tab.items.length === 0 && !editing ? (
          <div className="my-empty">
            <p>담은 블록이 없어요</p>
            <button type="button" className="my-primary" onClick={() => edit(tab.id)}>
              블록 담기
            </button>
          </div>
        ) : usesMarket ? (
          <LiveGrid key={tab.id} {...props} />
        ) : (
          <Grid key={tab.id} {...props} market={null} />
        )}
        {editing && (
          <Palette
            items={tab.items}
            open={listOpen}
            sets={{
              own: sets,
              fresh: freshSet,
              onInsert: insert,
              onDrop: dropSet,
              picked: picking ? tab.items.filter((item) => picking.includes(item.id)).length : null,
              onPicking: (on) => {
                setPicking(on ? [] : null)
                setSelected('')
              },
              onSave: (name) => {
                setFreshSet(saveSet(name || `내 모음 ${sets.length + 1}`, pickSet(tab.items, picking ?? [])))
                setPicking(null)
              },
            }}
            onAdd={(type: BlockType) => put(addBlock(tab.items, type, seen, selected))}
            onRemove={(type) => commitItems(tab.id, tab.items.filter((item) => item.type !== type))}
            onPress={(event, type) => {
              const made = addBlock(tab.items, type, seen)
              if (made) start(event, tab.items, made.added)
            }}
          />
        )}
      </div>
      {!editing && tab.items.length > 0 && (
        <button type="button" className="my-arrange" onClick={() => edit(tab.id)}>
          배치 바꾸기
        </button>
      )}
      {drag?.hint && (
        <p className="my-tip" style={{ left: drag.x + 14, top: drag.y + 18 }}>
          {!drag.free && !tab.items.some((item) => item.id === drag.id) && <b>{blockInfo(drag.id.split('~')[0] as BlockType).name} </b>}
          {drag.hint}
        </p>
      )}
      {adding && <NewTabDialog onCreate={createAndEdit} onClose={() => setAdding(false)} />}
    </div>
  )
}
