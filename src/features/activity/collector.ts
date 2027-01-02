// 분석과 주문 연결은 서버가 맡는다. 화면에서 직접 확인한 사실만 별도 경로로 전달한다.
const screens = ['chart', 'book', 'news', 'fin', 'file', 'ai'] as const
type Screen = typeof screens[number]
type View =
  | { type: 'stock_view'; symbol: string }
  | { type: 'sector_view'; sectorId: string }
  | { type: 'screen_view'; symbol: string; screen: Screen; contentId?: string }
type Stamp = { eventId: string; occurredAt: string }
export type ViewEvent = View & Stamp
export type Action = 'click' | 'hover' | 'wheel' | 'buySelect' | 'sellSelect' | 'buyReview' | 'sellReview'
type Counts = Record<Action, number>
type ByBlock = Record<string, Counts>
type Totals = Record<string, number>
type Summary = { blocks: ByBlock; symbols: Totals; sectors: Totals; sectorOpens: Totals; screens: Totals }
type Usage = Stamp & { blocks: ByBlock }
export type Consent = { views: boolean; screens: boolean; usage?: boolean }
export type Report = { title: string; description: string; evidence: string[]; asOf: string }

// 확정된 백엔드 클라이언트에서만 주입한다. 경로를 추측하거나 별도 서버를 띄우지 않는다.
export type ActivityPort = {
  settings: (signal: AbortSignal) => Promise<Consent>
  sendEvents: (body: { events: ViewEvent[] }, signal: AbortSignal) => Promise<void>
  sendUsage?: (body: Usage, signal: AbortSignal) => Promise<void>
  report?: (signal: AbortSignal) => Promise<Report | null>
}
const blank = (): Summary => ({ blocks: {}, symbols: {}, sectors: {}, sectorOpens: {}, screens: {} })
const counts = (): Counts => ({ click: 0, hover: 0, wheel: 0, buySelect: 0, sellSelect: 0, buyReview: 0, sellReview: 0 })
const stamp = (): Stamp => ({ eventId: crypto.randomUUID(), occurredAt: new Date().toISOString() })
const safeKey = (s: string) => typeof s === 'string' && /^[가-힣a-zA-Z0-9_.:·& /-]{1,96}$/.test(s) && !Object.hasOwn(Object.prototype, s)
const add = (map: Totals, key: string) => { if (safeKey(key)) map[key] = (map[key] || 0) + 1 }
const group = (event: View) => event.type === 'screen_view' ? 'screens' : 'views'
const clean = (v: View): View | null => {
  if (v.type === 'sector_view') return safeKey(v.sectorId) ? { type: v.type, sectorId: v.sectorId } : null
  if (typeof v.symbol !== 'string' || !/^[0-9A-Z]{6}$/.test(v.symbol)) return null
  if (v.type === 'stock_view') return { type: v.type, symbol: v.symbol }
  if (v.type !== 'screen_view' || !screens.includes(v.screen)) return null
  const { type, symbol, screen, contentId } = v
  const article = (screen === 'news' || screen === 'file') && contentId && /^[a-zA-Z0-9_.:-]{1,256}$/.test(contentId)
  return { type, symbol, screen, ...(article ? { contentId } : {}) }
}
// nextId()가 붙인 복제 번호는 블록에만 허용한다. 집계에는 원래 키를 그대로 쓴다.
function increment(map: ByBlock, name: string, action: Action) {
  if (typeof name !== 'string' || name.length > 96 || !safeKey(name.replace(/~(?:[2-9]|[1-9]\d+)$/, '')) || !Object.hasOwn(counts(), action)) return
  if (!map[name] && Object.keys(map).length >= 256) return
  const row = map[name] ??= counts()
  row[action]++
}

export function createActivity() {
  let active = () => false
  let port: ActivityPort | undefined
  let consent: Consent = { views: false, screens: false }
  let local = false, summary = blank(), buffer: ByBlock = {}
  let report: Report | null = null
  const queue = new Map<string, ViewEvent>()
  let retry: Usage | undefined
  let life = new AbortController()
  let sending: Promise<void> | undefined
  let ready = false, failed = false
  const subscriptions = new Set<() => void>()
  const notify = () => subscriptions.forEach(fn => fn())
  function cancel() {
    life.abort()
    life = new AbortController()
    sending = undefined
    consent = { views: false, screens: false }
    queue.clear()
    buffer = {}
    retry = undefined
    ready = failed = false
    report = null
  }
  function stop() {
    active = () => false
    port = undefined
    local = false
    summary = blank()
    cancel()
    notify()
  }
  async function start(valid: () => boolean, backend?: ActivityPort) {
    stop()
    active = valid
    port = backend
    if (!backend || !active()) return
    const { signal } = life
    try {
      const c = await backend.settings(signal)
      if (signal.aborted || !active()) return
      if (typeof c?.views !== 'boolean' || typeof c.screens !== 'boolean') throw Error()
      consent = { views: c.views, screens: c.screens, usage: c.usage === true && !!backend.sendUsage }
      ready = true
    } catch { if (!signal.aborted) failed = true }
    notify()
  }
  function revoke(kind: keyof Consent) {
    const prior = { ...consent, [kind]: false }
    const remaining = [...queue.values()].filter(v => group(v) !== kind)
    const saved = { buffer, retry, ready }
    cancel()
    consent = prior
    ready = saved.ready
    remaining.forEach(v => queue.set(v.eventId, v))
    if (kind !== 'usage') { buffer = saved.buffer; retry = saved.retry }
    notify()
  }
  function view(input: View, sectorName?: string) {
    if (!active()) return
    const event = clean(input)
    if (!event) return
    if (local) {
      if (event.type === 'stock_view') {
        add(summary.symbols, event.symbol)
        if (sectorName) add(summary.sectors, sectorName)
      } else if (event.type === 'sector_view') add(summary.sectorOpens, event.sectorId)
      else add(summary.screens, event.screen)
    }
    if (consent[group(event)] && queue.size < 200) {
      const record = { ...event, ...stamp() }
      queue.set(record.eventId, record)
    }
    notify()
  }
  function count(block: string, action: Action) {
    if (!active()) return
    if (local) increment(summary.blocks, block, action)
    if (consent.usage) increment(buffer, block, action)
    if (local || consent.usage) notify()
  }
  function flush() {
    if (sending) return sending
    const target = port, { signal } = life
    if (!target || !ready || !active()) return Promise.resolve()
    const batch = [...queue.values()].slice(0, 50)
    if (consent.usage && !retry && Object.keys(buffer).length) {
      retry = { ...stamp(), blocks: buffer }
      buffer = {}
    }
    const chunk = retry
    if (!batch.length && !chunk) return Promise.resolve()
    sending = Promise.resolve().then(async () => {
      if (signal.aborted || !active()) return
      if (batch.length) {
        await target.sendEvents({ events: structuredClone(batch) }, signal)
        if (signal.aborted || !active()) return
        batch.forEach(event => queue.delete(event.eventId))
      }
      if (chunk && target.sendUsage && !signal.aborted && active()) {
        await target.sendUsage(structuredClone(chunk), signal)
        if (signal.aborted || !active()) return
        retry = undefined
      }
      failed = false
    }).catch(() => {
      if (!signal.aborted) failed = true
    }).finally(() => {
      if (!signal.aborted) { sending = undefined; notify() }
    })
    return sending
  }
  async function refreshReport() {
    const { signal } = life
    if (!port?.report || !ready || !active()) return
    try {
      const data = await port.report(signal)
      if (signal.aborted || !active()) return
      if (data && (typeof data.title !== 'string' || typeof data.description !== 'string' ||
        typeof data.asOf !== 'string' || !Array.isArray(data.evidence) || !data.evidence.every(s => typeof s === 'string'))) throw Error()
      report = data
      notify()
    } catch {
      if (!signal.aborted && active()) throw Error('분석 결과를 가져오지 못했어요.')
    }
  }
  return {
    start, stop, revoke, view, count, flush, refreshReport,
    setLocal(on: boolean) { local = active() && on; if (!local) summary = blank(); notify() },
    clearLocal() { summary = blank(); notify() },
    subscribe(fn: () => void) { subscriptions.add(fn); return () => { subscriptions.delete(fn) } },
    snapshot() {
      if (!active()) return { local: false, summary: blank(), ready: false, pending: 0, failed: false, report: null, canReport: false }
      return { local, summary: structuredClone(summary), ready, failed, report: structuredClone(report),
        canReport: !!port?.report && ready, pending: queue.size + Number(!!retry) + Number(!!Object.keys(buffer).length) }
    },
  }
}
export const activity = createActivity()
