import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { loadEnv, type Plugin } from 'vite'

const instructions = [
  '너는 JAY의 한국어 차트 음성 도우미다. 짧은 존댓말로 답한다.',
  '사용자가 말하는 도중 대답하지 않는다. 네가 말하는 중 새 요청이나 정정이 들리면 문장 중간이라도 즉시 멈추고 끝까지 듣는다. 짧은 맞장구에는 계속 말한다.',
  '“잠깐”, “멈춰”에는 대꾸하지 말고 기다린다. “아니”, “말고” 뒤의 쉼은 말을 고치는 중이다. 이전 답을 이어 말하거나 다시 말해 달라고 재촉하지 않는다.',
  '정정하면 마지막으로 바꾼 내용을 우선한다. “다시 말해 줘”는 직전 차트 결과를 다시 읽도록 client에 위임한다.',
  '종목 차트 열기, 일봉·주봉·월봉 전환, 이동평균선과 지표 켜기·끄기는 반드시 매번 client에 위임한다.',
  '“주봉으로”, “RSI 꺼 줘”처럼 종목을 생략한 후속 요청도 새로 위임한다. 실행 결과를 받기 전에 성공했다고 말하지 않는다.',
  '결과는 한 문장으로 요약한다. 사용자가 끼어들어 취소하거나 바꾼 결과는 읽지 않는다.',
  '참고 용어: 삼전은 삼성전자, 하닉은 SK하이닉스, RSI, MACD, 볼린저밴드, 20일선, 120일선.',
].join('\n')

// 로컬 시연 전용. 키와 세션 설정은 Vite의 Node 프로세스에서만 사용한다.
export function voiceDevServer(): Plugin {
  return {
    name: 'jay-local-voice',
    apply: 'serve',
    configureServer(server) {
      const { mode, root } = server.config
      const env = loadEnv(mode, root, ['JAY_VOICE_ENV', 'OPENAI_API_KEY', 'MAX_SESSION_SECONDS'])
      let opening = false
      server.middlewares.use('/__jay/voice', async (req, res) => {
        const send = (status: number, data: object) => {
          res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
          res.end(JSON.stringify(data))
        }
        const host = req.headers.host ?? ''
        if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) ||
            !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '') ||
            req.headers['x-jay-voice'] !== '1' || req.url !== '/') return send(403, {})
        let config: Record<string, string | undefined> = env
        if (env.JAY_VOICE_ENV) {
          try { config = parseEnv(readFileSync(env.JAY_VOICE_ENV, 'utf8')) }
          catch { return send(503, { error: '음성 서버의 JAY_VOICE_ENV 경로를 확인해 주세요.' }) }
        }
        const key = config.OPENAI_API_KEY?.trim()
        const limit = Math.max(15, Math.min(120, Number(config.MAX_SESSION_SECONDS) || 120))
        if (!key) return send(503, { error: '로컬 서버에 OPENAI_API_KEY를 설정해 주세요.' })
        if (req.method === 'GET') return send(200, { limit })
        if (req.method !== 'POST' || req.headers.origin !== 'http://' + host ||
            req.headers['content-type'] !== 'application/sdp') return send(403, {})
        if (opening) return send(409, { error: '다른 음성 연결을 준비 중이에요.' })
        opening = true
        try {
          let sdp = ''
          req.setEncoding('utf8')
          for await (const chunk of req) {
            sdp += chunk
            if (sdp.length > 65536) return send(413, {})
          }
          if (!sdp.startsWith('v=0') || !sdp.includes('m=audio ')) return send(400, {})
          const upstream = await fetch('https://api.openai.com/v1/live/sessions', {
            method: 'POST',
            headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(25000),
            body: JSON.stringify({
              session: { model: 'gpt-live-1.2', store: false, instructions, delegation: { type: 'client' },
                audio: { output: { voice: 'noeul' } }, speech_eagerness: 'low' },
              transport: { type: 'webrtc', sdp },
            }),
          })
          if (!upstream.ok) {
            const hints: Record<number, string> = { 401: 'API 키를 확인해 주세요.', 403: 'Live 사용 권한을 확인해 주세요.', 429: '잔액과 사용 한도를 확인해 주세요.' }
            return send(502, { error: 'GPT-Live ' + upstream.status + ' · ' + (hints[upstream.status] ?? '세션 생성에 실패했어요.') })
          }
          const answer = (await upstream.json() as { transport?: { sdp?: string } }).transport?.sdp
          if (typeof answer !== 'string' || !answer.startsWith('v=0')) return send(502, { error: '음성 연결 응답을 확인해 주세요.' })
          send(200, { sdp: answer, limit })
        } catch {
          send(502, { error: 'GPT-Live에 연결하지 못했어요. 네트워크를 확인해 주세요.' })
        } finally {
          opening = false
        }
      })
    },
  }
}
