import { beforeEach, expect, it } from 'vitest'
import { createUiAgent, describeBlocks, editBlocks, isCommand } from './control'
import { BLOCKS, blockInfo, overlaps, presetItems, type BlockType } from './layout'
import { canStep, currentTab, getTabs, parseTabs, setTabs } from './tabs'
import { workspaceRequest } from './workspaceRequest'

const agent = createUiAgent(() => true)
beforeEach(() => setTabs(parseTabs(null)))

for (const type of Object.keys(BLOCKS) as BlockType[]) {
  it(type + ' 블록의 조회, 열기, 배치, 닫기', () => {
    expect(agent.execute({ op: 'create', preset: 'blank' }).ok).toBe(true)
    const tab = currentTab(getTabs())!
    const run = (c: unknown) => { expect(agent.execute(c).ok).toBe(true) }
    run({ op: 'open', type })
    const [w, h] = blockInfo(type).min
    run({ op: 'place', id: type, rect: { x: 1, y: 1, w, h } })
    expect(agent.inspect().tabs.find((t) => t.id === tab.id)?.blocks[0]).toMatchObject({ type, x: 1, y: 1, w, h })
    run({ op: 'close', id: type })
    expect(currentTab(getTabs())!.items).toEqual([])
    run({ op: 'undo' })
    expect(currentTab(getTabs())!.items[0].type).toBe(type)
    run({ op: 'redo' })
    expect(currentTab(getTabs())!.items).toEqual([])
  })
}

it('두 블록을 묶어서 배치하고 원본과 겹치지 않는 블록을 보존한다', () => {
  const items = presetItems('watch')
  const next = editBlocks(items, { op: 'beside', id: 'watch', anchor: 'book', match: true })
  const book = next.find((i) => i.type === 'book')!
  const watch = next.find((i) => i.type === 'watch')!
  expect(watch).toMatchObject({ w: book.w, h: book.h, x: book.x - book.w, y: book.y })
  expect(next.some((a) => next.some((b) => a !== b && overlaps(a, b)))).toBe(false)
  expect(items).toEqual(presetItems('watch'))
})

it('두 번째 블록을 구분하며 메모와 고정 종목을 넘기지 않는다', () => {
  const items = editBlocks(presetItems('watch'), { op: 'add', type: 'book' })
  const original = items.find((i) => i.id === 'book')!
  original.symbol = 'private'
  const snapshot = describeBlocks(items)
  expect(JSON.stringify(snapshot)).not.toContain('private')
  expect(snapshot.map((i) => i.id)).toContain('book~1')
  expect(() => editBlocks(items, { op: 'close', id: 'book' })).toThrow()
  expect(editBlocks(items, { op: 'close', id: 'book~2' })).toContainEqual(original)
})

it('명령 형식과 최소 크기, 로그인 및 확인 창 상태를 다시 검사한다', () => {
  for (const op of ['click', 'submit', 'buy', 'sell', 'constructor', '__proto__']) expect(isCommand({ op })).toBe(false)
  expect(isCommand({ op: 'place', id: 'book', rect: { price: 99 } })).toBe(false)
  expect(isCommand({ op: 'close', id: 'book', quantity: 1 })).toBe(false)
  expect(isCommand({ op: 'create', preset: '__proto__' })).toBe(false)
  expect(isCommand({ op: 'place', id: 'book', rect: { w: Infinity } })).toBe(false)
  expect(() => editBlocks(presetItems('watch'), { op: 'place', id: 'book', rect: { w: 2 } })).toThrow()
  const blocked = createUiAgent(() => false)
  expect(blocked.inspect().tabs).toEqual([])
  expect(blocked.execute({ op: 'create', preset: 'blank' }).ok).toBe(false)
})

it('사용자가 요청한 탭만 추가하고 잘못된 문장은 실행하지 않는다', () => {
  const run = (text: string) => workspaceRequest(text, () => true)
  const first = getTabs()
  expect(run('내가 원래 장타만 하는데 단타를 해보고 싶어. 단타하기 좋은 탭 구성 좀 하나 만들어 줄래?')?.ok).toBe(true)
  expect(getTabs().list.length).toBe(first.list.length + 1)
  expect(currentTab(getTabs())?.items).toEqual(presetItems('short'))
  const before = getTabs()
  expect(run('단타 탭 만들지 말아줘')?.ok).toBe(false)
  expect(run('주문서를 호가창 옆에 놓고 전량 매도해')?.ok).toBe(false)
  expect(run('매수 버튼 눌러줘')?.ok).toBe(false)
  expect(run('매도 단추를 클릭해줘')?.ok).toBe(false)
  expect(run('삼성 하나만 사줘')).toBeNull()
  expect(getTabs()).toEqual(before)
  expect(run('호가 블록을 닫아줘')?.ok).toBe(true)
  expect(run('배치 되돌려줘')?.ok).toBe(true)
  expect(currentTab(getTabs())?.items).toEqual(presetItems('short'))
})

it('설명 요청이나 부정문은 블록과 실행 취소 이력을 그대로 둔다', () => {
  const run = (text: string) => workspaceRequest(text, () => true)
  expect(run('단타 탭 만들어줘')?.ok).toBe(true)
  const before = structuredClone(getTabs())
  const history = canStep(before.current)
  for (const text of ['호가 블록 안 닫아도 돼', '호가 블록 닫는 방법 알려줘', '호가 블록 닫아도 돼?', '호가 블록 안 닫아줘', '단타 탭 만드는 방법 설명해 줘']) {
    expect(run(text)?.ok).toBe(false)
    expect(getTabs()).toEqual(before)
    expect(canStep(before.current)).toEqual(history)
  }
  expect(run('호가 블록 닫아 주세요')?.ok).toBe(true)
  expect(currentTab(getTabs())?.items.some(item => item.type === 'book')).toBe(false)
})

it('새 탭을 만들어도 홈에서 종목을 눌렀을 때 열리던 탭을 유지한다', () => {
  agent.execute({ op: 'create', preset: 'watch' })
  const home = getTabs().current
  setTabs({ ...getTabs(), home })
  agent.execute({ op: 'create', preset: 'short' })
  expect(getTabs().home).toBe(home)
})
