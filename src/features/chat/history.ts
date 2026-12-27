// 지난 대화와 오늘 쓴 횟수. 서버에 저장하게 되기 전까지는 브라우저에 둔다
import type { Chat } from './types'

const CHATS = 'jay.chats'
const USE = 'jay.ai-use'
const KEEP = 80

/** 하루에 쓸 수 있는 횟수. 예시 값이고, 팀에서 정하면 서버가 센다 */
export const LIMIT = 200

const isChat = (value: unknown): value is Chat => {
  const chat = value as Partial<Chat> | null
  return (
    !!chat &&
    typeof chat.id === 'string' &&
    typeof chat.at === 'number' &&
    Array.isArray(chat.messages) &&
    chat.messages.every((message) => typeof message?.text === 'string')
  )
}

export function readChats(saved: string | null): Chat[] {
  try {
    const list = JSON.parse(saved ?? '[]') as unknown
    return Array.isArray(list) ? list.filter(isChat).slice(0, KEEP) : []
  } catch {
    return []
  }
}

// 다시 열었을 때 옛 단추가 눌리지 않게 단추는 빼고 남긴다
export const toSaved = (chats: Chat[]) =>
  JSON.stringify(chats.slice(0, KEEP), (key, value: unknown) => (key === 'actions' ? undefined : value))

const read = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value)
  } catch {
    // 저장을 못 해도 이번 화면에서는 그대로 쓴다
  }
}

export const loadChats = () => readChats(read(CHATS))
export const saveChats = (chats: Chat[]) => write(CHATS, toSaved(chats))

const dayOf = (date: Date) => `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`

export function readUse(saved: string | null, now = new Date()) {
  try {
    const value = JSON.parse(saved ?? 'null') as { day?: unknown; n?: unknown } | null
    return value?.day === dayOf(now) && typeof value.n === 'number' ? value.n : 0
  } catch {
    return 0
  }
}

export const usedToday = () => readUse(read(USE))

export function countUse() {
  const n = usedToday() + 1
  write(USE, JSON.stringify({ day: dayOf(new Date()), n }))
  return n
}

/** 목록에 보여 줄 날짜와 시각 */
export function when(at: number, now = Date.now()): [day: string, time: string] {
  const date = new Date(at)
  const ago = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 864e5)
  const pad = (n: number) => String(n).padStart(2, '0')
  return [ago === 0 ? '오늘' : ago === 1 ? '어제' : `${date.getMonth() + 1}월 ${date.getDate()}일`, `${pad(date.getHours())}:${pad(date.getMinutes())}`]
}
