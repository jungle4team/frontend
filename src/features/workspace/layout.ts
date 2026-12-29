// 내 탭 블록의 자리. 화면을 가로 48칸, 세로 24칸으로 나눠 x, y, w, h로 적는다. 넘치면 아래로 길어진다

import type { Deco } from './deco'

export const GX = 48
export const GY = 24

type Size = readonly [width: number, height: number]
type Info = {
  name: string
  about: string
  group: '꾸미기' | '종목' | '브리핑' | '내 계좌'
  min: Size
  /** 처음 놓을 때의 크기 */
  size: Size
  /** 여러 개 놓을 수 있다 */
  many?: boolean
}

export const BLOCKS = {
  txt: { name: '글', about: '제목과 메모. 크기, 색, 정렬', group: '꾸미기', min: [3, 1], size: [16, 2], many: true },
  line: { name: '구분선', about: '가로·세로 선으로 나누기', group: '꾸미기', min: [1, 1], size: [24, 1], many: true },
  tabs: { name: '탭 나누기', about: '탭을 누르면 안의 블록이 바뀜', group: '꾸미기', min: [12, 5], size: [24, 14], many: true },
  chart: { name: '차트', about: '봉 차트, 지표, 그리기', group: '종목', min: [14, 9], size: [24, 14], many: true },
  watch: { name: '관심 종목', about: '관심·보유·최근·순위', group: '종목', min: [6, 5], size: [10, 12] },
  book: { name: '호가', about: '팔려는 값과 사려는 값', group: '종목', min: [6, 7], size: [11, 12], many: true },
  order: { name: '주문', about: '지정가로 사고팔기', group: '종목', min: [9, 12], size: [12, 16] },
  brIdx: { name: '시장 지표', about: '코스피, 환율, 금리', group: '브리핑', min: [12, 4], size: [48, 4] },
  brFlow: { name: '투자자별 순매수', about: '개인·외국인·기관', group: '브리핑', min: [10, 8], size: [16, 11] },
  brSum: { name: '장 마감 요약', about: '오늘 장을 몇 줄로', group: '브리핑', min: [9, 6], size: [16, 9] },
  brIssue: { name: '이슈', about: '시장 이슈와 내 종목', group: '브리핑', min: [10, 8], size: [16, 14] },
  brNews: { name: '뉴스·공시', about: '기사와 공시 찾기', group: '브리핑', min: [12, 8], size: [18, 14] },
  brCal: { name: '주요 일정', about: '실적과 공시 일정', group: '브리핑', min: [9, 7], size: [12, 14] },
  acSum: { name: '계좌 요약', about: '총자산과 평가 손익', group: '내 계좌', min: [14, 4], size: [24, 5] },
  acHold: { name: '보유 종목', about: '종목별 수량과 손익', group: '내 계좌', min: [14, 6], size: [24, 11] },
  acOrd: { name: '오늘 주문', about: '대기와 체결 내역', group: '내 계좌', min: [12, 7], size: [24, 10] },
} as const satisfies Record<string, Info>

export type BlockType = keyof typeof BLOCKS
export const blockInfo = (type: BlockType): Info => BLOCKS[type]
export const isBlockType = (value: unknown): value is BlockType => typeof value === 'string' && Object.hasOwn(BLOCKS, value)

export type Rect = { x: number; y: number; w: number; h: number }

export type Item = Rect & {
  /** 첫 블록은 종류 이름 그대로, 둘째부터 'chart~2' */
  id: string
  type: BlockType
  /** 차트와 호가가 따로 고른 종목. 없으면 지금 보는 종목을 따라간다 */
  symbol?: string
  /** 차트의 봉 주기 */
  frame?: string
  /** 글과 구분선의 내용과 모양 */
  deco?: Deco
  /** 탭 나누기의 안쪽 탭 */
  panes?: Panes
  /** 탭 나누기 안에 담긴 블록. x, y는 그 영역의 왼쪽 위부터 센다 */
  inside?: { id: string; pane: number }
}

export type Panes = { names: string[]; current: number; color?: string }

export const PANE_MAX = 6
export const PANE_NAME = 10
export const PANE_COLORS = [
  { value: '', label: '영역 회색' },
  { value: 'blue', label: '영역 파랑' },
  { value: 'green', label: '영역 초록' },
  { value: 'yellow', label: '영역 노랑' },
  { value: 'pink', label: '영역 분홍' },
]
export const newPanes = (): Panes => ({ names: ['탭 1', '탭 2'], current: 0 })

/** 주문과 관련된 블록은 가려지지 않게 영역 밖에만 둔다 */
const OUTSIDE = new Set<BlockType>(['order', 'acOrd', 'tabs'])
export const canGoInside = (type: BlockType) => !OUTSIDE.has(type)

export const areaOf = (items: Item[], item: Item) => (item.inside ? items.find((each) => each.id === item.inside!.id) : undefined)
export const childrenOf = (items: Item[], id: string) => items.filter((item) => item.inside?.id === id)
/** 겹침은 같은 영역의 같은 탭끼리만 따진다 */
export const groupKey = (item: Item) => (item.inside ? `${item.inside.id}:${item.inside.pane}` : '')

/** 화면 격자에서의 자리 */
export function absOf(items: Item[], item: Item): Rect {
  const area = areaOf(items, item)
  return area ? { x: area.x + item.x, y: area.y + item.y, w: item.w, h: item.h } : item
}

/** 열어 둔 탭에 있어 지금 보이는지 */
export const isShown = (items: Item[], item: Item) => !item.inside || areaOf(items, item)?.panes?.current === item.inside.pane

/** 종목을 따로 고를 수 있는 블록. 주문은 늘 지금 보는 종목이다 */
export const ownable = (type: BlockType) => type === 'chart' || type === 'book'

/** 지금 보는 종목을 따라가는 블록 */
export const follows = (item: Item) => item.type === 'order' || (ownable(item.type) && !item.symbol)

export const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

const byPosition = (a: Rect, b: Rect) => a.y - b.y || a.x - b.x

/** 겹친 블록만 아래로 밀고 빈 곳은 그대로 둔다. first는 제자리를 지키는 블록 */
export function pack<T extends Rect>(items: T[], first?: T): T[] {
  const placed: T[] = first ? [first] : []
  for (const item of items.filter((other) => other !== first).sort(byPosition)) {
    let hit: T | undefined
    while ((hit = placed.find((other) => overlaps(item, other)))) item.y = hit.y + hit.h
    placed.push(item)
  }
  return items
}

/** 새 블록이 들어갈 첫 빈자리. 다른 블록은 밀지 않고, 없으면 맨 아래. width와 top은 놓일 판의 너비와 맨 윗줄 */
export function spot(items: Rect[], w: number, h: number, width = GX, top = 0): Rect {
  const wide = Math.min(w, width)
  const end = Math.max(top, ...items.map((item) => item.y + item.h))
  for (let y = top; y < end; y++)
    for (let x = 0; x + wide <= width; x++) {
      const rect = { x, y, w: wide, h }
      if (!items.some((item) => overlaps(rect, item))) return rect
    }
  return { x: 0, y: end, w: wide, h }
}

export function nextId(items: Item[], type: BlockType): string {
  let id: string = type
  for (let n = 2; items.some((item) => item.id === id); n++) id = `${type}~${n}`
  return id
}

/** 화면에 필요한 줄 수. 24줄보다 적게는 줄지 않는다. 영역 안의 블록은 영역 안에 들어 있다 */
export const rowsOf = (items: Item[]) => Math.max(GY, ...items.filter((item) => !item.inside).map((item) => item.y + item.h))

/** 좁은 화면에서 쌓는 순서. 영역 안의 블록은 그 영역 바로 뒤에 */
export function inReadingOrder(items: Item[]): Item[] {
  const inner = (id: string) => childrenOf(items, id).sort(byPosition)
  return items
    .filter((item) => !item.inside)
    .sort(byPosition)
    .flatMap((item) => (item.type === 'tabs' ? [item, ...inner(item.id)] : [item]))
}

const at = (type: BlockType, x: number, y: number, w: number, h: number): Item => ({ id: type, type, x, y, w, h })

export const PRESETS = {
  blank: { label: '빈 탭', name: '새 탭', about: '블록을 직접 골라 담기', items: [] },
  mix: {
    label: '한눈에 보기',
    name: '한눈에 보기',
    about: '시장, 차트, 주문, 내 주식',
    items: [at('brIdx', 0, 0, 48, 4), at('watch', 0, 4, 9, 20), at('chart', 9, 4, 27, 12), at('order', 36, 4, 12, 20), at('acHold', 9, 16, 17, 8), at('brIssue', 26, 16, 10, 8)],
  },
  watch: {
    label: '종목 살피기',
    name: '종목 살피기',
    about: '관심종목, 차트, 호가',
    items: [at('watch', 0, 0, 10, 24), at('chart', 10, 0, 27, 24), at('book', 37, 0, 11, 24)],
  },
  open: {
    label: '장 시작 전',
    name: '장 시작 전',
    about: '지수, 요약, 뉴스, 일정',
    items: [at('brIdx', 0, 0, 48, 4), at('brSum', 0, 4, 16, 9), at('brFlow', 0, 13, 16, 11), at('brNews', 16, 4, 20, 20), at('brCal', 36, 4, 12, 20)],
  },
  brief: {
    label: '브리핑 그대로',
    name: '브리핑',
    about: '시그널, 이슈, 뉴스, 일정',
    items: [at('brIdx', 0, 0, 48, 4), at('brFlow', 0, 4, 16, 10), at('brSum', 0, 14, 16, 10), at('brIssue', 16, 4, 16, 20), at('brNews', 32, 4, 16, 12), at('brCal', 32, 16, 16, 8)],
  },
  account: {
    label: '내 계좌 그대로',
    name: '내 계좌',
    about: '요약, 보유, 오늘 주문',
    items: [at('acSum', 0, 0, 48, 5), at('acHold', 0, 5, 48, 10), at('acOrd', 0, 15, 48, 9)],
  },
} as const satisfies Record<string, { label: string; name: string; about: string; items: readonly Item[] }>

export type PresetId = keyof typeof PRESETS
export const presetItems = (id: PresetId): Item[] => PRESETS[id].items.map((item) => ({ ...item }))
