// 블록을 옮기고 크기를 바꿀 때의 자리 규칙. 화면과 상관없는 계산만 하고, 받은 배치는 고치지 않는다
import { isDeco } from './deco'
import { blockInfo, GX, GY, nextId, overlaps, pack, spot, type BlockType, type Item } from './layout'

export type Edge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'
export const EDGES: readonly Edge[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const clone = (items: Item[]) => items.map((item) => ({ ...item }))
const minW = (item: Item) => blockInfo(item.type).min[0]
const minH = (item: Item) => blockInfo(item.type).min[1]
/** 받침이 있으면 '과', 없으면 '와' */
const withAnd = (word: string) => word + ((word.charCodeAt(word.length - 1) - 0xac00) % 28 ? '과' : '와')

// 다른 블록 위에 놓을 때: 좌우 가장자리는 반씩 나눠 나란히, 가운데는 자리 바꾸기, 위아래는 그 줄에 끼우기
function dock(items: Item[], start: Item[], item: Item, origin: Item, isNew: boolean, gx: number, gy: number): string {
  const under = start.find((other) => other.id !== item.id && other.type !== 'line' && gx >= other.x && gx < other.x + other.w && gy >= other.y && gy < other.y + other.h)
  if (!under) return ''
  const other = items.find((each) => each.id === under.id)!
  const u = (gx - under.x) / under.w
  const v = (gy - under.y) / under.h
  const name = blockInfo(other.type).name
  const half = Math.floor(under.w / 2)
  const rest = under.w - half
  if ((u < 0.25 || u > 0.75) && Math.min(half, rest) >= Math.max(minW(item), minW(other))) {
    const left = u < 0.25
    Object.assign(item, { x: left ? under.x : under.x + half, y: under.y, w: left ? half : rest, h: Math.max(under.h, minH(item)) })
    Object.assign(other, { x: left ? under.x + half : under.x, w: left ? rest : half })
    pack(items)
    return `${name} ${left ? '왼쪽' : '오른쪽'}에 나란히`
  }
  if (!isNew && v > 0.25 && v < 0.75 && under.w >= Math.min(minW(item), origin.w) && origin.w >= Math.min(minW(other), under.w)) {
    const mine = Math.max(under.w, minW(item))
    const theirs = Math.max(origin.w, minW(other))
    Object.assign(item, { x: Math.min(under.x, GX - mine), y: under.y, w: mine, h: Math.max(under.h, minH(item)) })
    Object.assign(other, { x: Math.min(origin.x, GX - theirs), y: origin.y, w: theirs, h: Math.max(origin.h, minH(other)) })
    pack(items)
    return `${withAnd(name)} 자리 바꾸기`
  }
  const up = v < 0.5
  const w = clamp(under.w, minW(item), GX)
  const h = Math.max(origin.h, minH(item))
  Object.assign(item, { x: Math.min(under.x, GX - w), y: up ? under.y : under.y + under.h, w, h })
  // 위에 빈 공간이 있으면 밀지 않고 거기에 넣는다
  if (up && under.y - h >= 0) {
    item.y = under.y - h
    if (items.some((each) => each !== item && overlaps(item, each))) item.y = under.y
  }
  pack(items, item)
  return `${name} ${up ? '위' : '아래'}에 끼우기`
}

/**
 * 블록을 끌어 놓는 자리. start는 끌기 전 배치, point는 가리키는 칸, corner는 따라오는 블록의 왼쪽 위.
 * moving이 start에 없으면 목록에서 새로 끌어 온 블록이다
 */
export function dragTo(start: Item[], moving: Item, point: { x: number; y: number }, corner: { x: number; y: number }) {
  const isNew = !start.some((item) => item.id === moving.id)
  const items = clone(start)
  let item = items.find((each) => each.id === moving.id)
  if (!item) items.push((item = { ...moving }))
  const hint = dock(items, start, item, moving, isNew, point.x, point.y)
  if (!hint) {
    item.x = clamp(Math.round(corner.x), 0, GX - item.w)
    item.y = Math.max(0, Math.round(corner.y))
    pack(items, item)
  }
  return { items, hint }
}

// 늘어나는 변이 to까지 갈 때 걸리는 블록은 줄일 수 있으면 줄이고, 최소 크기면 옆으로 밀어낸다. 돌려주는 값은 실제로 간 자리
function shove(others: Item[], origin: Item, dir: 'e' | 'w' | 'n', to: number, bound: number): number {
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
      const size = Math.max(Math.min(item[len], sideways ? minW(item) : minH(item)), far(item) - start)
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

/** 크기 조절. 줄이면 그 블록만 줄고 빈칸이 남는다. 늘려서 다른 블록에 닿으면 좌우와 위는 그 블록이 자리를 내주고, 아래는 밀어낸다. (tx, ty)는 끄는 변이 갈 칸 */
export function resizeTo(start: Item[], id: string, edge: Edge, tx: number, ty: number): Item[] {
  const items = clone(start)
  const item = items.find((each) => each.id === id)!
  const origin = start.find((each) => each.id === id)!
  const others = items.filter((each) => each !== item)
  if (edge.includes('e')) item.w = shove(others, origin, 'e', clamp(tx, origin.x + minW(item), GX), GX) - origin.x
  if (edge.includes('w')) {
    item.x = shove(others, origin, 'w', clamp(tx, 0, origin.x + origin.w - minW(item)), 0)
    item.w = origin.x + origin.w - item.x
  }
  if (edge.includes('s')) item.h = clamp(ty, origin.y + minH(item), origin.y + 2 * GY) - origin.y
  if (edge.includes('n')) {
    item.y = shove(others, origin, 'n', clamp(ty, 0, origin.y + origin.h - minH(item)), 0)
    item.h = origin.y + origin.h - item.y
  }
  return pack(items, item)
}

/** 화살표로 한 칸 옮기기 */
export function nudge(start: Item[], id: string, dx: number, dy: number): Item[] {
  const items = clone(start)
  const item = items.find((each) => each.id === id)!
  item.x = clamp(item.x + dx, 0, GX - item.w)
  item.y = Math.max(0, item.y + dy)
  return pack(items, item)
}

/** Shift+화살표로 한 칸 늘리거나 줄이기. 오른쪽 끝에 붙어 있으면 왼쪽으로 늘린다 */
export function grow(start: Item[], id: string, dw: number, dh: number): Item[] {
  const item = start.find((each) => each.id === id)!
  if (!dw) return resizeTo(start, id, 's', 0, item.y + item.h + dh)
  if (dw > 0 && item.x + item.w >= GX) return resizeTo(start, id, 'w', item.x - dw, 0)
  return resizeTo(start, id, 'e', item.x + item.w + dw, 0)
}

/** 위로 붙이고, 옆 빈칸은 너비로, 아래 블록과의 틈과 바닥 높이 차이(12칸까지)는 높이로 메운다 */
export function fill(start: Item[]): Item[] {
  const items = clone(start)
  const inOrder = () => [...items].sort((a, b) => a.y - b.y || a.x - b.x)
  const hits = (item: Item, list: Item[]) => list.some((each) => each !== item && overlaps(item, each))
  const up: Item[] = []
  for (const item of inOrder()) {
    while (item.y > 0) {
      item.y--
      if (hits(item, up)) {
        item.y++
        break
      }
    }
    up.push(item)
  }
  // 글과 선은 늘리지 않는다
  for (const item of inOrder()) {
    if (isDeco(item.type)) continue
    while (item.x + item.w < GX) {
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
  const bottom = Math.max(GY, ...items.map((item) => item.y + item.h))
  for (const item of inOrder()) {
    if (isDeco(item.type)) continue
    const end = item.y + item.h
    const below = items.filter((each) => each !== item && each.x < item.x + item.w && item.x < each.x + each.w && each.y >= end).map((each) => each.y)
    item.h += (below.length ? Math.min(...below) : bottom - end <= 12 ? bottom : end) - end
  }
  return pack(items)
}

/** 둘째 차트와 호가에는 아직 안 보고 있는 관심 종목을 먼저 보여 준다 */
export type Seen = { followed: string; watched: string[] }

function spare(items: Item[], type: BlockType, { followed, watched }: Seen) {
  const used = new Set(items.filter((item) => item.type === type).map((item) => item.symbol ?? followed))
  return watched.find((symbol) => !used.has(symbol))
}

/** 첫 빈자리에 블록을 넣는다. 하나만 두는 블록이 이미 있으면 null */
export function addBlock(items: Item[], type: BlockType, seen: Seen): { items: Item[]; added: Item } | null {
  const info = blockInfo(type)
  const has = items.some((item) => item.type === type)
  if (has && !info.many) return null
  const symbol = has && !isDeco(type) ? spare(items, type, seen) : undefined
  const added: Item = { id: nextId(items, type), type, ...spot(items, ...info.size), ...(symbol && { symbol }) }
  return { items: [...items, added], added }
}

/** 같은 블록을 같은 크기로 하나 더 */
export function copyBlock(items: Item[], id: string, seen: Seen): { items: Item[]; added: Item } | null {
  const source = items.find((item) => item.id === id)
  if (!source || !blockInfo(source.type).many) return null
  const symbol = isDeco(source.type) ? undefined : (source.symbol ?? spare(items, source.type, seen))
  const added: Item = { ...source, id: nextId(items, source.type), ...spot(items, source.w, source.h), ...(symbol && { symbol }) }
  return { items: [...items, added], added }
}

/** 구분선의 방향을 바꾼다. 길이는 그대로 두되 너무 짧거나 길지 않게 */
export function turnLine(start: Item[], id: string, dir: 'h' | 'v'): Item[] {
  const items = clone(start)
  const item = items.find((each) => each.id === id)!
  if ((item.deco?.dir ?? 'h') === dir) return start
  const long = Math.max(item.w, item.h)
  item.w = dir === 'v' ? 1 : clamp(long, 12, GX)
  item.h = dir === 'v' ? clamp(long, 6, GY) : 1
  item.x = Math.min(item.x, GX - item.w)
  item.deco = { ...item.deco, dir: dir === 'v' ? 'v' : undefined }
  return pack(items, item)
}

export const removeBlock = (items: Item[], id: string) => items.filter((item) => item.id !== id)
