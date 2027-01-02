// AI 서버의 POST /agent/requests. 응답은 data로 감싸지 않는다(ai 레포 app/common/schemas.py)

export type AgentRequest = {
  /** 요청마다 새로 만든다 */
  request_id: string
  /** 대화 하나 동안 같다 */
  conversation_id: string
  input_type: 'text' | 'voice'
  text: string
}

export type AgentStatus = 'success' | 'needs_clarification' | 'error' | 'cancelled'

export type AgentResponse = {
  request_id: string
  status: AgentStatus
  answer: string
  action: { type: string; params: unknown } | null
}

export type AgentResult =
  | { ok: true; response: AgentResponse }
  /** unreachable은 AI 서버가 없는 것, stopped는 우리가 멈춘 것 */
  | { ok: false; reason: 'unreachable' | 'timeout' | 'rejected' | 'invalid' | 'stopped' }

const WAIT = 30_000
const STATUSES: AgentStatus[] = ['success', 'needs_clarification', 'error', 'cancelled']

/** 모양이 다르거나 다른 요청의 답이면 null */
export function readAgentResponse(body: unknown, requestId: string): AgentResponse | null {
  if (!body || typeof body !== 'object') return null
  const { request_id, status, answer, action = null } = body as Record<string, unknown>
  if (request_id !== requestId || typeof answer !== 'string' || !answer) return null
  if (!STATUSES.includes(status as AgentStatus)) return null
  if (action !== null && (typeof action !== 'object' || typeof (action as { type?: unknown }).type !== 'string')) return null
  return { request_id, status: status as AgentStatus, answer, action: action as AgentResponse['action'] }
}

export async function askAgent(request: AgentRequest, stop: AbortSignal, wait = WAIT): Promise<AgentResult> {
  const late = AbortSignal.timeout(wait)
  try {
    const response = await fetch('/agent/requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal: AbortSignal.any([stop, late]),
    })
    if (response.status === 422) return { ok: false, reason: 'rejected' }
    // 없는 주소(404)와 프록시 오류(5xx)는 AI 서버가 없는 것으로 본다
    if (!response.ok) return { ok: false, reason: 'unreachable' }
    const read = readAgentResponse(await response.json(), request.request_id)
    return read ? { ok: true, response: read } : { ok: false, reason: 'invalid' }
  } catch {
    if (stop.aborted) return { ok: false, reason: 'stopped' }
    if (late.aborted) return { ok: false, reason: 'timeout' }
    // 연결 실패와, /agent가 없는 곳에서 화면 HTML이 돌아와 JSON을 못 읽는 것
    return { ok: false, reason: 'unreachable' }
  }
}
