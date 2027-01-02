// 자막이 얼마나 늦는지 잰다. 시간만 남기고 말한 내용과 소리는 남기지 않는다

export type Delay = {
  /** sideband는 서버가 GPT-Live에 직접 붙은 연결, relay는 브라우저가 전사를 중계하던 예전 연결 */
  path: 'sideband' | 'relay'
  /** 말을 시작한 때부터 첫 전사를 받을 때까지(ms). 마이크 소리로 잴 수 없으면 null */
  toText: number | null
  /** 첫 전사를 받은 때부터 화면에 그릴 때까지(ms) */
  toScreen: number
  /** 첫 전사를 받은 때부터 서버가 되돌려 준 자막이 올 때까지(ms). 예전 방식이면 이만큼 더 늦게 보였다 */
  toServer?: number
}

/** 화면에 그려질 때까지 기다린다. 가려진 탭은 그리지 않으므로 오래 붙잡지 않는다 */
export function painted() {
  if (typeof requestAnimationFrame === 'undefined') return Promise.resolve()
  return new Promise<void>((resolve) => {
    const late = setTimeout(resolve, 200)
    requestAnimationFrame(() => setTimeout(() => {
      clearTimeout(late)
      resolve()
    }))
  })
}

/** 마이크 소리의 크기로 말을 시작한 때를 안다 */
export function watchVoice(mic: MediaStream) {
  if (typeof AudioContext === 'undefined') return { startedAt: () => null, stop() {} }
  const context = new AudioContext()
  const meter = context.createAnalyser()
  meter.fftSize = 1024
  context.createMediaStreamSource(mic).connect(meter)
  const wave = new Float32Array(meter.fftSize)
  let started: number | null = null
  let loudAt = -Infinity
  const timer = setInterval(() => {
    meter.getFloatTimeDomainData(wave)
    if (Math.sqrt(wave.reduce((sum, value) => sum + value * value, 0) / wave.length) < 0.02) return
    const now = performance.now()
    // 0.8초 넘게 조용했으면 새로 말을 시작한 것이다
    if (now - loudAt > 800) started = now
    loudAt = now
  }, 30)
  return {
    startedAt: () => started,
    stop() {
      clearInterval(timer)
      void context.close()
    },
  }
}

export function createDelay(path: () => Delay['path'], startedAt: () => number | null, done: (delay: Delay) => void) {
  let row: Delay | null = null
  let textAt = 0
  let begun = -1
  return {
    /** 발화의 첫 전사를 받아 자막으로 넘긴 직후에 부른다 */
    async first() {
      textAt = performance.now()
      const began = startedAt()
      // 같은 소리로 두 번 재지 않는다
      const toText = began !== null && began !== begun ? Math.round(textAt - began) : null
      if (began !== null) begun = began
      const mine: Delay = (row = { path: path(), toText, toScreen: 0 })
      const from = textAt
      await painted()
      mine.toScreen = Math.round(performance.now() - from)
      if (mine.path === 'sideband') done(mine)
    },
    /** 예전 서버가 같은 발화의 자막을 돌려줬다 */
    server() {
      if (!row || row.toServer !== undefined) return
      row.toServer = Math.round(performance.now() - textAt)
      done(row)
    },
  }
}
