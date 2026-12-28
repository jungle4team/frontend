import { respond, type Answer } from './commands'
import { findStocks, nameOf } from './stocks'
import type { View } from './types'

const unsupported = (): Answer => ({
  reply: { failed: true, text: '차트 명령만 알아들을 수 있어요. “하이닉스 주봉 보여 줘”처럼 말씀해 주세요.' },
})

function daysInKorean(original: string, value: string) {
  const digits = '영일이삼사오육칠팔구'
  const parts = /^(?:([일이삼사]?)백)?(?:([일이삼사오육칠팔구]?)십)?([일이삼사오육칠팔구]?)$/.exec(value.replace(/\s/g, ''))
  if (!parts) return original
  const factor = (n?: string) => n === undefined ? 0 : digits.indexOf(n || '일')
  const days = 100 * factor(parts[1]) + 10 * factor(parts[2]) + digits.indexOf(parts[3])
  return days >= 2 && days <= 400 ? days + '일선' : original
}

function normalize(text: string) {
  return text
    .replace(/알\s*에스\s*아이|r\s*s\s*i/gi, 'RSI')
    .replace(/엠\s*에이\s*씨\s*디|맥\s*디|m\s*a\s*c\s*d/gi, 'MACD')
    .replace(/([일주월])\s+봉/g, '$1봉')
    .replace(/([일이삼사오육칠팔구십백]+(?:\s+[일이삼사오육칠팔구십백]+)*)\s*일\s*선/g, daysInKorean)
}

// "삼전 일봉, 아니 주봉"은 종목을, "삼전 주봉 말고 하닉"은 봉 주기를 유지한다.
// 정정 표시가 없는 "삼전이랑 하닉"은 기존처럼 한 종목을 다시 묻는다.
function corrected(text: string) {
  const parts = text.split(/말고|아니(?:야|요|고|라)?|정정할게|잠깐(?:만)?/).map(s => s.trim())
  const latest = parts.pop()!
  if (!parts.length || !latest) return latest
  const current = findStocks(latest)
  const previous = parts.reverse()
  const stock = previous.map(findStocks).find(s => s.symbols.length || s.choices.length)
  const frame = previous.map(s => s.match(/[일주월]봉/)?.[0]).find(Boolean)
  const keepStock = !current.symbols.length && !current.choices.length && stock?.symbols.length === 1
    && /[일주월]봉|일선|이평|이동\s*평균|지표|RSI|MACD|볼린저|거래량/i.test(latest)
  const keepFrame = frame && !/[일주월]봉/.test(latest) && current.symbols.length === 1
  return [keepStock ? nameOf(stock.symbols[0]) : '', keepFrame ? frame : '', latest].join(' ').trim()
}

/** 음성 시연에서는 기존 응답에서 차트 변경만 가져온다. */
export function voiceChart(text: string, view: View): Answer {
  const command = corrected(normalize(text))
  if (!command) return unsupported()
  const { symbols, choices } = findStocks(command)
  if (symbols.length > 1 || choices.length) return { reply: { failed: true, text: '종목 하나를 정확히 말씀해 주세요.' } }
  const { change, reply } = respond(command, view)
  if (change?.screen !== 'stock' || reply.failed ||
      Object.keys(change).some(key => !['screen', 'symbol', 'frame', 'chart'].includes(key))) return unsupported()
  return { reply: { text: reply.text }, change }
}
