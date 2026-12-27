import { readApiResponse, type ApiError, type ApiResult } from '../../shared/api/response'
import type { OrderView, Terms } from './types'

// 가상 주문만 부른다. 실계좌 주문은 여기로 보내지 않는다.
// 로그인이 붙으면 CSRF 토큰도 함께 보내야 한다
const BASE = '/api/virtual-orders'

// 접수를 확인하는 중(202 CHECKING)처럼 주문 모양이 아닌 응답은 결과를 모르는 것으로 본다
async function readOrder(response: Response): Promise<ApiResult<OrderView>> {
  const result = await readApiResponse<OrderView>(response)
  if (result.ok && !(result.data?.state && result.data.terms)) return { ok: true, data: undefined }
  return result
}

async function post(path: string, body?: unknown) {
  const response = await fetch(BASE + path, {
    method: 'POST',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  return readOrder(response)
}

export const createDraft = (terms: Terms) => post('/drafts', terms)

/** 사용자가 확인 창에서 누른 뒤에만 부른다 */
export const submitOrder = (id: string, terms: Terms) => post(`/${id}/submit`, { terms, confirmed: true })

export const findOrder = async (id: string) => readOrder(await fetch(`${BASE}/${id}`))

export const cancelOrder = (id: string) => post(`/${id}/cancel`)

const MESSAGES: Record<string, string> = {
  INVALID_ORDER: '주문 내용을 확인해 주세요.',
  ORDER_CONFLICT: '잔고나 주문 조건이 맞지 않아요. 다시 확인해 주세요.',
  ORDER_NOT_FOUND: '주문을 찾을 수 없어요.',
  HTTP_401: '로그인이 필요해요.',
  HTTP_403: '로그인이 필요해요.',
  HTTP_404: '이 서버에서는 가상 주문을 쓸 수 없어요.',
}

export function errorMessage(error: ApiError): string {
  if (error.status >= 500) return '주문 서버에 연결할 수 없어요.'
  // 409(지금은 할 수 없음)는 서버가 까닭을 message에 담아 준다
  return MESSAGES[error.code] ?? ((error.status === 409 && error.message) || '주문 서버가 요청을 처리하지 못했어요.')
}

export type SubmitOutcome =
  | { kind: 'done'; view: OrderView }
  | { kind: 'refused'; message: string }
  | { kind: 'unknown' }

/** 4xx는 서버가 주문을 넘기지 않은 것이다. 5xx와 시간 초과는 넘겼는지 알 수 없다 */
export function classifySubmit(result: ApiResult<OrderView>): SubmitOutcome {
  if (result.ok) return result.data ? { kind: 'done', view: result.data } : { kind: 'unknown' }
  const { status } = result.error
  if (status >= 500 || status === 408) return { kind: 'unknown' }
  return { kind: 'refused', message: errorMessage(result.error) }
}
