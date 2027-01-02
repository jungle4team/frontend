// backend #67, #71. 업종은 목록 응답의 이름을 그대로 보낸다.
export type Kind = '전체' | '기사' | '공시'
export type Scope = '전체' | '보유' | '관심'
export type Filters = {
  kind: Kind; from: string; to: string; sort: 'asc' | 'desc'
  scope: Scope; sector: string; accountId?: number
}
export type Article = {
  id: string
  version: number
  kind: Exclude<Kind, '전체'>
  date: string
  time: string | null
  title: string
  source: string
  symbols: string[]
  url: string | null
  originalId: string | null
}
type Listing = { symbol: string; name: string; sector: string | null }
export type Feed = {
  items: Article[]; stocks: Listing[]; total: number; nextCursor: string | null; asOf: string
  sectors: string[]; warnings: string[]
}
type Detail = { item: Article & { access: string; text: string | null } }

const path = '/api/briefing/news'
export const accountsPath = '/api/accounts'

export function connectedAccounts(data: unknown): number[] {
  if (!Array.isArray(data)) throw Error('계좌 목록을 확인할 수 없어요.')
  return data.filter(a => a?.environment === 'REAL' && a.status === 'CONNECTED'
    && Number.isSafeInteger(a.accountId) && a.accountId > 0).map(a => a.accountId)
}

export function listPath({ kind, from, to, sort, scope, sector, accountId }: Filters, cursor?: string, compact = false) {
  if (from && to && from > to) throw Error('시작일이 종료일보다 늦어요. 날짜를 확인해 주세요.')
  const params = new URLSearchParams({ kind, sort, limit: compact ? '10' : '15' })
  if (scope !== '전체') params.set('scope', scope)
  if (scope === '보유') {
    if (!accountId || !Number.isSafeInteger(accountId) || accountId < 1) throw Error('조회할 계좌를 선택해 주세요.')
    params.set('accountId', String(accountId))
  }
  if (sector) params.set('sector', sector)
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  if (cursor) params.set('cursor', cursor)
  return path + '?' + params.toString()
}

export function detailPath({ id, version }: Pick<Article, 'id' | 'version'>) {
  return `${path}/${encodeURIComponent(id)}?version=${version}`
}

export function originalLink(raw: string | null) {
  if (!raw) return null
  try {
    const url = new URL(raw)
    if (url.username || url.password || !['https:', 'http:'].includes(url.protocol)) return null
    return url.href
  } catch { return null }
}

export function message(status: number, request = '') {
  if (request === accountsPath && status !== 401 && status !== 403) {
    return '계좌 목록을 불러올 수 없어 보유 종목을 조회하지 못했어요.'
  }
  if (request.startsWith(path + '?')) {
    const scope = new URLSearchParams(request.slice(path.length + 1)).get('scope')
    if (scope === '보유' && status === 404) return '선택한 계좌의 연결 상태를 확인해 주세요.'
    if (scope === '보유' && status === 503) return '지금은 보유 종목의 뉴스와 공시를 조회할 수 없어요.'
    if (scope === '관심' && status === 503) return '지금은 관심 종목의 뉴스와 공시를 조회할 수 없어요.'
  }
  switch (status) {
    case 401: return '로그인하면 뉴스와 공시를 볼 수 있어요.'
    case 403: return '로그인과 필수 동의 상태를 확인해 주세요.'
    case 404: return '문서가 변경됐거나 삭제됐어요. 목록을 새로고침해 주세요.'
    case 503: return '지금은 뉴스와 공시를 받아올 수 없어요. 잠시 후 다시 시도해 주세요.'
    case 400: return '조회 조건을 확인하고 목록을 새로고침해 주세요.'
    default: return '브리핑을 불러오지 못했어요. 연결을 확인해 주세요.'
  }
}

export function emptyMessage(warnings: string[]) {
  if (warnings.includes('EMPTY_HOLDINGS')) return '선택한 계좌에 보유 종목이 없어요.'
  if (warnings.includes('EMPTY_WATCHLIST')) return '등록한 관심 종목이 없어요.'
  return '조회 조건에 맞는 뉴스와 공시가 없어요.'
}

function isArticle(item: Article) {
  return item && typeof item.id === 'string' && item.id.includes(':') && Number.isSafeInteger(item.version)
    && item.version > 0 && (item.kind === '공시' || item.kind === '기사') && typeof item.title === 'string'
    && typeof item.source === 'string' && typeof item.date === 'string' && Array.isArray(item.symbols)
    && item.symbols.every(symbol => typeof symbol === 'string')
}

export function feedOf(data: unknown, filters?: Filters): Feed {
  const f = data as Feed
  if (!Array.isArray(f?.items) || !f.items.every(isArticle) || !Array.isArray(f.stocks)
    || !f.stocks.every(s => typeof s?.symbol === 'string' && typeof s.name === 'string')
    || !Array.isArray(f.sectors) || !f.sectors.every(s => typeof s === 'string' && s.trim())
    || !Array.isArray(f.warnings) || !f.warnings.every(w => typeof w === 'string')
    || !Number.isSafeInteger(f.total) || f.total < 0 || (f.nextCursor != null && typeof f.nextCursor !== 'string')) {
    throw Error('목록 형식을 확인할 수 없어요.')
  }
  // #67은 새 조건을 무시하고 sectors를 항상 비워 보낸다. 종목 없는 글이나
  // 응답의 업종 목록과 모순되는 결과를 보유·관심·업종별 목록으로 표시하지 않는다.
  if (filters && (filters.scope !== '전체' || filters.sector) && f.items.length) {
    if (f.items.some(item => !item.symbols.length) || (filters.sector && !f.sectors.includes(filters.sector))
      || (!f.sectors.length && f.stocks.some(stock => stock.sector))) {
      throw Error('서버에서 종목·업종 필터 적용을 확인할 수 없어요. 잠시 후 다시 시도해 주세요.')
    }
  }
  return f
}

export function itemOf(data: unknown, expected: Article) {
  const item = (data as Detail)?.item
  if (!isArticle(item) || item.id !== expected.id || item.version !== expected.version) throw Error(message(404))
  return item
}
