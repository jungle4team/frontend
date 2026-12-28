// 내 탭: 사용자가 만든 탭에 블록을 놓아 본다
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type FormEvent } from 'react'
import { useAccount, type AccountData } from '../features/account/live'
import { useMarket, type Market } from '../features/market/useMarket'
import { Block } from '../features/workspace/Blocks'
import { blockInfo, inReadingOrder, presetItems, PRESETS, type Item, type PresetId } from '../features/workspace/layout'
import { addTab, changeTab, currentTab, MAX_TABS, NAME_LENGTH, removeTab, setTabs, useTabs, type Tab, type Tabs } from '../features/workspace/tabs'
import { Icon } from '../shared/ui/Icon'
import { Segmented } from '../shared/ui/Segmented'
import { sideScroll } from '../shared/ui/sideScroll'
import { SureButton } from '../shared/ui/SureButton'
import { goPage } from './routes'
import { rememberStockView, stockView, subscribeStockView } from './stockView'
import './WorkspacePage.css'

const TRASH = 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5'
// 빈 탭은 블록을 놓을 수 있게 되면 함께 보여 준다
const CHOICES = (Object.keys(PRESETS) as PresetId[]).filter((id) => id !== 'blank')
const STOCK_BLOCKS = ['chart', 'book', 'watch']

/** 배치를 작은 그림으로 */
function Thumb({ items }: { items: readonly Item[] }) {
  return (
    <svg viewBox="0 0 48 24" preserveAspectRatio="none" aria-hidden="true">
      {items.map((item) => (
        <rect key={item.id} x={item.x + 0.5} y={item.y + 0.5} width={item.w - 1} height={item.h - 1} rx="0.8" />
      ))}
    </svg>
  )
}

function Card({ id }: { id: PresetId }) {
  return (
    <>
      <Thumb items={PRESETS[id].items} />
      <b>{PRESETS[id].label}</b>
      <small className="sub">{PRESETS[id].about}</small>
    </>
  )
}

const create = (tabs: Tabs, id: PresetId, name = '') => setTabs(addTab(tabs, name || PRESETS[id].name, presetItems(id)))

function NewTabDialog({ tabs, onClose }: { tabs: Tabs; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState('')
  const [choice, setChoice] = useState<PresetId>(CHOICES[0])
  useEffect(() => {
    if (!dialog.current!.open) dialog.current!.showModal()
  }, [])
  const submit = (event: FormEvent) => {
    event.preventDefault()
    create(tabs, choice, name.trim())
    onClose()
  }

  return (
    <dialog ref={dialog} className="my-dialog" aria-labelledby="my-new-title" onClose={onClose} onClick={(event) => event.target === dialog.current && onClose()}>
      <form onSubmit={submit}>
        <h2 id="my-new-title">새 탭</h2>
        <input value={name} onChange={(event) => setName(event.target.value)} maxLength={NAME_LENGTH} placeholder={PRESETS[choice].name} aria-label="탭 이름" autoComplete="off" autoFocus />
        <div className="my-choices" role="radiogroup" aria-label="배치">
          {CHOICES.map((id) => (
            <label key={id} className="my-card">
              <input type="radio" name="preset" className="sr-only" checked={choice === id} onChange={() => setChoice(id)} />
              <Card id={id} />
            </label>
          ))}
        </div>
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

type GridProps = { tab: Tab; market: Market | null; account: AccountData; onItem: (id: string, change: Partial<Item>) => void; onOpenStock: (symbol: string) => void }

function Grid({ tab, market, account, onItem, onOpenStock }: GridProps) {
  const firstChart = tab.items.find((item) => item.type === 'chart')?.id
  return (
    <div className="my-grid">
      <div className="my-plane">
        {inReadingOrder(tab.items).map((item) => (
          <div key={item.id} className="my-cell" role="group" aria-label={blockInfo(item.type).name} style={{ '--x': item.x, '--y': item.y, '--w': item.w, '--h': item.h } as CSSProperties}>
            <div className="my-block" data-type={item.type}>
              <Block item={item} market={market} account={account} drawable={item.id === firstChart} onOpenStock={onOpenStock} onFrame={(frame) => onItem(item.id, { frame })} />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/** 종목 블록이 있을 때만 시세에 붙는다. 블록들이 한 연결을 함께 쓴다 */
function LiveGrid(props: Omit<GridProps, 'market'>) {
  const view = useSyncExternalStore(subscribeStockView, stockView)
  const market = useMarket(view.symbol, view.venue)
  return <Grid {...props} market={market} />
}

export function WorkspacePage() {
  const tabs = useTabs()
  const tab = currentTab(tabs)
  const account = useAccount()
  const [adding, setAdding] = useState(false)

  const onItem = (id: string, change: Partial<Item>) => setTabs(changeTab(tabs, tab!.id, { items: tab!.items.map((item) => (item.id === id ? { ...item, ...change } : item)) }))
  // 차트나 호가가 있으면 그 자리에서 종목만 바꾸고, 없으면 상세 창을 연다
  const openStock = (symbol: string) => {
    rememberStockView({ symbol })
    if (!tab?.items.some((item) => item.type === 'chart' || item.type === 'book')) goPage('stock')
  }

  if (!tab) {
    return (
      <div className="my-page">
        <h1 className="sr-only">내 탭</h1>
        <div className="my-start">
          <h2>어떤 탭을 만들까요?</h2>
          <div className="my-choices">
            {CHOICES.map((id) => (
              <button key={id} type="button" className="my-card" onClick={() => create(tabs, id)}>
                <Card id={id} />
              </button>
            ))}
          </div>
        </div>
      </div>
    )
  }

  const usesMarket = tab.items.some((item) => STOCK_BLOCKS.includes(item.type))
  const props = { tab, account, onItem, onOpenStock: openStock }
  // 증시 소식은 아직 예시고, 계좌는 연결하기 전에 예시다. 차트의 예시 값은 차트가 직접 적는다
  const sample = tab.items.some((item) => item.type.startsWith('br') || (item.type.startsWith('ac') && account.kind === 'sample'))

  return (
    <div className="my-page">
      <h1 className="sr-only">내 탭</h1>
      <div className="my-bar">
        <div className="my-tabs" ref={sideScroll}>
          <Segmented label="내 탭 고르기" options={tabs.list.map((item) => ({ value: String(item.id), label: item.name }))} value={String(tab.id)} onChange={(id) => setTabs({ ...tabs, current: Number(id) })} />
        </div>
        {tabs.list.length < MAX_TABS && (
          <button type="button" className="my-add" aria-label="새 탭" onClick={() => setAdding(true)}>
            <Icon d="M12 5v14M5 12h14" />
          </button>
        )}
        {sample && <span className="mock-tag">예시 데이터</span>}
        <SureButton key={tab.id} label={`${tab.name} 탭 삭제`} onSure={() => setTabs(removeTab(tabs, tab.id))}>
          <Icon d={TRASH} />
        </SureButton>
      </div>
      {usesMarket ? <LiveGrid key={tab.id} {...props} /> : <Grid key={tab.id} {...props} market={null} />}
      {adding && <NewTabDialog tabs={tabs} onClose={() => setAdding(false)} />}
    </div>
  )
}
