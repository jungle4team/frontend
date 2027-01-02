import { createStore } from '../../shared/store'

let owner: number | undefined
const resetters = new Set<() => void>()

export function changeWorkspaceOwner(userId: number | undefined) {
  if (owner === userId) return
  owner = userId
  resetters.forEach((reset) => reset())
}

// 회원을 확인하기 전에는 메모리에만 둔다. 소유자를 모르는 예전 공용 키는 읽거나 변경하지 않는다.
export function memberStore<T>(name: string, parse: (text: string | null) => T, resetExtras?: () => void) {
  const read = () => {
    try {
      return parse(owner === undefined ? null : localStorage.getItem(`${name}.${owner}`))
    } catch {
      return parse(null)
    }
  }
  const store = createStore(read)
  resetters.add(() => {
    resetExtras?.()
    store.set(read())
  })
  function set(next: T) {
    if (owner !== undefined) {
      try {
        localStorage.setItem(`${name}.${owner}`, JSON.stringify(next))
      } catch {
        // 저장이 막혀도 현재 화면에서는 사용할 수 있다.
      }
    }
    store.set(next)
  }
  return { ...store, set }
}
