// 블록 종류와 배치만 다룬다. 매수·매도, 계좌, 주문서 입력 함수에 접근하지 않는다.
import { addBlock, openPane, removeBlock } from './edit'
import {
  areaOf, blockInfo, BLOCKS, childrenOf, groupKey, GX, isBlockType, isShown, pack, PRESETS, presetItems,
  type BlockType, type Item, type PresetId, type Rect,
} from './layout'
import { addTab, canStep, commitItems, currentTab, getTabs, MAX_TABS, NAME_LENGTH, setTabs, stepItems } from './tabs'

export type BlockCommand =
  | { op: 'open' | 'add'; type: BlockType }
  | { op: 'close'; id: string }
  | { op: 'place'; id: string; rect: Partial<Rect> }
  | { op: 'beside'; id: string; anchor: string; match?: boolean; side?: 'left' | 'right' }
  | { op: 'pane'; id: string; index: number }
export type WorkspaceCommand = BlockCommand
  | { op: 'create'; preset: PresetId; name?: string }
  | { op: 'switch'; tab: number }
  | { op: 'undo' | 'redo' }
export type Result = { ok: true; current: number } | { ok: false; message: string }

const shape = {
  create: ['preset', 'name'], switch: ['tab'], undo: [], redo: [],
  open: ['type'], add: ['type'], close: ['id'], place: ['id', 'rect'], beside: ['id', 'anchor', 'match', 'side'], pane: ['id', 'index'],
} satisfies Record<WorkspaceCommand['op'], string[]>

const object = (o: unknown): o is Record<string, unknown> =>
  typeof o === 'object' && o !== null && Object.getPrototypeOf(o) === Object.prototype
const validId = (id: unknown) => typeof id === 'string' && /^[a-zA-Z]+(?:~[1-9]\d*)?$/.test(id) && isBlockType(id.split('~')[0])

// 음성에서 받은 JSON도 같은 경계에서 검사한다. 수량·가격이나 동작 이름을 더 넣은 요청도 거절한다.
export function isCommand(c: unknown): c is WorkspaceCommand {
  if (!object(c) || typeof c.op !== 'string' || !Object.hasOwn(shape, c.op)) return false
  const fields: string[] = shape[c.op as keyof typeof shape]
  if (Object.keys(c).some((key) => key !== 'op' && !fields.includes(key))) return false
  switch (c.op) {
    case 'open':
    case 'add': return isBlockType(c.type)
    case 'close': return validId(c.id)
    case 'place':
      return validId(c.id) && object(c.rect) && Object.keys(c.rect).length > 0 &&
        Object.entries(c.rect).every(([key, n]) => ['x', 'y', 'w', 'h'].includes(key) && Number.isSafeInteger(n))
    case 'beside':
      return validId(c.id) && validId(c.anchor) && (c.side === undefined || c.side === 'left' || c.side === 'right') &&
        (c.match === undefined || typeof c.match === 'boolean')
    case 'pane': return validId(c.id) && Number.isSafeInteger(c.index) && Number(c.index) >= 0
    case 'create':
      return typeof c.preset === 'string' && Object.hasOwn(PRESETS, c.preset) &&
        (c.name === undefined || typeof c.name === 'string' && !!c.name.trim() && c.name.length <= NAME_LENGTH)
    case 'switch': return Number.isSafeInteger(c.tab)
    case 'undo':
    case 'redo': return true
    default: return false
  }
}

export function describeBlocks(items: Item[]) {
  return items.map((item) => {
    const { id, type, x, y, w, h, inside, panes } = item
    const duplicate = id === type && items.some((i) => i !== item && i.type === type)
    return {
      id: duplicate ? id + '~1' : id, type, x, y, w, h, visible: isShown(items, item),
      ...(inside && { parent: inside.id, pane: inside.pane }),
      ...(panes && { activePane: panes.current, paneCount: panes.names.length }),
    }
  })
}

function target(items: Item[], id: string) {
  const matches = isBlockType(id) ? items.filter((i) => i.type === id) : items.filter((i) => i.id === id.replace(/~1$/, ''))
  if (matches.length > 1) throw Error('같은 블록이 여러 개예요. 번호를 지정해 주세요.')
  return matches[0]
}

function check(items: Item[]) {
  for (const i of items) {
    const [w, h] = blockInfo(i.type).min
    const area = areaOf(items, i)
    if (![i.x, i.y, i.w, i.h].every(Number.isSafeInteger) || i.x < 0 || i.y < (area ? 1 : 0) ||
      i.w < w || i.h < h || i.x + i.w > (area?.w ?? GX) || i.y + i.h > (area?.h ?? 999) ||
      (i.type === 'line' && (i.deco?.dir === 'v' ? i.w : i.h) !== 1))
      throw Error('블록을 놓을 공간이 부족하거나 최소 크기보다 작아요.')
  }
  return items
}

function arrange(items: Item[], command: Extract<BlockCommand, { op: 'place' | 'beside' }>, item: Item) {
  const group = items.filter((i) => groupKey(i) === groupKey(item))
  if (command.op === 'place') {
    for (const key of ['x', 'y', 'w', 'h'] as const) if (command.rect[key] !== undefined) item[key] = command.rect[key]
    pack(group, item)
    return check(items)
  }
  const anchor = target(items, command.anchor)
  if (!anchor || anchor === item || !group.includes(anchor) || !isShown(items, anchor))
    throw Error('같은 영역에 보이는 다른 블록을 기준으로 지정해 주세요.')
  if ([anchor, item].some((i) => String(i.type) === 'order') && (anchor.symbol || item.symbol))
    throw Error('주문과 종목이 고정된 블록은 나란히 놓지 않아요.')
  const width = areaOf(items, item)?.w ?? GX
  if (command.match) {
    const [w, h] = blockInfo(item.type).min
    item.w = anchor.w = Math.max(w, anchor.w)
    item.h = anchor.h = Math.max(h, anchor.h)
  }
  const total = item.w + anchor.w
  const left = command.side === 'left' || (!command.side && anchor.x + total > width)
  const paired = item.y === anchor.y && (item.x + item.w === anchor.x || anchor.x + anchor.w === item.x)
  const desired = paired ? Math.min(item.x, anchor.x) : left ? anchor.x - item.w : anchor.x
  const x = Math.min(width - total, Math.max(0, desired))
  item.x = left ? x : x + anchor.w
  anchor.x = left ? x + item.w : x
  item.y = anchor.y
  const pair = { x, y: item.y, w: total, h: Math.max(item.h, anchor.h) }
  pack(group.filter((i) => i !== item && i !== anchor), pair)
  return check(items)
}

// 호출자가 받은 원본은 고치지 않는다. 검증을 마친 뒤에만 commitItems로 한 번 저장한다.
export function editBlocks(start: Item[], command: BlockCommand): Item[] {
  if (!isCommand(command)) throw Error('지원하지 않는 블록 명령이에요.')
  let items = structuredClone(start)
  if (command.op === 'open' || command.op === 'add') {
    const opened = command.op === 'open' && target(items, command.type)
    if (opened) return opened.inside ? openPane(items, opened.inside.id, opened.inside.pane) : items
    const added = addBlock(items, command.type, { followed: '', watched: [] })
    if (!added) throw Error('이미 있는 블록이에요.')
    return check(added.items)
  }
  if (!('id' in command)) throw Error('블록을 선택해 주세요.')
  if (command.op === 'beside' && isBlockType(command.id) && !target(items, command.id))
    items = addBlock(items, command.id, { followed: '', watched: [] })?.items ?? items
  const item = target(items, command.id)
  if (!item) throw Error('해당 블록이 없어요.')
  if (command.op === 'close') {
    if (childrenOf(items, item.id).length) throw Error('안쪽 블록을 먼저 밖으로 옮겨 주세요.')
    return removeBlock(items, item.id)
  }
  if (command.op === 'pane') {
    if (!item.panes?.names[command.index]) throw Error('안쪽 탭을 찾지 못했어요.')
    return openPane(items, item.id, command.index)
  }
  return arrange(items, command, item)
}

export function createUiAgent(available: () => boolean) {
  const inspect = () => ({
    maxTabs: MAX_TABS, presets: Object.keys(PRESETS), grid: { columns: GX, maxRows: 999 },
    catalog: (Object.keys(BLOCKS) as BlockType[]).map((type) => {
      const { min: [w, h], name, many } = blockInfo(type)
      return { type, label: name, min: { w, h }, multiple: !!many }
    }),
    tabs: available() ? getTabs().list.map((t) => ({ id: t.id, active: t.id === getTabs().current, blocks: describeBlocks(t.items) })) : [],
  })

  function execute(command: unknown): Result {
    if (!isCommand(command)) return { ok: false, message: '지원하지 않는 블록 명령이에요.' }
    if (!available()) return { ok: false, message: '로그인 후 확인 창이나 배치 편집을 닫고 다시 말씀해 주세요.' }
    const tabs = getTabs()
    const tab = currentTab(tabs)
    try {
      if (command.op === 'create') {
        const next = addTab(tabs, command.name || PRESETS[command.preset].name, presetItems(command.preset))
        if (next === tabs) return { ok: false, message: '탭이 가득 찼어요.' }
        setTabs(next)
      } else if (command.op === 'switch') {
        if (!tabs.list.some((t) => t.id === command.tab)) return { ok: false, message: '탭을 찾지 못했어요.' }
        setTabs({ ...tabs, current: command.tab })
      } else if (!tab) return { ok: false, message: '먼저 내 탭을 만들어 주세요.' }
      else if (command.op === 'undo' || command.op === 'redo') {
        if (!canStep(tab.id)[command.op]) return { ok: false, message: '더 바꿀 배치가 없어요.' }
        stepItems(tab.id, command.op === 'redo')
      } else if ('id' in command || 'type' in command) commitItems(tab.id, editBlocks(tab.items, command))
      return { ok: true, current: getTabs().current }
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : '배치를 바꾸지 못했어요.' }
    }
  }
  return Object.freeze({ inspect, execute })
}
