// backend #67. 종목과 업종은 표시용이며 검색 조건으로 전송하지 않는다.
export type Kind = '전체' | '기사' | '공시'
export type Filters = { kind: Kind; from: string; to: string; sort: 'asc' | 'desc' }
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
export type Feed = { items: Article[]; stocks: Listing[]; total: number; nextCursor: string | null; asOf: string }
type Detail = { item: Article & { access: string; text: string | null } }

const path = '/api/briefing/news'
export function listPath({ kind, from, to, sort }: Filters, cursor?: string, compact = false) {
  if (from && to && from > to) throw Error('시작일이 종료일보다 늦어요. 날짜를 확인해 주세요.')
  const params = new URLSearchParams({ kind, sort, limit: compact ? '10' : '15' })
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

export function message(status: number) {
  switch (status) {
    case 401: return '로그인하면 뉴스와 공시를 볼 수 있어요.'
    case 403: return '로그인과 필수 동의 상태를 확인해 주세요.'
    case 404: return '문서가 변경됐거나 삭제됐어요. 목록을 새로고침해 주세요.'
    case 503: return '지금은 뉴스와 공시를 받아올 수 없어요. 잠시 후 다시 시도해 주세요.'
    case 400: return '조회 조건을 확인하고 목록을 새로고침해 주세요.'
    default: return '브리핑을 불러오지 못했어요. 연결을 확인해 주세요.'
  }
}

function isArticle(item: Article) {
  return item && typeof item.id === 'string' && item.id.includes(':') && Number.isSafeInteger(item.version)
    && item.version > 0 && (item.kind === '공시' || item.kind === '기사') && typeof item.title === 'string'
    && typeof item.source === 'string' && typeof item.date === 'string' && Array.isArray(item.symbols)
    && item.symbols.every(symbol => typeof symbol === 'string')
}

export function feedOf(data: unknown): Feed {
  const f = data as Feed
  if (!Array.isArray(f?.items) || !f.items.every(isArticle) || !Array.isArray(f.stocks)
    || !f.stocks.every(s => typeof s?.symbol === 'string' && typeof s.name === 'string')
    || !Number.isSafeInteger(f.total) || f.total < 0 || (f.nextCursor != null && typeof f.nextCursor !== 'string')) {
    throw Error('목록 형식을 확인할 수 없어요.')
  }
  return f
}

export function itemOf(data: unknown, expected: Article) {
  const item = (data as Detail)?.item
  if (!isArticle(item) || item.id !== expected.id || item.version !== expected.version) throw Error(message(404))
  return item
}
