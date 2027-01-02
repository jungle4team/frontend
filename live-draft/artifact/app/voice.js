// 음성. 브라우저 마이크 → GPT-Live(WebRTC) → 팀 AI 서버가 문장을 읽고 화면에서 할 일을 보냄 (vite.config.ts가 /__jay/voice와 /agent를 AI 서버로 넘김).
// 새 AI 서버(ai #19)는 GPT-Live에 직접 붙어(Sideband) 말을 듣고 답을 읽음. 화면은 받은 일을 하고 결과(action_result)만 돌려줌.
// 예전 서버(ai #14)는 브라우저가 말과 답을 중계함. 붙자마자 connection_ready를 보내는지로 한 번만 나눔. #19가 합쳐지면 예전 길은 지움
// OpenAI 키는 AI 서버에만 있고 화면에는 오지 않음. 여기서는 듣고 전하기만 하고, 화면을 바꾸거나 주문을 여는 것은 ai.js가 함
import { LOCAL } from './real.js';
export { LOCAL };
const OFFLINE = 'AI 서버에 연결하지 못했어요.\nAI 서버를 켠 뒤에 다시 눌러 주세요.';

async function session(signal, sdp, link) {
  const r = await fetch('/__jay/voice', { method: sdp ? 'POST' : 'GET', headers: { 'X-Jay-Voice': '1', 'Content-Type': 'application/sdp', ...(link && { 'X-Jay-Voice-Connection-Id': link }) }, body: sdp, signal }), d = await r.json().catch(() => { throw Error(OFFLINE) });
  if (!r.ok || !d.limit || (sdp && !d.sdp)) throw Error(d.error ?? OFFLINE); return d;
}

/* 글로 적은 말을 AI 서버에 물음. 서버가 없으면 null */
let plain = false; // 화면 상태를 받지 않는 예전 서버
export async function askServer(text, talk, limit = 30000, context) {
  if (!LOCAL) return null; const id = crypto.randomUUID();
  try {
    const r = await fetch('/agent/requests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ request_id: id, conversation_id: talk, input_type: 'text', text, ...(context && !plain && { context }) }), signal: AbortSignal.timeout(limit) }), d = await r.json();
    if (r.status === 422 && context && !plain) { plain = true; return askServer(text, talk, limit) }
    return r.ok && d.request_id === id && d.answer ? d : null;
  } catch { return null }
}

const MIC = { NotAllowedError: '브라우저에서 마이크를 허용한 뒤 다시 눌러 주세요.', NotFoundError: '마이크를 찾을 수 없어요.', NotReadableError: '다른 앱에서 마이크를 쓰고 있는지 확인해 주세요.' };
const fault = e => { // 오류 원문에는 계정 정보가 들어 있을 수 있어 빠진 권한 이름만 보여 줌
  if (e?.code !== 'missing_scope') return 'GPT-Live에서 음성을 처리하지 못했어요.';
  return `OpenAI 키에 권한이 모자라요.\n${e.message?.match(/\bapi\.[a-z0-9_.:-]+/gi)?.map(s => s.replace(/\.$/, '')).join(', ') || 'missing_scope'}`;
};

/* 받아 적은 조각을 한 자막으로 모음. 1.8초 넘게 쉬거나, 멈추라고 했거나, 서버가 말을 확정했으면 새 자막으로 시작 */
const HALT = /(?:잠깐(?:만요?|요)?|잠시만요?|멈춰(?:줘|주세요)?|그만(?:해|해줘)?|스톱)$/;
function captions() {
  const seen = new Set(); let text = '', end = -1, at = 0, done = true;
  return {
    add({ event_id: id, delta, start_ms: from, end_ms: to }) {
      if (!delta || id && seen.has(id)) return null; if (id) seen.add(id);
      const rest = from != null && end >= 0 ? from - end : Date.now() - at; text = done || rest > 1800 ? delta : text + delta; if (to != null) end = to; at = Date.now(); done = HALT.test(text.replace(/[\s,，.。!?…]+/g, '')); return text.trim();
    },
    close() { done = true }, open: () => !done,
  };
}
/* AI 서버는 안내를 한 줄, 300자까지만 받음 */
const oneLine = t => String(t).replace(/\s+/g, ' ').trim().slice(0, 300) || '화면을 확인해 주세요.';
const painted = () => new Promise(ok => { const t = setTimeout(ok, 300); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); ok() })) }); // 화면이 가려져 있으면 그리기가 멈춰서 기다리는 시간을 정해 둠

/* 한 번 켠 마이크. ui: ready(), heard(글자), start(), drop(), command(답, 말한 문장, 서버가 읽는지) → { t, fail }이나 null, context() → 지금 화면, end(까닭) */
export function listen(ui) {
  const off = new AbortController(), { signal } = off, audio = new Audio(), seen = new Set(), cap = captions(), none = { id: '', taken: true };
  let mic, pc, ch, ws, T, side = false, joined = false, begun = false, on = false, gone = false, last = '', req = none; // side: 새 서버, joined: 서버가 GPT-Live에 붙음, begun: GPT-Live가 시작됨, on: 말을 받음, gone: 서버와 끊김
  const guard = setTimeout(() => stop('음성 연결이 늦어서 멈췄어요. 다시 눌러 주세요.'), 45000), hangUp = () => { ws?.close(); ch?.close(); pc?.close() };
  function stop(why) {
    if (signal.aborted) return; off.abort(); clearTimeout(guard); clearTimeout(T); clearInterval(eye); mic?.getTracks().forEach(t => t.stop()); audio.pause(); audio.srcObject = null; if (req.id) ui.drop();
    if (side && ws && !gone) { // 새 서버는 GPT-Live를 직접 닫고 알려 줌. 마이크는 이미 껐으니 그동안 연결만 둠
      const late = setTimeout(hangUp, 3000), bye = () => { clearTimeout(late); hangUp() }; ws.onclose = ws.onerror = bye; ws.onmessage = ({ data }) => { if (String(data).includes('session_closed')) bye() };
      try { ws.send(JSON.stringify({ type: 'session_stop' })) } catch { bye() }
    } else { if (!side && ch?.readyState === 'open') try { ch.send(JSON.stringify({ type: 'session.close' })) } catch { /* 이미 끊긴 연결 */ } hangUp() }
    ui.end(why);
  }
  const speak = (content, delegation_id) => { try { ch.send(JSON.stringify({ type: 'session.commentary.append', event_id: crypto.randomUUID(), delegation_id, content })) } catch { stop('답을 읽어 주지 못했어요.') } };
  /* 새 서버에는 지금 화면이 바뀔 때마다 알려 줌. "이거", "첫 번째 거"를 알아듣는 데 씀. 이것을 모르는 서버는 그냥 흘려버림 */
  let told = '', eye = 0; const show = () => { if (!side || gone || ws?.readyState !== 1) return; const c = JSON.stringify(ui.context()); if (c !== told) { told = c; ws.send(`{"type":"screen_context","context":${c}}`) } };
  /* 준비가 모두 끝나야 말을 받음. 두 알림은 어느 쪽이 먼저 올지 모름 */
  function ready() { if (on || !begun || side && !joined) return; on = true; clearTimeout(guard); mic.getAudioTracks().forEach(t => t.enabled = true); show(); eye = setInterval(show, 700); ui.ready() }
  /* AI 서버의 이벤트 (ai 레포 README의 'WebSocket 이벤트 순서'). 마지막으로 시작한 요청의 첫 답만 받음 */
  async function take(m) {
    if (signal.aborted) return; const { type, text, request_id: id, delegation_id: d } = m;
    if (side && type === 'sideband_ready') { joined = true; return ready() }
    if (side && type === 'session_closed') { gone = true; return stop('음성 연결이 끝났어요.') }
    if (!on || ch?.readyState !== 'open') return;
    if (type === 'request_started') { if (!id || seen.has(id)) return; seen.add(id); req = { id, taken: false }; cap.close(); return ui.start() }
    if (type === 'request_cancelled') { if (id && id === req.id) { req = none; ui.drop(); if (!cap.open()) ui.heard('앞의 요청은 멈췄어요') } return } // 이미 열린 확인 단계는 사람이 닫음
    if (!text) return; if (type === 'caption') return side ? undefined : ui.heard(text); if (type !== 'command') return;
    if (m.repeat) return side ? undefined : speak(last || '아직 안내한 것이 없어요.', d); // 다시 듣기에는 요청 ID가 없음. 직전 안내만 읽음
    if (!id || id !== req.id || req.taken) return; req.taken = true; cap.close(); const mine = req, asks = side && !!m.action; // asks: 서버가 화면 결과를 기다림. 할 일이 없는 답은 서버가 바로 읽음
    let r; try { r = await ui.command(m, text, side && !asks) } catch { r = { t: '화면에서 처리하지 못했어요.', fail: 1 } }
    if (r && !r.fail && asks) await painted(); if (signal.aborted || req !== mine) return; req = none; // 하는 동안 취소됐거나 새로 말했거나 끝냈으면 알리지 않음
    const message = r ? oneLine(r.t) : null; if (message) last = message;
    if (asks) ws.send(JSON.stringify({ type: 'action_result', request_id: id, status: !r ? 'skipped' : r.fail ? 'failed' : 'applied', message })); else if (!side && message) speak(message, d);
  }
  /* 새 서버는 붙자마자 connection_ready를 보냄. 1초를 기다려도 없으면 예전 서버 */
  const connect = () => new Promise((ok, no) => {
    let known = false; const settle = link => { if (known) return; known = true; side = !!link; ok(link) }, lost = () => { gone = true; no(Error(OFFLINE)); stop('AI 서버와 연결이 끊겼어요.') };
    ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/__jay/voice/events`); ws.onopen = () => setTimeout(settle, 1000); ws.onerror = ws.onclose = lost;
    ws.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.type === 'connection_ready' && m.connection_id) settle(m.connection_id); else take(m).catch(() => stop('음성 명령을 처리하지 못했어요.')) };
  });
  (async () => {
    if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) throw Error('Chrome이나 Edge에서 localhost로 열어 주세요.');
    await session(signal); mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); if (signal.aborted) return mic.getTracks().forEach(t => t.stop());
    const track = mic.getAudioTracks()[0], lost = () => stop('음성 연결이 끊겼어요. 다시 눌러 주세요.'); track.onended = () => stop('마이크 연결이 끊겼어요.');
    pc = new RTCPeerConnection(); pc.addTrack(track, mic); pc.ontrack = e => { if (signal.aborted) return; audio.srcObject = e.streams[0] ?? new MediaStream([e.track]); audio.play().catch(() => {}) };
    pc.onconnectionstatechange = () => { if (['failed', 'disconnected'].includes(pc.connectionState)) lost() };
    ch = pc.createDataChannel('oai-events'); ch.onclose = ch.onerror = lost;
    ch.onmessage = ({ data }) => {
      if (signal.aborted) return; const e = JSON.parse(data);
      if (e.type === 'session.started') { begun = true; ready() }
      else if (e.type === 'session.closed') stop('음성 연결이 끝났어요.');
      else if (e.type === 'session.error' || e.type === 'error') stop(fault(e.error ?? e));
      else if (on && (e.type === 'session.input_transcript.delta' || e.type === 'session.delegation.created')) {
        if (side) { const t = cap.add(e); if (t) ui.heard(t); return } // 새 서버는 같은 이벤트를 GPT-Live에서 직접 받음. 화면은 자막만 보임
        const { type, event_id, delta, start_ms, end_ms, offset_ms, delegation: g } = e; ws?.send(JSON.stringify({ type, event_id, delta, start_ms, end_ms, offset_ms, delegation: g && { id: g.id, target: g.target } }));
      }
    };
    await pc.setLocalDescription(await pc.createOffer()); if (pc.iceGatheringState !== 'complete') await new Promise(ok => pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && ok(), { signal })); signal.throwIfAborted();
    const link = await connect(); signal.throwIfAborted(); if (side) track.enabled = false; // 서버가 GPT-Live에 붙기 전에 한 말은 놓치므로 그때까지 소리를 보내지 않음
    const from = Date.now(), a = await session(signal, pc.localDescription.sdp, link); signal.throwIfAborted(); T = setTimeout(() => stop(a.limit < 60 ? '정해진 시간이 지나서 마이크를 껐어요.' : `${Math.round(a.limit / 60)}분이 지나서 마이크를 껐어요.`), Math.max(0, from + a.limit * 1000 - Date.now()));
    await pc.setRemoteDescription({ type: 'answer', sdp: a.sdp });
  })().catch(e => stop(MIC[e.name] ?? (e.name === 'Error' ? e.message : OFFLINE)));
  addEventListener('pagehide', () => { stop(); hangUp() }, { signal }); return { stop };
}
