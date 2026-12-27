import { expect, it } from 'vitest'
import { readChats, readUse, toSaved, when } from './history'
import type { Chat } from './types'

const chat: Chat = {
  id: 'c1',
  at: new Date(2026, 11, 28, 9, 5).getTime(),
  messages: [{ me: true, text: '어두운 화면으로 바꿔줘' }, { text: '어두운 화면으로 바꿨어요.', actions: [{ label: '되돌리기', kind: 'undo' }] }],
}

it('깨진 저장값은 버린다', () => {
  expect(readChats('{')).toEqual([])
  expect(readChats('[{"id":1}, null]')).toEqual([])
  expect(readChats(null)).toEqual([])
})

it('단추는 남기지 않는다', () => {
  const [saved] = readChats(toSaved([chat]))
  expect(saved.messages[1]).toEqual({ text: '어두운 화면으로 바꿨어요.' })
})

it('쓴 횟수는 날이 바뀌면 다시 센다', () => {
  const saved = '{"day":"2026-12-28","n":7}'
  expect(readUse(saved, new Date(2026, 11, 28, 23, 59))).toBe(7)
  expect(readUse(saved, new Date(2026, 11, 29, 0, 1))).toBe(0)
})

it('목록에는 오늘, 어제, 날짜로 적는다', () => {
  expect(when(chat.at, new Date(2026, 11, 28, 22).getTime())).toEqual(['오늘', '09:05'])
  expect(when(chat.at, new Date(2026, 11, 29, 1).getTime())).toEqual(['어제', '09:05'])
  expect(when(chat.at, new Date(2027, 0, 3).getTime())[0]).toBe('12월 28일')
})
