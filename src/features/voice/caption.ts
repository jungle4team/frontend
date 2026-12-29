// GPT-Live가 DataChannel로 보내는 입력 전사를 발화 하나의 임시 자막으로 모은다.
// 확정된 문장은 서버가 command.text로 알려 주므로, 여기 모은 글은 보여 주기만 한다

export type Heard = { event_id?: string | null; delta?: string; start_ms?: number | null; end_ms?: number | null }

/** 이보다 오래 쉬었으면 새로 말한 것으로 본다. AI 서버의 발화 경계와 같다 */
const PAUSE = 1800

/** 멈추라는 말. 그다음 말은 앞말에 이어 붙이지 않는다 */
const HALT = /(?:잠깐(?:만요?|요)?|잠시만요?|멈춰(?:줘|주세요)?|그만(?:해|해줘)?|스톱)$/

const tight = (text: string) => text.replace(/[\s,，.。!?…]+/g, '')

export function createCaption() {
  const seen = new Set<string>()
  let text = ''
  let all = ''
  let lastEnd = -1
  let heardAt = 0
  let closed = false

  return {
    /** 지금까지의 자막. 같은 조각을 또 받았으면 null. first는 이 발화의 첫 조각인가 */
    add({ event_id, delta, start_ms, end_ms }: Heard, now: number) {
      if (!delta || (event_id && seen.has(event_id))) return null
      if (event_id) seen.add(event_id)
      const rest = start_ms != null && lastEnd >= 0 ? start_ms - lastEnd : now - heardAt
      const first = closed || !text || rest > PAUSE
      text = first ? delta : text + delta
      all = (all + tight(delta)).slice(-4000)
      if (end_ms != null) lastEnd = end_ms
      heardAt = now
      closed = HALT.test(tight(text))
      return { text: text.trim(), first }
    },
    /** 서버가 이 발화를 요청으로 확정했다. 다음 조각은 새 자막으로 시작한다 */
    close() {
      closed = true
    },
    /** 아직 요청이 되지 않은 말을 보여 주는 중인가 */
    open: () => !!text && !closed,
    /** 예전 AI 서버가 되돌려 준 전사인가. 이미 직접 보여 줬으니 또 띄우지 않는다 */
    has: (line: string) => !!tight(line) && all.includes(tight(line)),
  }
}
