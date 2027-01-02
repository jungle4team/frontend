// 대화창이 정해 둔 규칙으로 알아듣는 말. 화면을 바꿀 값만 돌려주고, 주문하는 길은 없다.
// 주문 조건과 여기서 못 알아듣는 말은 forAgent로 골라 AI 서버에 묻는다
import { changeClass, formatNumber, formatRate, formatSigned } from '../../shared/format'
import { accountNote } from '../account/live'
import { timeText } from '../account/rules'
import type { Balance } from '../account/types'
import { GROUPS, isOn, parseMas, toggle, type ChartSettings } from '../chart/settings'
import { findStocks, nameOf } from './stocks'
import type { Action, Reply, Row, Screen, View } from './types'

/** back은 되돌리기, past는 지난 대화 펼치기 */
export type Answer = { reply: Reply; change?: Partial<View>; back?: 'undo' | 'redo'; past?: boolean; unknown?: boolean }

// 받침에 맞춰 조사를 붙인다
const hasBatchim = (word: string) => {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  return code >= 0 && code < 11172 && code % 28 > 0
}
const josa = (word: string, after: '을' | '은') => word + (hasBatchim(word) ? after : after === '을' ? '를' : '는')
const copula = (word: string) => word + (hasBatchim(word) ? '이에요' : '예요')

const say = (text: string, more: Partial<Reply> = {}): Answer => ({ reply: { text, ...more } })
const no = (text: string, more: Partial<Reply> = {}): Answer => say(text, { ...more, failed: true })

const openStock = (label: string, symbol: string): Action => ({ label, kind: 'apply', change: { screen: 'stock', symbol } })

const SCREEN_NAMES: Record<Screen, string> = { home: '홈', briefing: '브리핑', account: '내 계좌', my: '내 탭', settings: '설정', mypage: '마이페이지', stock: '상세 창' }

/** 서버에 아직 없는 자료. 다른 값으로 바꿔 답하지 않는다 */
const noData = (name: string) => no(`${josa(name, '은')} 서버에 아직 없어서 보여 드릴 수 없어요.`)
const NEWS = /뉴스|기사|공시|소식/
const MISSING: [said: RegExp, name: string][] = [
  [/성과|리포트|실현\s*(손익|수익)|누적\s*수익|승률|((이번|지난|저번)\s*(주|달|분기|해)|올해|작년|지난해).*(수익|손익|벌|잃)/, '지난 기간의 성과'],
  [/포트폴리오|점검|분산|위험|(구매|산|매수)\s*이유|행동\s*(로그|기록)|투자\s*성향|(매매|투자)\s*(습관|패턴|스타일)/, '계좌 분석'],
  [/브리핑|일정|코스피|코스닥|증시|시장(?!가)|지수/, '시장 지표와 일정'],
  [/순위|상위|급등|급락|조건\s*검색/, '시장 순위'],
]

function go(view: View, screen: Screen, opened: string): Answer {
  if (view.screen === screen) return say(`지금 보고 있는 화면이 ${copula(SCREEN_NAMES[screen])}.`)
  return { reply: { text: opened }, change: { screen } }
}

// 주문과 돈 옮기기는 하지 않고, 사라거나 팔라는 말도 하지 않는다
const AMEND = /(주문|예약).{0,6}(취소|정정|고쳐|바꿔|바꾸)(?!.*(내역|현황|목록))/
const ADVICE = /살까|팔까|사도\s*(돼|될|괜)|팔아도|사야\s*(해|할|하|되)|팔아야|추천|오를까|내릴까|전망/
const ORDER = /사\s*줘|사\s*주|사고\s*싶|팔고\s*싶|매수\s*(해|하|넣|주문|좀)|팔아|매도\s*(해|하|넣|좀)|주문\s*(넣|해|걸)|\d+\s*주(?!봉).{0,8}(사|팔)/
const MONEY = /(출금|이체|송금|환전)\s*(해|시켜|부탁)/

const REDO = /^다시\s*(바꿔|해)\s*(줘|줄래|주세요)?[.!]?$|(되돌리기|되돌린\s*(거|것))\s*취소/
const UNDO = /되돌려|되돌리|원래대로|방금.{0,6}취소/
const OFF = /꺼|끄|빼|지워|지우|없애|숨겨|해제/

const TERMS: [RegExp, string][] = [
  [/rsi/i, 'RSI는 최근 오른 폭과 내린 폭을 견줘 0에서 100으로 나타내요. 70 위면 많이 올랐고 30 아래면 많이 내렸다는 뜻이지, 사고팔 신호는 아니에요.'],
  [/macd/i, 'MACD는 짧은 평균과 긴 평균의 차이예요. 흐름의 방향과 세기를 볼 때 써요.'],
  [/볼린저|볼밴/, '볼린저밴드는 20일 평균에서 보통 벗어나는 폭을 위아래로 그린 띠예요.'],
  [/이평|이동\s*평균/, '이동평균선은 앞선 며칠 종가의 평균을 이은 선이에요. 20일선은 20일치 평균이에요.'],
  [/호가/, '호가는 사고팔려고 걸어 둔 가격이에요. 가격대마다 움직이는 한 단계가 정해져 있어요.'],
  [/예수금/, '예수금은 증권 계좌에 있는 현금이에요. 주식을 판 돈은 거래일로 이틀 뒤에 들어와요.'],
  [/상한가|하한가/, '하루에 움직일 수 있는 가장 높은 가격과 가장 낮은 가격이에요. 어제 종가에서 위아래로 30%까지예요.'],
]

const FRAMES: [RegExp, View['frame'], string][] = [
  [/일봉|날봉/, 'day', '일봉'],
  [/주봉/, 'week', '주봉'],
  [/월봉/, 'month', '월봉'],
]
const NO_FRAME = /분\s*봉|시간\s*봉|년\s*봉|연봉/

const ITEMS = GROUPS.flatMap((group) => group.items)
const INDICATORS: [name: string, said: RegExp][] = [
  ['일목균형표', /일목|구름대/],
  ['볼린저밴드', /볼린저|볼밴/],
  ['MACD', /macd|맥디/i],
  ['RSI', /rsi|알에스아이/i],
  ['스토캐스틱', /스토캐/],
  ['거래량', /거래량(?!\s*(비율|순위|많|상위|얼마))/],
  ['매물대', /매물대/],
  ['OBV', /obv/i],
  ['엔벨로프', /엔벨로프/],
  ['파라볼릭 SAR', /파라볼릭|\bsar\b/i],
  ['ADX', /adx|dmi/i],
  ['CCI', /cci/i],
  ['ATR', /\batr\b/i],
]
const UNKNOWN = /vwap|브이왑|켈트너|keltner|돈치안|donchian|슈퍼\s*트렌드|super\s*trend|윌리엄스|williams|\bmfi\b|\btrix\b|피벗|pivot|심리도|모멘텀|\broc\b|렌코|renko|카기|엘리어트|파동|프랙탈/i

const days = (n: number) => `${n}일선`

// 봉 주기와 지표. 한 문장에 있는 것을 모두 바꾼다. "일봉에 20일선이랑 RSI 보여줘"
function chartAnswer(text: string, view: View, symbol: string | undefined): Answer | undefined {
  const off = OFF.test(text)
  const frame = FRAMES.find(([said]) => said.test(text))
  const isMa = /이평|이동\s*평균/.test(text)
  const numbers = isMa || /\d+\s*일\s*선/.test(text) ? parseMas(text.replace(/\d+\s*(분|시간|원|만|%|배|월|년)/g, '')) : []
  const named = INDICATORS.filter(([, said]) => said.test(text)).map(([name]) => ITEMS.find((item) => item.name === name)!)
  const allOff = /지표.*(꺼|지워|없애)/.test(text) && !named.length && !isMa && !numbers.length
  const unknown = text.match(UNKNOWN)?.[0]

  if (!frame && NO_FRAME.test(text)) return no('그 주기는 없어요. 지금은 일봉, 주봉, 월봉이 있어요.')
  if (!frame && !isMa && !numbers.length && !named.length && !allOff && !unknown) return

  let chart: ChartSettings = view.chart
  const did: string[] = []
  const change: Partial<View> = { screen: 'stock' }
  if (symbol) change.symbol = symbol

  if (frame) {
    change.frame = frame[1]
    did.push(view.frame === frame[1] && view.screen === 'stock' ? `이미 ${frame[2]}이에요.` : `${frame[2]}으로 바꿨어요.`)
  }
  if (allOff) {
    chart = { ...chart, on: [], extras: [] }
    did.push('지표를 모두 껐어요.')
  }
  if (numbers.length) {
    const have = chart.on.includes('ma') ? chart.mas : []
    const names = numbers.map(days).join(', ')
    if (off) {
      const left = have.filter((n) => !numbers.includes(n))
      if (left.length === have.length) return no(`${josa(names, '은')} 켜져 있지 않아요.`)
      chart = left.length ? { ...chart, mas: left } : { ...chart, on: chart.on.filter((key) => key !== 'ma') }
      did.push(`${josa(names, '을')} 뺐어요.`)
    } else {
      // "바꿔", "만 보여"는 갈아 끼우고, 그 밖에는 더한다
      const replace = /만\s*(보|남|표|켜)|바꿔|바꾸|변경/.test(text) || (isMa && !/추가|넣|더해|더\s*보/.test(text))
      const next = replace ? numbers : [...new Set([...have, ...numbers])].sort((a, b) => a - b)
      if (next.length > 5) return no(`이동평균선은 다섯 개까지 그릴 수 있어요. 지금은 ${have.map(days).join(', ')}이 있어요.`)
      const same = next.length === have.length && next.every((n) => have.includes(n))
      if (!same) chart = { ...chart, on: chart.on.includes('ma') ? chart.on : [...chart.on, 'ma'], mas: next }
      did.push(same ? `${josa(names, '은')} 이미 켜져 있어요.` : replace ? `이동평균선을 ${next.map(days).join(', ')}으로 바꿨어요.` : `${josa(names, '을')} 넣었어요.`)
    }
  } else if (isMa) {
    const item = ITEMS.find((item) => item.name === '이동평균선')!
    if (isOn(chart, item) === off) chart = toggle(chart, item, !off)
    did.push(off ? '이동평균선을 껐어요.' : `이동평균선을 켰어요. ${chart.mas.map(days).join(', ')}이에요.`)
  }
  if (named.length) {
    const names = named.map((item) => item.name).join(', ')
    const moved = named.filter((item) => isOn(chart, item) === off)
    for (const item of moved) chart = toggle(chart, item, !off)
    did.push(moved.length ? `${josa(names, '을')} ${off ? '껐어요' : '켰어요'}.` : `${josa(names, '은')} 이미 ${off ? '꺼져' : '켜져'} 있어요.`)
  }
  if (chart !== view.chart) change.chart = chart
  // 상세 창을 새로 열거나 다른 종목으로 갈 때는 어느 종목인지 먼저 말한다
  const target = symbol ?? view.symbol
  if (did.length && (view.screen !== 'stock' || target !== view.symbol)) did.unshift(`${nameOf(target)} 상세 창을 열었어요.`)

  if (unknown) {
    const rows = GROUPS.map((group): Row => [group.title, group.items.map((item) => item.name).join(', ')])
    const text = `${did.length ? `${did.join('\n')}\n` : ''}"${unknown}"는 아직 없는 지표예요.\n지금 쓸 수 있는 지표예요.`
    return { ...no(text, { rows }), change: did.length ? change : undefined }
  }
  return { reply: { text: did.join('\n') }, change }
}

const priceRow = (view: View) => (symbol: string): Row => {
  const known = view.quoteOf?.(symbol)
  if (!known) return [nameOf(symbol), '–']
  const { price, prevClose } = known.quote
  return [nameOf(symbol), `${formatNumber(price)}원, ${formatRate(price, prevClose)}`, changeClass(price - prevClose)]
}

/** 화면이 받아 둔 현재가로 답한다. 받은 적이 없으면 상세 창을 열어 서버에서 받는다 */
function priceAnswer(view: View, symbols: string[]): Answer {
  const [first] = symbols
  const name = nameOf(first)
  const known = view.quoteOf?.(first)
  if (!known) {
    if (view.screen === 'stock' && view.symbol === first) return say(`${josa(name, '은')} 지금 창 위쪽의 현재가를 봐 주세요.`)
    return { reply: { text: `${name} 상세 창을 열었어요.\n현재가는 창 위쪽에 나와요.` }, change: { screen: 'stock', symbol: first } }
  }
  const { price, prevClose } = known.quote
  const reply: Reply = {
    text: `${josa(name, '은')} ${formatNumber(price)}원이에요.\n전날보다 ${formatRate(price, prevClose)} 움직였어요.`,
    rows: symbols.length > 1 ? symbols.map(priceRow(view)) : undefined,
    note: `${timeText(new Date(known.at).toISOString())}에 받은 KRX 현재가예요.`,
  }
  // 상세 창을 보고 있으면 그 종목으로 바꾸고, 아니면 열 수 있는 단추만 둔다
  if (view.screen === 'stock') return { reply, change: { symbol: first } }
  return { reply: { ...reply, actions: [openStock('상세 창 열기', first)] } }
}

// 계좌를 아직 읽을 수 없으면 까닭을 말한다
function knownAccount(view: View): { data: Balance; note: string; personal?: boolean } | { reply: Reply } {
  const account = view.account ?? { kind: 'none' as const }
  if (account.kind === 'live') return { data: account.balance, note: `실계좌 ${timeText(account.balance.fetchedAt)} 기준이에요.`, personal: true }
  if (account.kind === 'unlinked') {
    return { reply: { text: 'KIS API를 연결하면 알려드릴 수 있어요.', actions: [{ label: '연결하기', kind: 'apply', change: { screen: 'mypage' } }] } }
  }
  const text = account.kind === 'loading' ? '계좌를 불러오는 중이에요.\n잠시 뒤에 다시 물어봐 주세요.' : accountNote(account)!
  return { reply: { text, failed: true } }
}

function holdingAnswer(view: View, symbol: string): Answer {
  const name = nameOf(symbol)
  const known = knownAccount(view)
  if ('reply' in known) return { reply: known.reply }
  const holding = known.data.holdings.find((item) => item.symbol === symbol)
  const actions = view.screen === 'stock' && view.symbol === symbol ? undefined : [openStock('상세 창 열기', symbol)]
  if (!holding) return say(`${josa(name, '은')} 갖고 있지 않아요.`, { actions, note: known.note, personal: known.personal })
  return say(`${josa(name, '을')} ${formatNumber(holding.quantity)}주 갖고 있어요.`, {
    rows: [
      ['평균 단가', `${formatNumber(holding.averagePriceKrw)}원`],
      ['평가 손익', `${formatSigned(holding.evaluationPnlKrw)}원`, changeClass(holding.evaluationPnlKrw)],
      ['수익률', `${formatSigned(holding.returnPct, 2)}%`, changeClass(holding.returnPct)],
    ],
    note: known.note,
    personal: known.personal,
    actions,
  })
}

// 평단과 보유 수량을 분명히 묻는 말. "평단에", "보유 수량만큼"처럼 되물음에 하는 답은 여기 들지 않는다
const LOOKUP = /(평단가?|평균\s*(매입\s*)?단가|(매수|매입)\s*단가|보유\s*수량)(\s*(이|은|는|가|을|를|도))?\s*(좀\s*)?(얼마|몇|어떻게|뭐|알려|보여|확인|조회|궁금|\?)|몇\s*주\s*(야|이야|예요|에요|였|인지|인가|지(?![가-힣])|있|보유|갖|가지|들고|\?|$)/
const CASH = /예수금|주문\s*가능|현금|남은\s*돈|쓸\s*수\s*있는\s*돈/
const HOLDINGS = /보유|잔고|내\s*(종목|주식)|가진\s*(종목|주식|거|것)|갖고\s*있|들고\s*있|뭐\s*(갖|가지|들)/
const TOTAL = /계좌|총\s*자산|내\s*자산|내\s*(손익|수익)|평가\s*(손익|금액)/

// 계좌는 읽기만 한다. "보여줘"라고 하면 내 계좌로 옮긴다
function accountAnswer(text: string, view: View): Answer | undefined {
  const show = /보여|열어|띄워|가\s*줘|이동|옮겨/.test(text)
  const there = view.screen === 'account'
  const balanceTab: Partial<View> = { screen: 'account' }
  if (!CASH.test(text) && !HOLDINGS.test(text) && !TOTAL.test(text)) return
  const known = knownAccount(view)
  const personal = 'reply' in known ? undefined : known.personal
  const answer = (reply: Reply): Answer => ({
    reply: { ...reply, personal, actions: reply.actions ?? (show || there ? undefined : [{ label: '내 계좌 보기', kind: 'apply', change: balanceTab }]) },
    change: show && !there ? balanceTab : undefined,
  })
  if ('reply' in known) return answer(known.reply)
  const { data: account, note } = known

  if (CASH.test(text)) {
    return answer({
      note,
      text: `예수금은 ${formatNumber(account.depositKrw)}원이에요.`,
      rows: [['D+2 추정 예수금', `${formatNumber(account.d2EstimatedDepositKrw)}원`]],
    })
  }
  if (HOLDINGS.test(text)) {
    const { holdings, holdingsValueKrw } = account
    const rows = [...holdings]
      .sort((a, b) => b.evaluationAmountKrw - a.evaluationAmountKrw)
      .slice(0, 6)
      .map((item): Row => [item.name, `${formatNumber(item.quantity)}주, ${formatSigned(item.returnPct, 2)}%`, changeClass(item.returnPct)])
    return answer({ text: `${holdings.length}종목을 갖고 있고, 평가 금액은 ${formatNumber(holdingsValueKrw)}원이에요.`, rows, note })
  }
  if (TOTAL.test(text)) {
    const cost = account.holdingsValueKrw - account.evaluationPnlKrw
    const rate = cost > 0 ? ` (${formatSigned((account.evaluationPnlKrw / cost) * 100, 2)}%)` : ''
    return answer({
      note,
      text: `총자산은 ${formatNumber(account.totalAssetsKrw)}원이에요.\n평가 손익은 ${formatSigned(account.evaluationPnlKrw)}원${rate}이에요.`,
      rows: [
        ['평가 금액', `${formatNumber(account.holdingsValueKrw)}원`],
        ['예수금', `${formatNumber(account.depositKrw)}원`],
      ],
    })
  }
}

// 주문 건수도 실제 계좌가 있으면 조회한 것만 말한다. 빈 목록은 0건, null은 조회 실패다
function ordersAnswer(view: View): Answer {
  const known = knownAccount(view)
  if ('reply' in known) return { reply: known.reply }
  const orders = view.account?.kind === 'live' ? view.account.orders : null
  if (!orders) return { reply: { text: '오늘 주문은 불러오지 못했어요.\n잠시 뒤에 다시 물어봐 주세요.', failed: true } }
  return {
    change: view.screen === 'account' ? undefined : { screen: 'account' },
    reply: { text: `오늘 주문은 ${orders.length}건이에요.\n내 계좌의 '오늘 주문'에 있어요.`, note: known.note, personal: known.personal },
  }
}

function watchAnswer(text: string, view: View, symbols: string[]): Answer | undefined {
  if (!symbols.length) {
    if (!/보여|열|알려|뭐/.test(text)) return
    const actions: Action[] = [{ label: '홈에서 보기', kind: 'apply', change: { screen: 'home' } }]
    if (!view.watch.length) return say('관심 종목이 아직 없어요.', { actions })
    return say(`관심 종목이 ${view.watch.length}개 있어요.`, { rows: view.watch.slice(0, 8).map(priceRow(view)), actions })
  }
  const names = symbols.map(nameOf).join(', ')
  if (OFF.test(text) || /삭제|취소/.test(text)) {
    const watch = view.watch.filter((symbol) => !symbols.includes(symbol))
    if (watch.length === view.watch.length) return no(`${josa(names, '은')} 관심 종목에 없어요.`)
    return { reply: { text: `${josa(names, '을')} 관심 종목에서 뺐어요.` }, change: { watch } }
  }
  if (/추가|넣|담|등록|찍|해\s*줘/.test(text)) {
    const added = symbols.filter((symbol) => !view.watch.includes(symbol))
    if (!added.length) return say(`${josa(names, '은')} 이미 관심 종목이에요.`)
    return { reply: { text: `${josa(added.map(nameOf).join(', '), '을')} 관심 종목에 넣었어요.` }, change: { watch: [...added, ...view.watch] } }
  }
}

function themeAnswer(view: View, theme: View['theme']): Answer {
  const name = { light: '밝은 화면', dark: '어두운 화면', system: '기기 설정을 따르는 화면' }[theme]
  if (view.theme === theme) return say(`이미 ${name}이에요.`)
  return { reply: { text: `${name}으로 바꿨어요.` }, change: { theme } }
}

export function answer(text: string, view: View): Answer {
  const t = text.trim()
  if (/지난\s*대화|대화\s*기록/.test(t)) return { ...say('지난 대화는 왼쪽에 있어요. 누르면 다시 볼 수 있어요.'), past: true }
  const { symbols, choices, family } = findStocks(t)
  const symbol = symbols[0]

  if (AMEND.test(t)) return no('주문을 고치거나 취소하는 것도 제가 할 수 없어요.\n상세 창의 주문 칸과 내 계좌에서 직접 해 주세요.')
  if (ADVICE.test(t)) return no('사라거나 팔라는 의견은 드리지 않아요.')
  if (ORDER.test(t)) {
    const target = symbol ?? view.symbol
    const actions = view.screen === 'stock' && view.symbol === target ? undefined : [openStock('주문 칸 보기', target)]
    return no('주문은 제가 넣을 수 없어요.\n상세 창의 주문 칸에서 직접 넣어 주세요.', { actions })
  }
  if (MONEY.test(t)) return no('돈을 옮기거나 바꾸는 건 제가 할 수 없어요.')
  if (REDO.test(t)) return { ...say(''), back: 'redo' }
  if (UNDO.test(t)) return { ...say(''), back: 'undo' }

  if (/뭐야|뭐예요|뭐지|뭔데|뭔가요|무슨\s*뜻|설명/.test(t)) {
    const term = TERMS.find(([said]) => said.test(t))
    if (term) return say(term[1])
  }
  if (!symbol && choices.length) {
    const asks = choices.map((code): Action => ({ label: nameOf(code), kind: 'ask', text: t.replace(new RegExp(family!, 'i'), nameOf(code)) }))
    return say('어느 종목인가요?', { actions: asks })
  }

  if (/(시스템|기기)\s*(설정|모드|테마)?\s*(을|를)?\s*(따라|맞춰)|시스템\s*(테마|모드)/.test(t)) return themeAnswer(view, 'system')
  if (/다크|어두운|어둡게|검은\s*화면/.test(t)) return themeAnswer(view, 'dark')
  if (/라이트|밝은|밝게|흰\s*화면/.test(t)) return themeAnswer(view, 'light')

  if (/(창|상세|차트)(을|를)?\s*(좀\s*)?(닫|꺼)|^닫아\s*(줘|주세요)?$/.test(t)) {
    if (view.screen !== 'stock') return no('닫을 창이 없어요.')
    return { reply: { text: '상세 창을 닫았어요.' }, change: { screen: view.under } }
  }
  if (/관심/.test(t)) {
    const watch = watchAnswer(t, view, symbols)
    if (watch && view.watchReady === false) return no('관심 종목을 아직 불러오지 못했어요.\n잠시 뒤에 다시 말해 주세요.')
    if (watch) return watch
  }
  const chart = chartAnswer(t, view, symbol)
  if (chart) return chart

  if (symbol && /갖고|가지고|보유|들고|몇\s*주|평단|평균\s*단가|수익/.test(t)) return holdingAnswer(view, symbol)
  if (NEWS.test(t)) return noData('뉴스와 공시')
  if (symbol) {
    if (/얼마|가격|시세|현재가|어때|어떤데|올랐|내렸|떨어졌|몇\s*(%|퍼|프로)/.test(t)) return priceAnswer(view, symbols)
    if (view.screen === 'stock' && view.symbol === symbol) return say(`지금 보고 있는 종목이 ${copula(nameOf(symbol))}.`)
    return { reply: { text: `${nameOf(symbol)} 상세 창을 열었어요.` }, change: { screen: 'stock', symbol } }
  }

  if (/(주문|매매|체결|거래)\s*(내역|현황|기록)/.test(t)) return ordersAnswer(view)
  const account = accountAnswer(t, view)
  if (account) return account
  // 종목 이름 없이 평단이나 보유 수량을 물으면 보고 있는 종목으로 답하고, 아니면 종목을 묻는다
  if (LOOKUP.test(t)) return view.screen === 'stock' ? holdingAnswer(view, view.symbol) : say('어느 종목인지 함께 말해 주세요.\n"삼성전자 평단 얼마야?"처럼요.')

  const missing = MISSING.find(([said]) => said.test(t))
  if (missing) return noData(missing[1])

  if (/^홈$|홈\s*(으로|에서|화면|탭)?\s*(가|열|보여|옮|이동|돌아)|첫\s*화면/.test(t)) return go(view, 'home', '홈으로 옮겼어요.')
  if (/설정/.test(t)) return go(view, 'settings', '설정을 열었어요.')
  // 상세 창에서 종목 이름 없이 물으면 보고 있는 종목으로 답한다
  if (view.screen === 'stock' && /얼마|가격|시세|현재가/.test(t)) return priceAnswer(view, [view.symbol])

  return {
    ...no('잘 못 알아들었어요. 이런 말을 알아들어요.', {
      rows: [
        ['종목', '"삼성전자 얼마야?"'],
        ['차트', '"일봉으로 바꾸고 20일선 넣어줘"'],
        ['계좌', '"예수금 얼마 있어?"'],
        ['화면', '"내 계좌 보여줘"'],
      ],
    }),
    unknown: true,
  }
}

// 사거나 팔라는 말. "매수 이유"와 "매수 가능 금액"은 조회라 뺀다
const ORDER_WORD = /사\s*줘|사\s*주|사고\s*싶|팔고\s*싶|팔아|매수(?!\s*(이유|가능))|매도(?!\s*가능)|시장가|지정가|주문\s*(넣|해|걸)/
// 주문 조건을 말한 것. 수량만 말해도 조건이고, "20주선"은 이동평균이다
const TRADE = new RegExp(`${ORDER_WORD.source}|\\d+\\s*주(?!봉|선|일|간)`)
// 계좌를 묻는 말. "삼성전자 10주 있어?"처럼 수량이 있어도 주문이 아니다
const MINE = new RegExp(`${CASH.source}|${HOLDINGS.source}|${TOTAL.source}|갖고|가지고|들고|평단|평균\\s*단가|수익|손익|(매수|매도)\\s*가능|주\\s*있(어|나|니|지|는지)`)
// 계좌를 말해도 사고팔자는 말이거나, AI가 되물은 수량·가격에 하는 답("보유한 거 전부", "평단에")이면 AI에게 보낸다
const TRADING = new RegExp(`${ORDER_WORD.source}|팔[자래게]|팔\\s*거|사자|살[래게]|살\\s*거|담(아|자|을래)|더\\s*사|\\d+\\s*주\\s*(를\\s*)?정리|처분|익절|손절`)
const REPLY = /(전부|전량|모두|절반|\s(다|반))(\s*요)?[.!]?$|(?<![얼마느])만큼|(평단가?|평균\s*단가|예수금)\s*(에|으?로)(\s*\d+\s*주)?(\s*(해\s*줘|해|요))?[.!]?$/
// "매수 평단", "매수 단가", "매수했는데"의 매수는 사라는 말이 아니다
const PAST_TRADE = /(매수|매도)\s*(?=평단|평균|단가|했|한\s)/g
const SCREEN_VERB = /(보여|열어|바꿔|켜|꺼|닫아|빼|지워|가)\s*(줘|주세요|줄래)?[.!?]?$/

/**
 * AI 서버에 물어볼 말인가. 주문 조건, AI가 되물은 것에 하는 답, 규칙으로 못 알아듣는 말이다.
 * 의견, 정정과 취소, 돈 옮기기, 되돌리기, 내역 조회는 여기에서 답한다
 */
export function forAgent(text: string, view: View, asked = false) {
  const t = text.trim()
  if (AMEND.test(t) || ADVICE.test(t) || MONEY.test(t) || REDO.test(t) || UNDO.test(t) || /내역|현황|기록|대화/.test(t)) return false
  // 이미 산 일을 말하는 낱말을 빼고 봐야, 계좌를 묻는 말이 주문으로 읽히지 않는다
  const wished = t.replace(PAST_TRADE, '')
  // 평단과 보유 수량 조회는 주문 낱말("매수 평단")이 섞이거나 AI가 되묻는 중이어도 먼저 여기에서 답한다
  if (LOOKUP.test(t) && !TRADING.test(wished)) return false
  // 계좌를 말하면 말투와 상관없이 여기에서 답한다. 계좌 조회가 AI 서버로 나가지 않게, 되묻는 중이어도 같다
  if (MINE.test(t) && !TRADING.test(wished) && !REPLY.test(t)) return false
  if (TRADE.test(t)) return true
  const local = respond(t, view)
  // 되묻는 중이면 "삼성전자" 같은 짧은 답이 화면 말로 읽히므로, 화면을 시키는 말만 여기에서 한다
  if (asked) return !(local.change && SCREEN_VERB.test(t))
  return !!local.unknown
}

// 한 문장에 두 가지를 시키면 차례로 나눈다. "어두운 화면으로 바꾸고 삼성전자 보여줘"
const STEMS: Record<string, string> = {
  바꾸: '바꿔줘',
  켜: '켜줘',
  끄: '꺼줘',
  넣: '넣어줘',
  빼: '빼줘',
  지우: '지워줘',
  열: '열어줘',
  닫: '닫아줘',
  띄우: '띄워줘',
  '보여 주': '보여줘',
  보여주: '보여줘',
  추가하: '추가해줘',
}
const CUT = new RegExp(`(${Object.keys(STEMS).sort((a, b) => b.length - a.length).join('|')})고\\s+(?!다|모두|전부|나머지)`, 'g')

export function steps(text: string) {
  const list = text
    .replace(/((?:해|꿔|켜|꺼|어|여|려|워|아|애|빼|춰)\s?줘(?:요)?)[,.]?\s+(?:그리고|그\s?다음에?|또)?\s*(?=\S)/g, '$1\n')
    .replace(CUT, (_, stem: string) => `${STEMS[stem]}\n`)
    .replace(/\s(?:그리고|그\s?다음에?|이어서)\s/g, '\n')
    .split('\n')
    .map((part) => part.trim())
    .filter(Boolean)
  return list.length > 1 && list.length < 6 ? list : [text]
}

/** 두 가지 이상이면 차례로 처리하고, 앞의 것이 안 되면 뒤의 것은 하지 않는다 */
export function respond(text: string, view: View): Answer {
  const list = steps(text)
  if (list.length === 1) return answer(text, view)
  let now = view
  let change: Partial<View> = {}
  let result!: Answer
  const said: string[] = []
  // 앞의 말이 실계좌를 답했으면 합친 답도 저장하지 않는다
  let personal = false
  for (const [i, part] of list.entries()) {
    result = answer(part, now)
    personal ||= !!result.reply.personal
    if (result.back) return result
    change = { ...change, ...result.change }
    now = { ...now, ...result.change }
    const stop = result.reply.failed && i < list.length - 1
    said.push(result.reply.text)
    if (stop) {
      said.push(`그래서 "${list.slice(i + 1).join(', ')}"는 하지 않았어요.`)
      break
    }
  }
  return { ...result, reply: { ...result.reply, text: said.join('\n'), personal: personal || undefined }, change }
}

/** 바꾸려는 값 가운데 지금과 다른 것만. 다를 것이 없으면 undefined */
export function changed(view: View, change: Partial<View> = {}) {
  const real = Object.entries(change).filter(([key, value]) => JSON.stringify(view[key as keyof View]) !== JSON.stringify(value))
  return real.length ? (Object.fromEntries(real) as Partial<View>) : undefined
}

/** 되돌릴 때 쓰려고 바꾸기 전 값을 담아 둔다 */
export const before = (view: View, change: Partial<View>) =>
  Object.fromEntries(Object.keys(change).map((key) => [key, view[key as keyof View]])) as Partial<View>
