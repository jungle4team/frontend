// 한국투자증권 계좌 연결. 백엔드 계좌 API(jungle4team/backend #11)에 맞춘다.
// 앱키와 시크릿은 서버로만 보내고 브라우저에 저장하지 않는다
import { readApiResponse, type ApiError, type ApiResult } from '../../shared/api/response'

export type BrokerAccount = { accountId: number; broker: string; environment: string; status: string }

export type KisForm = { appKey: string; appSecret: string; account: string; htsId: string }
export const EMPTY_FORM: KisForm = { appKey: '', appSecret: '', account: '', htsId: '' }

export type KisCredentials = {
  environment: 'REAL'
  appKey: string
  appSecret: string
  accountNumber: string
  productCode: string
  htsId: string
}

export type KisErrors = Partial<Record<keyof KisForm, string>>

// 서버가 받는 글자와 길이: 빈칸 없는 영문·숫자·기호
const APP_KEY = /^[!-~]{1,256}$/
const APP_SECRET = /^[!-~]{1,512}$/
const HTS_ID = /^[!-~]{1,64}$/
/** 계좌번호 8자리와 상품코드 2자리. 줄표는 있어도 없어도 된다 */
const ACCOUNT = /^(\d{8})-?(\d{2})$/

export function readForm(form: KisForm): { ok: true; value: KisCredentials } | { ok: false; errors: KisErrors } {
  const appKey = form.appKey.trim()
  const appSecret = form.appSecret.trim()
  const htsId = form.htsId.trim()
  const account = ACCOUNT.exec(form.account.replace(/\s/g, ''))

  const errors: KisErrors = {}
  if (!APP_KEY.test(appKey)) errors.appKey = '발급받은 앱키를 그대로 붙여 넣어 주세요.'
  if (!APP_SECRET.test(appSecret)) errors.appSecret = '발급받은 앱시크릿을 그대로 붙여 넣어 주세요.'
  if (!account) errors.account = '계좌번호 8자리와 뒤 2자리를 적어 주세요.'
  if (!HTS_ID.test(htsId)) errors.htsId = 'HTS ID를 적어 주세요.'
  if (!account || Object.keys(errors).length > 0) return { ok: false, errors }

  return {
    ok: true,
    value: { environment: 'REAL', appKey, appSecret, accountNumber: account[1], productCode: account[2], htsId },
  }
}

export function kisErrorText({ status, code, message }: ApiError): string {
  if (status === 401) return '로그인한 뒤에 연결할 수 있어요.'
  if (code === 'CONSENT_REQUIRED') return '필수 약관에 동의한 뒤에 연결할 수 있어요.'
  if (code === 'CSRF_INVALID') return '로그인 정보가 바뀌었어요. 다시 눌러 주세요.'
  if (code === 'KIS_AUTH_FAILED') return '한국투자증권이 이 정보를 받지 않았어요. 앱키, 앱시크릿, 계좌번호를 확인해 주세요.'
  // status 0은 서버에 닿지 못한 때
  if (status === 0 || status >= 500) return '지금은 연결하지 못했어요. 잠시 뒤에 다시 해 주세요.'
  return message
}

export type LinkState =
  | { kind: 'loading' }
  | { kind: 'linked' }
  | { kind: 'none' }
  /** 로그인이나 동의가 먼저라 지금은 적을 수 없다 */
  | { kind: 'blocked'; text: string }
  | { kind: 'unknown' }

export function linkState(result: ApiResult<BrokerAccount[]>): LinkState {
  if (result.ok) return { kind: result.data?.length ? 'linked' : 'none' }
  const { status, code } = result.error
  if (status === 401 || code === 'CONSENT_REQUIRED') return { kind: 'blocked', text: kisErrorText(result.error) }
  return { kind: 'unknown' }
}

const UNREACHED = { ok: false, error: { status: 0, code: 'NETWORK', message: '서버에 닿지 못했어요.' } } as const

async function call<T>(init: RequestInit): Promise<ApiResult<T>> {
  try {
    return await readApiResponse<T>(await fetch('/api/accounts', init))
  } catch {
    return UNREACHED
  }
}

export const listAccounts = (signal?: AbortSignal) => call<BrokerAccount[]>({ signal })

const linked = new Set<() => void>()
/** 계좌를 새로 연결하면 알린다. 돌려준 함수를 부르면 그만 받는다 */
export function onAccountLinked(listener: () => void): () => void {
  linked.add(listener)
  return () => {
    linked.delete(listener)
  }
}

const NO_TOKEN = { ok: false, error: { status: 401, code: 'NO_CSRF_TOKEN', message: '로그인 정보가 없어요.' } } as const

/** csrfToken은 로그인 응답에서 받는다. 없으면 서버가 403으로 막으므로 앱키를 아예 보내지 않는다 */
export async function connectAccount(credentials: KisCredentials, csrfToken?: string): Promise<ApiResult<BrokerAccount>> {
  if (!csrfToken) return NO_TOKEN
  const result = await call<BrokerAccount>({
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken },
    body: JSON.stringify(credentials),
  })
  if (result.ok) linked.forEach((listener) => listener())
  return result
}
