import { afterEach, describe, expect, it, vi } from 'vitest'
import { cancelRequests, handleResponse, registerAction, trackRequest } from './actions'
import { askAgent, readAgentResponse, type AgentResponse } from './api'

const request = { request_id: 'r1', conversation_id: 'c1', input_type: 'text', text: '삼전 10주 사줘' } as const
const ok: AgentResponse = { request_id: 'r1', status: 'success', answer: '확인해 주세요.', action: { type: 'open_order_review', params: {} } }
const stop = () => new AbortController().signal
const reply = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }))

afterEach(() => vi.unstubAllGlobals())

describe('AI 서버 요청', () => {
  it('요청 네 값을 그대로 보내고 data 없이 답을 읽는다', async () => {
    const fetch = reply(ok)
    vi.stubGlobal('fetch', fetch)
    expect(await askAgent(request, stop())).toEqual({ ok: true, response: ok })
    expect(fetch).toHaveBeenCalledWith('/agent/requests', expect.objectContaining({ method: 'POST', body: JSON.stringify(request) }))
  })

  it('다른 요청의 답이나 모양이 다른 답은 버린다', () => {
    expect(readAgentResponse(ok, 'r2')).toBeNull()
    expect(readAgentResponse({ ...ok, status: 'done' }, 'r1')).toBeNull()
    expect(readAgentResponse({ ...ok, action: {} }, 'r1')).toBeNull()
    expect(readAgentResponse({ request_id: 'r1', status: 'success', answer: '네' }, 'r1')?.action).toBeNull()
  })

  it.each([
    [422, 'rejected'],
    [404, 'unreachable'],
    [502, 'unreachable'],
  ])('%i은 %s', async (status, reason) => {
    vi.stubGlobal('fetch', reply({}, status))
    expect(await askAgent(request, stop())).toEqual({ ok: false, reason })
  })

  it('화면 HTML이 돌아오면 AI 서버가 없는 것으로 본다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<!doctype html>')))
    expect(await askAgent(request, stop())).toEqual({ ok: false, reason: 'unreachable' })
  })

  it('연결 실패, 늦은 답, 멈춘 요청을 가른다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('fetch failed'))))
    expect(await askAgent(request, stop())).toEqual({ ok: false, reason: 'unreachable' })

    const hang = vi.fn((_: string, init: RequestInit) => new Promise<Response>((_resolve, reject) => init.signal!.addEventListener('abort', () => reject(init.signal!.reason))))
    vi.stubGlobal('fetch', hang)
    expect(await askAgent(request, stop(), 5)).toEqual({ ok: false, reason: 'timeout' })
    const controller = new AbortController()
    const waiting = askAgent(request, controller.signal)
    controller.abort()
    expect(await waiting).toEqual({ ok: false, reason: 'stopped' })
  })
})

describe('action 처리', () => {
  const run = vi.fn(async (): Promise<string | null> => null)
  const halt = vi.fn()
  registerAction('open_order_review', run, halt)
  const response = (id: string, more: Partial<AgentResponse> = {}): AgentResponse => ({ ...ok, request_id: id, ...more })

  afterEach(() => run.mockClear())

  it('같은 답이 두 번 와도 한 번만 한다', async () => {
    trackRequest('a')
    const [first, second] = await Promise.all([handleResponse(response('a'), '삼전 10주 사줘'), handleResponse(response('a'), '삼전 10주 사줘')])
    expect([first.kind, second.kind]).toEqual(['done', 'skipped'])
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('보낸 적 없거나 새 요청에 밀렸거나 버린 요청은 하지 않는다', async () => {
    expect((await handleResponse(response('never'), '삼전 10주 사줘')).kind).toBe('skipped')
    trackRequest('old')
    trackRequest('new')
    expect((await handleResponse(response('old'), '삼전 10주 사줘')).kind).toBe('skipped')
    cancelRequests()
    expect(halt).toHaveBeenCalled()
    expect((await handleResponse(response('new'), '삼전 10주 사줘')).kind).toBe('skipped')
    expect(run).not.toHaveBeenCalled()
  })

  it.each(['needs_clarification', 'error', 'cancelled'] as const)('%s 답은 아무것도 하지 않는다', async (status) => {
    trackRequest(status)
    expect((await handleResponse(response(status, { status }), '삼전 10주 사줘')).kind).toBe('none')
    expect(run).not.toHaveBeenCalled()
  })

  it('조회처럼 action이 없으면 하지 않고, 모르는 action은 못 한다고 알린다', async () => {
    trackRequest('lookup')
    expect((await handleResponse(response('lookup', { action: null }), '삼전 10주 사줘')).kind).toBe('none')
    trackRequest('other')
    expect((await handleResponse(response('other', { action: { type: 'update_chart', params: {} } }), '삼전 10주 사줘')).kind).toBe('failed')
    expect(run).not.toHaveBeenCalled()
  })

  it('이미 적은 ID를 다시 적어도 옛 요청이 최신이 되지 않는다', async () => {
    trackRequest('dup-a')
    trackRequest('dup-b')
    trackRequest('dup-a')
    expect((await handleResponse(response('dup-a'), '삼전 10주 사줘')).kind).toBe('skipped')
    expect((await handleResponse(response('dup-b'), '삼전 10주 사줘')).kind).toBe('done')
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('화면에서 못 한 까닭을 돌려준다', async () => {
    run.mockResolvedValueOnce('가격을 넣어 주세요.')
    trackRequest('bad')
    expect(await handleResponse(response('bad'), '삼전 10주 사줘')).toEqual({ kind: 'failed', message: '가격을 넣어 주세요.' })
  })
})
