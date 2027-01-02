import { afterEach, expect, it, vi } from 'vitest'
import { presetItems } from './layout'
import { changeWorkspaceOwner } from './memberStorage'
import { getSets, saveSet } from './sets'
import { addTab, canStep, commitItems, getTabs, openedPicked, openPicked, setTabs } from './tabs'

afterEach(() => {
  changeWorkspaceOwner(undefined)
  vi.unstubAllGlobals()
})

it('회원마다 탭과 모음을 나누고, 계정 전환 시 이전 편집 이력을 지운다', () => {
  const saved = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v) })
  const items = presetItems('watch')
  const original = JSON.stringify(addTab(getTabs(), '공용', items))
  saved.set('jay.mytabs', original)
  changeWorkspaceOwner(1)
  expect(getTabs().list).toEqual([])
  setTabs(addTab(getTabs(), '아침', items))
  saveSet('모음', items, true)
  const id = getTabs().current
  commitItems(id, [])
  openPicked()
  changeWorkspaceOwner(1)
  expect(canStep(id).undo).toBe(true)

  changeWorkspaceOwner(2)
  expect(getTabs().list).toEqual([])
  expect(getSets()).toEqual([])
  expect(openedPicked()).toBe(false)
  expect(canStep(id).undo).toBe(false)
  setTabs(addTab(getTabs(), '저녁', items))

  changeWorkspaceOwner(undefined)
  expect(getTabs().list).toEqual([])
  expect(getSets()).toEqual([])
  changeWorkspaceOwner(1)
  expect(getTabs().list[0]).toMatchObject({ name: '아침', items: [] })
  expect(getSets()[0]).toMatchObject({ name: '모음', tpl: true })
  expect(saved.get('jay.mytabs')).toBe(original)
})

it('브라우저 저장이 막혀도 이전 회원의 화면은 남지 않는다', () => {
  vi.stubGlobal('localStorage', undefined)
  changeWorkspaceOwner(1)
  setTabs(addTab(getTabs(), '배치', []))
  expect(getTabs().list).toHaveLength(1)
  changeWorkspaceOwner(2)
  expect(getTabs().list).toHaveLength(0)
})
