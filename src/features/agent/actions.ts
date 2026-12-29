// AI 응답의 action을 화면 기능으로 잇는 공통 처리. 문자와 음성이 같이 쓴다.
// 화면은 registerAction으로 기능을 걸고, 요청을 보낸 쪽은 trackRequest 뒤에 handleResponse를 부른다
import type { AgentResponse } from './api'

/** 이 동작을 부른 요청. transcript는 사람이 말하거나 적은 문장 그대로다. AI가 읽은 조건과 나란히 보여 준다 */
export type ActionFrom = { requestId: string; transcript: string }

/** 못 했으면 화면에 보일 말, 했으면 null */
export type ActionRun = (params: unknown, from: ActionFrom) => Promise<string | null>

export type Outcome =
  /** 화면에서 할 일이 없는 답 */
  | { kind: 'none' }
  /** 이미 처리했거나, 새 요청에 밀렸거나, 여기서 보낸 적 없는 요청 */
  | { kind: 'skipped' }
  | { kind: 'done' }
  | { kind: 'failed'; message: string }

const runs = new Map<string, { run: ActionRun; stop?: () => void }>()
const sent = new Set<string>()
const handled = new Set<string>()
let latest = ''
let held: { id: string; type: string; message: string } | null = null

/** stop은 하던 일을 새 요청에 밀려 그만둘 때 부른다 */
export function registerAction(type: string, run: ActionRun, stop?: () => void) {
  runs.set(type, { run, stop })
}

const stopRunning = () => runs.forEach(({ stop }) => stop?.())

/** 보내기 전에 적는다. 가장 나중에 적은 요청의 동작만 실행하고, 앞 요청이 하던 일은 멈춘다 */
export function trackRequest(requestId: string) {
  // 같은 ID가 또 적히면 밀려난 옛 요청이 다시 최신이 되므로 처음 적은 것만 받는다
  if (sent.has(requestId)) return
  stopRunning()
  sent.add(requestId)
  latest = requestId
}

/** 기다리던 요청을 버린다. 늦게 온 답이 화면을 바꾸지 못한다 */
export function cancelRequests() {
  latest = ''
  stopRunning()
}

/** 그 요청만 버린다. 이미 새 요청이 와 있으면 새 요청은 그대로 둔다 */
export function dropRequest(requestId: string) {
  if (requestId === latest) cancelRequests()
}

/** 사람이 화면에서 같은 일을 직접 시작했다. 기다리던 요청의 그 동작은 하지 않고 까닭을 알린다 */
export function holdPending(type: string, message: string) {
  if (latest && !handled.has(latest)) held = { id: latest, type, message }
}

export async function handleResponse({ request_id, status, action }: AgentResponse, transcript: string): Promise<Outcome> {
  if (status !== 'success' || !action) return { kind: 'none' }
  if (!sent.has(request_id) || handled.has(request_id) || request_id !== latest) return { kind: 'skipped' }
  // 기다리는 동안 같은 답이 또 와도 두 번 하지 않게 먼저 적는다
  handled.add(request_id)
  if (held?.id === request_id && held.type === action.type) return { kind: 'failed', message: held.message }
  const run = runs.get(action.type)?.run
  if (!run) return { kind: 'failed', message: '이 동작은 아직 화면에서 할 수 없어요.' }
  let message: string | null
  try {
    message = await run(action.params, { requestId: request_id, transcript })
  } catch {
    message = '화면에서 처리하지 못했어요.'
  }
  if (message === null) return { kind: 'done' }
  // 하는 동안 새 요청이 왔으면 옛 요청의 실패는 알리지 않는다
  return request_id === latest ? { kind: 'failed', message } : { kind: 'skipped' }
}
