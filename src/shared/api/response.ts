export type ApiResponse<T> = { data: T }
export type ApiError = { status: number; code: string; message: string }

export type ApiResult<T> =
  | { ok: true; data: T | undefined }
  | { ok: false; error: ApiError }

// Spring JSON API 전용. OAuth 이동, 파일, WebSocket은 별도로 처리한다.
export async function readApiResponse<T>(response: Response): Promise<ApiResult<T>> {
  const { status } = response
  if (status === 204) return { ok: true, data: undefined }

  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null)
    if (body && typeof body === 'object'
      && 'code' in body && typeof body.code === 'string'
      && 'message' in body && typeof body.message === 'string') {
      return { ok: false, error: { status, code: body.code, message: body.message } }
    }
    return { ok: false, error: { status, code: `HTTP_${status}`, message: '요청을 처리하지 못했습니다.' } }
  }

  const body: unknown = await response.json()
  if (!body || typeof body !== 'object' || !('data' in body) || body.data == null) {
    throw new Error('API 성공 응답에 data가 없습니다.')
  }
  return { ok: true, data: (body as ApiResponse<T>).data }
}
