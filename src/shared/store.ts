/** 화면이 구독할 수 있는 값 하나. 밖에서 바꿔도(대화창 등) 보고 있는 화면이 따라 그린다. 처음 값은 처음 읽을 때 만든다 */
export function createStore<T>(initial: () => T) {
  let value: T | undefined
  let ready = false
  const listeners = new Set<() => void>()
  const get = (): T => {
    if (!ready) {
      value = initial()
      ready = true
    }
    return value as T
  }

  return {
    get,
    set(next: T) {
      value = next
      ready = true
      listeners.forEach((listener) => listener())
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}
