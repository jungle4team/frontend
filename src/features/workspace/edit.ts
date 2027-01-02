// 블록을 옮기고 크기를 바꿀 때의 자리 규칙. 화면과 상관없는 계산만 하고, 받은 배치는 고치지 않는다
import { isDeco } from './deco'
import { absOf, areaOf, blockInfo, canGoInside, childrenOf, groupKey, GX, GY, inReadingOrder, newPanes, nextId, overlaps, PANE_MAX, PANE_NAME, pack, spot, type BlockType, type Item, type Panes } from './layout'

export type Edge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'
export const EDGES: readonly Edge[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const clone = (items: Item[]) => items.map((item) => ({ ...item }))
/** 받침이 있으면 '과', 없으면 '와' */
const withAnd = (word: string) => word + ((word.charCodeAt(word.length - 1) - 0xac00) % 28 ? '과' : '와')

/** 블록이 놓이는 판. 영역 안에서는 맨 윗줄이 탭 줄이라 한 칸 아래부터다 */
type Board = { w: number; top: number; h: number }
const boardOf = (area?: Item): Board => (area ? { w: area.w, top: 1, h: area.h } : { w: GX, top: 0, h: GY })
const siblingsOf = (items: Item[], item: Item) => items.filter((each) => groupKey(each) === groupKey(item))

/** 가장 작은 크기. 영역은 안의 블록보다 작아질 수 없다 */
function minOf(items: Item[], item: Item): [number, number] {
  const [w, h] = blockInfo(item.type).min
  const inner = item.type === 'tabs' ? childrenOf(items, item.id) : []
  return [Math.max(w, ...inner.map((each) => each.x + each.w)), Math.max(h, ...inner.map((each) => each.y + each.h))]
}

/** 안의 블록이 넘치면 영역을 늘리고, 바깥 블록끼리 겹친 것을 아래로 민다. act는 방금 옮긴 블록 */
function settle(items: Item[], act?: Item) {
  for (const area of items) {
    if (area.type !== 'tabs') continue
    const [w, h] = minOf(items, area)
    area.w = Math.max(area.w, w)
    area.h = Math.max(area.h, h)
    area.x = Math.min(area.x, GX - area.w)
  }
  const top = items.filter((item) => !item.inside)
  const own = act && (areaOf(items, act) ?? act)
  pack(top, own && top.includes(own) ? own : undefined)
  return items
}

// 다른 블록 위에 놓을 때: 좌우 가장자리는 반씩 나눠 나란히, 가운데는 자리 바꾸기, 위아래는 그 줄에 끼우기. items와 start는 같은 판의 블록만
function dock(all: Item[], items: Item[], start: Item[], item: Item, origin: Item, isNew: boolean, gx: number, gy: number, board: Board): string {
  const under = start.find((other) => other.id !== item.id && other.type !== 'line' && gx >= other.x && gx < other.x + other.w && gy >= other.y && gy < other.y + other.h)
  if (!under) return ''
  const other = items.find((each) => each.id === under.id)!
  const [minW, minH] = minOf(all, item)
  const [otherW, otherH] = minOf(all, other)
  const u = (gx - under.x) / under.w
  const v = (gy - under.y) / under.h
  const name = blockInfo(other.type).name
  const half = Math.floor(under.w / 2)
  const rest = under.w - half
  if ((u < 0.25 || u > 0.75) && Math.min(half, rest) >= Math.max(minW, otherW)) {
    const left = u < 0.25
    Object.assign(item, { x: left ? under.x : under.x + half, y: under.y, w: left ? half : rest, h: Math.max(under.h, minH) })
    Object.assign(other, { x: left ? under.x + half : under.x, w: left ? rest : half })
    pack(items)
    return `${name} ${left ? '왼쪽' : '오른쪽'}에 나란히`
  }
  if (!isNew && v > 0.25 && v < 0.75 && under.w >= Math.min(minW, origin.w) && origin.w >= Math.min(otherW, under.w)) {
    const mine = Math.max(under.w, minW)
    const theirs = Math.max(origin.w, otherW)
    Object.assign(item, { x: Math.min(under.x, board.w - mine), y: under.y, w: mine, h: Math.max(under.h, minH) })
    Object.assign(other, { x: Math.min(origin.x, board.w - theirs), y: origin.y, w: theirs, h: Math.max(origin.h, otherH) })
    pack(items)
    return `${withAnd(name)} 자리 바꾸기`
  }
  const up = v < 0.5
  const w = clamp(under.w, minW, board.w)
  const h = Math.max(origin.h, minH)
  Object.assign(item, { x: Math.min(under.x, board.w - w), y: up ? under.y : under.y + under.h, w, h })
  // 위에 빈 공간이 있으면 밀지 않고 거기에 넣는다
  if (up && under.y - h >= board.top) {
    item.y = under.y - h
    if (items.some((each) => each !== item && overlaps(item, each))) item.y = under.y
  }
  pack(items, item)
  return `${name} ${up ? '위' : '아래'}에 끼우기`
}

/** 가리키는 칸이 탭 줄 아래인 영역. 주문 블록과 영역은 들어가지 않는다 */
const areaAt = (items: Item[], item: Item, { x, y }: { x: number; y: number }) =>
  canGoInside(item.type)
    ? items.find((area) => area !== item && area.type === 'tabs' && x >= area.x && x < area.x + area.w && y >= area.y + 1 && y < area.y + area.h && blockInfo(item.type).min[0] <= area.w)
    : undefined

/**
 * 블록을 끌어 놓는 자리. start는 끌기 전 배치, point는 가리키는 칸, corner는 따라오는 블록의 왼쪽 위(둘 다 화면 격자).
 * moving이 start에 없으면 목록에서 새로 끌어 온 블록이다
 */
export function dragTo(start: Item[], moving: Item, point: { x: number; y: number }, corner: { x: number; y: number }) {
  const isNew = !start.some((item) => item.id === moving.id)
  const items = clone(start)
  let item = items.find((each) => each.id === moving.id)
  if (!item) items.push((item = { ...moving }))
  const area = areaAt(items, item, point)
  const was = groupKey(item)
  if (area) item.inside = { id: area.id, pane: area.panes?.current ?? 0 }
  else delete item.inside
  const moved = !isNew && groupKey(item) !== was
  const board = boardOf(area)
  const ox = area?.x ?? 0
  const oy = area?.y ?? 0
  item.w = Math.min(item.w, board.w)
  const group = siblingsOf(items, item)
  let hint = dock(items, group, start.filter((each) => groupKey(each) === groupKey(item!)), item, moving, isNew || moved, point.x - ox, point.y - oy, board)
  if (!hint) {
    item.x = clamp(Math.round(corner.x - ox), 0, board.w - item.w)
    item.y = Math.max(board.top, Math.round(corner.y - oy))
    pack(group, item)
    if (area && (isNew || moved)) hint = '탭 나누기 안에 넣기'
    else if (moved) hint = '영역 밖으로 빼기'
  }
  settle(items, item)
  return { items, hint }
}

// 늘어나는 변이 to까지 갈 때 걸리는 블록은 줄일 수 있으면 줄이고, 최소 크기면 옆으로 밀어낸다. 돌려주는 값은 실제로 간 자리
function shove(all: Item[], others: Item[], origin: Item, dir: 'e' | 'w' | 'n', to: number, bound: number): number {
  const sideways = dir !== 'n'
  const sign = dir === 'e' ? 1 : -1
  const [pos, len, cross, across] = sideways ? (['x', 'w', 'y', 'h'] as const) : (['y', 'h', 'x', 'w'] as const)
  const near = (item: Item) => (sign > 0 ? item[pos] : -(item[pos] + item[len]))
  const far = (item: Item) => (sign > 0 ? item[pos] + item[len] : -item[pos])
  const inLine = (a: Item, b: Item) => a[cross] < b[cross] + b[across] && b[cross] < a[cross] + a[across]
  const from = far(origin)
  const ahead = others.filter((item) => near(item) >= from).sort((a, b) => near(a) - near(b))
  for (let edge = sign * to; edge > from; edge--) {
    const movers = [{ item: origin, from, to: edge }]
    const changes: [Item, number, number][] = []
    let fits = true
    for (const item of ahead) {
      const start = Math.max(near(item), ...movers.filter((m) => m.from <= near(item) && inLine(m.item, item)).map((m) => m.to))
      if (start === near(item)) continue
      const size = Math.max(Math.min(item[len], minOf(all, item)[sideways ? 0 : 1]), far(item) - start)
      if (start + size > sign * bound) {
        fits = false
        break
      }
      changes.push([item, start, size])
      if (start + size > far(item)) movers.push({ item, from: far(item), to: start + size })
    }
    if (!fits) continue
    for (const [item, start, size] of changes) {
      item[pos] = (sign > 0 ? start : -(start + size)) || 0
      item[len] = size
    }
    return sign * edge || 0
  }
  return sign * Math.min(sign * to, from) || 0
}

/** 크기 조절. 줄이면 그 블록만 줄고 빈칸이 남는다. 늘려서 다른 블록에 닿으면 좌우와 위는 그 블록이 자리를 내주고, 아래는 밀어낸다. (tx, ty)는 끄는 변이 갈 칸(그 블록이 놓인 판에서) */
export function resizeTo(start: Item[], id: string, edge: Edge, tx: number, ty: number): Item[] {
  const items = clone(start)
  const item = items.find((each) => each.id === id)!
  const origin = start.find((each) => each.id === id)!
  const board = boardOf(areaOf(items, item))
  const group = siblingsOf(items, item)
  const others = group.filter((each) => each !== item)
  const [minW, minH] = minOf(items, item)
  if (edge.includes('e')) item.w = shove(items, others, origin, 'e', clamp(tx, origin.x + minW, board.w), board.w) - origin.x
  if (edge.includes('w')) {
    item.x = shove(items, others, origin, 'w', clamp(tx, 0, origin.x + origin.w - minW), 0)
    item.w = origin.x + origin.w - item.x
  }
  if (edge.includes('s')) item.h = clamp(ty, origin.y + minH, origin.y + 2 * GY) - origin.y
  if (edge.includes('n')) {
    item.y = shove(items, others, origin, 'n', clamp(ty, board.top, origin.y + origin.h - minH), board.top)
    item.h = origin.y + origin.h - item.y
  }
  pack(group, item)
  return settle(items, item)
}

/** 화살표로 한 칸 옮기기 */
export function nudge(start: Item[], id: string, dx: number, dy: number): Item[] {
  const items = clone(start)
  const item = items.find((each) => each.id === id)!
  const board = boardOf(areaOf(items, item))
  item.x = clamp(item.x + dx, 0, board.w - item.w)
  item.y = Math.max(board.top, item.y + dy)
  pack(siblingsOf(items, item), item)
  return settle(items, item)
}

/** Shift+화살표로 한 칸 늘리거나 줄이기. 오른쪽 끝에 붙어 있으면 왼쪽으로 늘린다 */
export function grow(start: Item[], id: string, dw: number, dh: number): Item[] {
  const item = start.find((each) => each.id === id)!
  if (!dw) return resizeTo(start, id, 's', 0, item.y + item.h + dh)
  if (dw > 0 && item.x + item.w >= boardOf(areaOf(start, item)).w) return resizeTo(start, id, 'w', item.x - dw, 0)
  return resizeTo(start, id, 'e', item.x + item.w + dw, 0)
}

/** 글과 선은 늘리지 않는다 */
const isFlat = (item: Item) => item.type === 'txt' || item.type === 'line'

function fillBoard(items: Item[], board: Board) {
  const inOrder = () => [...items].sort((a, b) => a.y - b.y || a.x - b.x)
  const hits = (item: Item, list: Item[]) => list.some((each) => each !== item && overlaps(item, each))
  const up: Item[] = []
  for (const item of inOrder()) {
    while (item.y > board.top) {
      item.y--
      if (hits(item, up)) {
        item.y++
        break
      }
    }
    up.push(item)
  }
  for (const item of inOrder()) {
    if (isFlat(item)) continue
    while (item.x + item.w < board.w) {
      item.w++
      if (hits(item, items)) {
        item.w--
        break
      }
    }
    while (item.x > 0) {
      item.x--
      item.w++
      if (hits(item, items)) {
        item.x++
        item.w--
        break
      }
    }
  }
  const bottom = Math.max(board.h, ...items.map((item) => item.y + item.h))
  for (const item of inOrder()) {
    if (isFlat(item)) continue
    const end = item.y + item.h
    const below = items.filter((each) => each !== item && each.x < item.x + item.w && item.x < each.x + each.w && each.y >= end).map((each) => each.y)
    item.h += (below.length ? Math.min(...below) : bottom - end <= 12 ? bottom : end) - end
  }
  pack(items)
}

/** 위로 붙이고, 옆 빈칸은 너비로, 아래 블록과의 틈과 바닥 높이 차이(12칸까지)는 높이로 메운다. 영역 안도 탭마다 채운다 */
export function fill(start: Item[]): Item[] {
  const items = clone(start)
  fillBoard(
    items.filter((item) => !item.inside),
    boardOf(),
  )
  for (const key of new Set(items.filter((item) => item.inside).map(groupKey))) {
    const group = items.filter((item) => groupKey(item) === key)
    fillBoard(group, boardOf(areaOf(items, group[0])))
  }
  return settle(items)
}

/** 둘째 차트와 호가에는 아직 안 보고 있는 관심 종목을 먼저 보여 준다 */
export type Seen = { followed: string; watched: string[] }

function spare(items: Item[], type: BlockType, { followed, watched }: Seen) {
  const used = new Set(items.filter((item) => item.type === type).map((item) => item.symbol ?? followed))
  return watched.find((symbol) => !used.has(symbol))
}

/** 첫 빈자리에 블록을 넣는다. 고른 탭 나누기(into)에 들어갈 수 있으면 열어 둔 탭에 넣는다. 하나만 두는 블록이 이미 있으면 null */
export function addBlock(start: Item[], type: BlockType, seen: Seen, into?: string): { items: Item[]; added: Item } | null {
  const info = blockInfo(type)
  const has = start.some((item) => item.type === type)
  if (has && !info.many) return null
  const items = clone(start)
  const area = items.find((item) => item.id === into && item.type === 'tabs' && canGoInside(type) && info.min[0] <= item.w)
  const inside = area && { id: area.id, pane: area.panes?.current ?? 0 }
  const board = boardOf(area)
  const group = items.filter((item) => groupKey(item) === (inside ? `${inside.id}:${inside.pane}` : ''))
  const symbol = has && !isDeco(type) ? spare(items, type, seen) : undefined
  const added: Item = {
    id: nextId(items, type),
    type,
    ...spot(group, Math.min(info.size[0], board.w), info.size[1], board.w, board.top),
    ...(symbol && { symbol }),
    ...(type === 'tabs' && { panes: newPanes() }),
    ...(inside && { inside }),
  }
  items.push(added)
  settle(items, added)
  return { items, added }
}

/** 같은 블록을 같은 크기로 하나 더. 영역은 안의 블록까지 */
export function copyBlock(start: Item[], id: string, seen: Seen): { items: Item[]; added: Item } | null {
  const items = clone(start)
  const source = items.find((item) => item.id === id)
  if (!source || !blockInfo(source.type).many) return null
  const board = boardOf(areaOf(items, source))
  const symbol = isDeco(source.type) ? undefined : (source.symbol ?? spare(items, source.type, seen))
  const added: Item = { ...source, id: nextId(items, source.type), ...spot(siblingsOf(items, source), source.w, source.h, board.w, board.top), ...(symbol && { symbol }) }
  const inner = childrenOf(items, id)
  items.push(added)
  for (const child of inner) items.push({ ...child, id: nextId(items, child.type), inside: { id: added.id, pane: child.inside!.pane } })
  settle(items, added)
  return { items, added }
}

/** 영역을 빼면 안의 블록도 함께 빠진다 */
export const removeBlock = (items: Item[], id: string) => items.filter((item) => item.id !== id && item.inside?.id !== id)

/** 구분선의 방향을 바꾼다. 길이는 그대로 두되 너무 짧거나 길지 않게 */
export function turnLine(start: Item[], id: string, dir: 'h' | 'v'): Item[] {
  const items = clone(start)
  const item = items.find((each) => each.id === id)!
  if ((item.deco?.dir ?? 'h') === dir) return start
  const board = boardOf(areaOf(items, item))
  const long = Math.max(item.w, item.h)
  item.w = dir === 'v' ? 1 : clamp(long, Math.min(12, board.w), board.w)
  item.h = dir === 'v' ? clamp(long, 6, GY) : 1
  item.x = Math.min(item.x, board.w - item.w)
  item.deco = { ...item.deco, dir: dir === 'v' ? 'v' : undefined }
  pack(siblingsOf(items, item), item)
  return settle(items, item)
}

/** 탭 나누기 밖에 놓여 있어 안에 넣을 수 있는 블록 */
export const movable = (items: Item[], areaId: string) => {
  const area = items.find((item) => item.id === areaId)
  return area ? inReadingOrder(items).filter((item) => !item.inside && canGoInside(item.type) && blockInfo(item.type).min[0] <= area.w) : []
}

/** 빈 탭이면 놓여 있던 순서대로 줄을 맞춰 영역을 채우고, 블록이 있으면 빈자리에 넣는다. 모자라면 영역이 늘어난다 */
export function moveInto(start: Item[], areaId: string, ids: string[]): Item[] {
  const items = clone(start)
  const got = movable(items, areaId).filter((item) => ids.includes(item.id))
  const area = items.find((item) => item.id === areaId)
  if (!area || !got.length) return start
  const inside = { id: areaId, pane: area.panes?.current ?? 0 }
  const board = boardOf(area)
  const here = items.filter((item) => item.inside?.id === areaId && item.inside.pane === inside.pane)
  const main = here.length ? [] : got.filter((item) => !isFlat(item))
  const rows: Item[][] = []
  for (const item of main) {
    const row = rows.at(-1)
    if (row && row.reduce((sum, each) => sum + minOf(items, each)[0], 0) + minOf(items, item)[0] <= board.w) row.push(item)
    else rows.push([item])
  }
  let y = board.top
  rows.forEach((row, index) => {
    const height = Math.max(...row.map((item) => minOf(items, item)[1]), Math.floor((board.h - y) / (rows.length - index)))
    const room = board.w - row.reduce((sum, item) => sum + minOf(items, item)[0], 0)
    const total = row.reduce((sum, item) => sum + item.w, 0)
    let x = 0
    row.forEach((item, at) => {
      const width = at === row.length - 1 ? board.w - x : minOf(items, item)[0] + Math.floor((room * item.w) / total)
      Object.assign(item, { x, y, w: width, h: height })
      x += width
    })
    y += height
    here.push(...row)
  })
  for (const item of got) {
    if (main.includes(item)) continue
    const size = spot(here, Math.min(item.w, board.w), Math.min(item.h, Math.max(minOf(items, item)[1], board.h - board.top)), board.w, board.top)
    Object.assign(item, size)
    here.push(item)
  }
  for (const item of got) item.inside = inside
  return settle(items)
}

const changePanes = (items: Item[], areaId: string, change: (panes: Panes) => Panes) => items.map((item) => (item.id === areaId && item.panes ? { ...item, panes: change(item.panes) } : item))

export const openPane = (items: Item[], areaId: string, pane: number) => changePanes(items, areaId, (panes) => ({ ...panes, current: pane }))
export const renamePane = (items: Item[], areaId: string, name: string) =>
  changePanes(items, areaId, (panes) => ({ ...panes, names: panes.names.map((each, at) => (at === panes.current ? name.trim().slice(0, PANE_NAME) || each : each)) }))
export const colorPane = (items: Item[], areaId: string, color: string) => changePanes(items, areaId, ({ names, current }) => ({ names, current, ...(color && { color }) }))
export const addPane = (items: Item[], areaId: string) =>
  changePanes(items, areaId, (panes) => (panes.names.length >= PANE_MAX ? panes : { ...panes, names: [...panes.names, `탭 ${panes.names.length + 1}`], current: panes.names.length }))

/** 열어 둔 탭과 그 안의 블록을 뺀다. 탭은 둘 아래로 줄지 않는다 */
export function removePane(items: Item[], areaId: string): Item[] {
  const panes = items.find((item) => item.id === areaId)?.panes
  if (!panes || panes.names.length <= 2) return items
  const gone = panes.current
  const kept = items
    .filter((item) => !(item.inside?.id === areaId && item.inside.pane === gone))
    .map((item) => (item.inside?.id === areaId && item.inside.pane > gone ? { ...item, inside: { id: areaId, pane: item.inside.pane - 1 } } : item))
  return changePanes(kept, areaId, (each) => ({ ...each, names: each.names.filter((_, at) => at !== gone), current: Math.max(0, gone - 1) }))
}

/** 모음의 블록을 자리째로 빈 곳에 넣는다. 하나만 두는 블록이 이미 있으면 빼고 넣는다. 넣을 게 없으면 null */
export function insertSet(start: Item[], set: readonly Item[]): { items: Item[]; added: Item[] } | null {
  const items = clone(start)
  const ids = new Map<string, string>()
  const added: Item[] = []
  // 영역을 먼저 넣어야 담긴 블록이 새 번호를 따라간다
  for (const source of [...set].sort((a, b) => Number(!!a.inside) - Number(!!b.inside))) {
    if (!blockInfo(source.type).many && items.some((item) => item.type === source.type)) continue
    const area = source.inside && ids.get(source.inside.id)
    if (source.inside && !area) continue
    const item: Item = { ...source, id: nextId([...items, ...added], source.type), ...(area && { inside: { id: area, pane: source.inside!.pane } }) }
    ids.set(source.id, item.id)
    added.push(item)
  }
  const top = added.filter((item) => !item.inside)
  if (!top.length) return null
  // 모음 안의 자리 관계는 그대로 두고 통째로 옮긴다
  const left = Math.min(...top.map((item) => item.x))
  const up = Math.min(...top.map((item) => item.y))
  const to = spot(
    items.filter((item) => !item.inside),
    Math.max(...top.map((item) => item.x + item.w)) - left,
    Math.max(...top.map((item) => item.y + item.h)) - up,
  )
  for (const item of top) {
    item.x += to.x - left
    item.y += to.y - up
  }
  items.push(...added)
  settle(items)
  return { items, added }
}

/** 고른 블록으로 모음을 만든다. 영역을 고르면 안의 블록도 담고, 안의 블록만 고르면 밖에 놓인 것처럼 담는다 */
export function pickSet(items: Item[], ids: readonly string[]): Item[] {
  return items
    .filter((item) => ids.includes(item.id) || (item.inside && ids.includes(item.inside.id)))
    .map((item) => {
      if (!item.inside || ids.includes(item.inside.id)) return { ...item }
      const out = { ...item, ...absOf(items, item) }
      delete out.inside
      return out
    })
}

/** 탭 나누기 하나를 안의 블록까지. 왼쪽 위에 놓고 첫 탭을 연 모습으로 */
export function templateOf(items: Item[], areaId: string): Item[] {
  const area = items.find((item) => item.id === areaId)
  if (!area?.panes) return []
  return [{ ...area, x: 0, y: 0, panes: { ...area.panes, current: 0 } }, ...childrenOf(items, areaId).map((item) => ({ ...item }))]
}
