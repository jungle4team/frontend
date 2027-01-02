import { isBlockType } from './layout'
import { createUiAgent } from './control'

const labels = [
  ['order', /매수매도|매도매수|주문(?:서|창|블[록럭])/], ['book', /호가/], ['chart', /차트|분봉/],
  ['watch', /관심종목/], ['acHold', /보유종목/], ['acSum', /계좌요약/], ['acOrd', /오늘주문/],
  ['txt', /글상자|글블[록럭]/], ['line', /구분선/], ['tabs', /탭나누기/], ['brIdx', /시장지표/],
  ['brSum', /장마감요약/], ['brIssue', /이슈/], ['brNews', /뉴스|공시/], ['brFlow', /수급|순매수/], ['brCal', /주요일정/],
] as const

// 대화창에서 배치 요청만 골라낸다. 지원하지 않는 작업은 원래 화면을 유지한다.
export function workspaceRequest(text: string, available: () => boolean) {
  const s = text.replace(/[\s.,!?·/]/g, '')
  if (/(?:매수|매도|주문|취소)(?:하기)?(?:버튼|단추).*(?:눌|누르|클릭|실행)/.test(s))
    return { ok: false as const, message: '주문 버튼은 직접 눌러 주세요.' }
  const create = /단타|단기매매|스캘핑/.test(s) && /탭/.test(s) && /만들|만드|구성해|꾸며|짜줘/.test(s)
  const side = /왼쪽|오른쪽|옆|나란히/.exec(s)
  const arrange = side && /놓|놔|맞춰|배치|옮|붙|나란히|띄워|둬/.test(s)
  const edit = /블[록럭]|내탭/.test(s) && /닫|숨겨|빼줘|열어|켜줘|추가/.test(s)
  const back = /^배치(?:를)?(?:되돌|다시적용|원래대로)/.test(s)
  if (!create && !arrange && !edit && !back) return null
  const fail = (message: string) => ({ ok: false as const, message })
  if (/안(?:닫|숨|감|꺼|빼|없애|열|켜|추가|넣|만들|옮|배치|해)|지말|않|필요없|방법|어떻게|알려|설명|궁금|해도돼|해도되|지마|말아|말고|취소|사줘|팔아|주문(?:해|넣)|(?:매수|매도)해|전량|\d+주/.test(s))
    return fail('배치를 그대로 뒀어요. 화면 요청만 따로 말씀해 주세요.')
  const agent = createUiAgent(available)
  if (create) return agent.execute({ op: 'create', preset: 'short' })
  if (back) return agent.execute({ op: s.includes('다시') ? 'redo' : 'undo' })
  const matches = labels.flatMap(([type, pattern]) => {
    const index = s.search(pattern)
    if (index < 0) return []
    const prefix = /(첫|두|세|네|[1-9]\d*)(?:번째|번)$/.exec(s.slice(0, index))?.[1]
    const ordinals: Record<string, number> = { 첫: 1, 두: 2, 세: 3, 네: 4 }
    return [{ type, index, id: prefix ? type + '~' + (ordinals[prefix] ?? prefix) : type }]
  }).sort((a, b) => a.index - b.index)
  if (matches.some((m) => !isBlockType(m.type))) return fail('이 화면에는 아직 그 블록이 없어요.')
  if (arrange && matches.length === 2) {
    const [item, anchor] = side.index < matches[1].index ? [matches[1], matches[0]] : matches
    return agent.execute({
      op: 'beside', id: item.id, anchor: anchor.id, match: /같은|맞춰|동일|똑같/.test(s),
      side: s.includes('왼쪽') ? 'left' : s.includes('오른쪽') ? 'right' : undefined,
    })
  }
  if (!edit || matches.length !== 1 || side) return null
  const { type, id } = matches[0]
  if (/닫|숨겨|빼줘/.test(s)) {
    if (!/(?:닫아|숨겨|감춰|빼|없애|꺼)(?:줘요?|주세요|주라|줄래요?|주실래요?|줄수있(?:어|을까)요?|주시겠어요?|라)?$/.test(s)) return fail('블록을 그대로 뒀어요. 닫으려면 “닫아 줘”라고 말씀해 주세요.')
    return agent.execute({ op: 'close', id })
  }
  return agent.execute({ op: s.includes('하나더') ? 'add' : 'open', type })
}
