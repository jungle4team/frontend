import { expect, it } from 'vitest'
import { placeMenu } from './fitMenu'

const area = { left: 324, right: 941, top: 70, bottom: 693 }
const menu = (left: number, right: number) => ({ left, right, top: 157, bottom: 740 })

it('칸 밖으로 나간 쪽에서 안으로 옮긴다', () => {
  expect(placeMenu(menu(296, 521), area, 720).shift).toBe(36)
  expect(placeMenu(menu(800, 1025), area, 720).shift).toBe(-92)
  expect(placeMenu(menu(458, 683), area, 720).shift).toBe(0)
})

it('높이는 칸과 화면 가운데 먼저 끝나는 곳까지다', () => {
  expect(placeMenu(menu(458, 683), area, 720).maxHeight).toBe(528)
  expect(placeMenu(menu(458, 683), area, 600).maxHeight).toBe(435)
  // 자리가 아주 좁아도 목록을 넘겨 볼 만큼은 남긴다
  expect(placeMenu(menu(458, 683), area, 200).maxHeight).toBe(160)
})
