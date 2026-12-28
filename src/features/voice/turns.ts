type LiveEvent = {
  type: string
  event_id?: string
  delta?: string
  start_ms?: number
  end_ms?: number
  offset_ms?: number
  delegation?: { id: string; target: string }
}

const compact = (text: string) => text.replace(/[\s,，.。!?…]+/g, '')
const stopWords = /(?:잠깐(?:만요?|요)?|잠시만요?|기다려(?:줘|주세요)?|그만(?:해|해줘)?|멈춰(?:줘|주세요)?|스톱)$/
const waiting = (said: string) => stopWords.test(said) || /(?:말고|아니(?:야|요|고|라)?|정정할게)$/.test(said)
const backchannel = /^(응+|네+|어+|그래|맞아|음+|알겠어|고마워)$/
const command = /보여|바꿔|열어|띄워|켜|꺼|넣어|추가|빼줘|설정해|(?:[일주월]봉|일선|RSI|MACD|알에스아이|맥디)(?:으로|로)?$/i
const correcting = /말고|아니|정정할게/
export const repeatRequest = (text: string) =>
  /^(?:잠깐만?|아니요?|방금(?:거|꺼|답변)?)?(?:다시(?:한번)?|한번더)(?:말(?:씀)?해|읽어|들려|알려)(?:봐|줘요?|주세요|줄래요?)?$/.test(compact(text))

/** 전사와 위임은 어느 쪽이 먼저 올 수도 있다. 완성된 한 발화에만 화면 변경을 맡긴다. */
export function chartTurns(
  caption: (text: string) => void,
  handle: (text: string, id: string | null) => void,
) {
  const seen = new Set<string>()
  let text = ''
  let lastEnd = -1
  let consumed = -1
  let job: string | null = null
  let timer: ReturnType<typeof setTimeout>

  function flush() {
    const request = text.trim()
    const said = compact(request)
    const id = job
    text = ''
    job = null
    consumed = lastEnd
    // 늦게 도착한 위임이나 맞장구에 새 음성 답변을 붙이지 않는다.
    if (!said || backchannel.test(said)) return
    if (waiting(said)) {
      caption('듣고 있어요. 이어서 말씀하세요.')
      return
    }
    if (id || command.test(said) || repeatRequest(said) || correcting.test(said)) handle(request, id)
  }

  return {
    accept(event: LiveEvent) {
      if (event.event_id && seen.has(event.event_id)) return
      if (event.event_id) seen.add(event.event_id)
      if (event.type === 'session.input_transcript.delta' && event.delta) {
        if (event.end_ms != null && event.end_ms <= consumed) return
        const previous = compact(text)
        if (event.start_ms != null && lastEnd >= 0 && event.start_ms - lastEnd > 1800 && previous && !waiting(previous)) {
          text = ''
          job = null
        }
        text += event.delta
        lastEnd = event.end_ms ?? lastEnd
        const said = compact(text)
        caption(text)
        // 음성 중단은 GPT-Live에 맡기고 아직 실행하지 않은 차트 요청만 취소한다.
        if (stopWords.test(said)) {
          text = ''
          job = null
          consumed = lastEnd
          clearTimeout(timer)
          caption('듣고 있어요. 이어서 말씀하세요.')
          return
        }
      } else if (event.type === 'session.delegation.created') {
        const d = event.delegation
        if (!d?.id || d.target !== 'client' || seen.has('job:' + d.id)) return
        seen.add('job:' + d.id)
        if (!text && consumed >= 0 && event.offset_ms != null && event.offset_ms <= consumed) return
        job = d.id
      } else return
      clearTimeout(timer)
      const said = compact(text)
      // 문장 중간의 짧은 쉼에 위임이 와도 정정할 시간을 준다.
      const incomplete = /(?:으로|바꾸고|보여주고|그리고|이랑|하고|차트를)$/.test(said)
      const delay = waiting(said) ? 3000 : !said ? 2000 : incomplete ? 1500 : job ? 500 : 1500
      timer = setTimeout(flush, delay)
    },
    close() { clearTimeout(timer) },
  }
}
