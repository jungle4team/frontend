// 진짜 음성. 브라우저 마이크 → GPT-Live(WebRTC) → 팀 AI 서버(ai#14)가 문장을 읽고 답을 보냄.
// localhost에서 AI 서버를 켰을 때만 됨. 공유 페이지에는 AI 서버가 없어서 켜지지 않음 (vite.config.ts가 /__jay/voice와 /agent를 AI 서버로 넘김).
// OpenAI 키는 AI 서버에만 있고 화면에는 오지 않음. 여기서는 듣고 전하기만 하고, 화면을 바꾸거나 주문을 여는 것은 ai.js가 함
import { LOCAL } from './real.js';
export { LOCAL };
const OFFLINE = 'AI 서버에 연결하지 못했어요.\nAI 서버를 켠 뒤에 다시 눌러 주세요.';

async function session(signal, sdp) {
  const r = await fetch('/__jay/voice', { method: sdp ? 'POST' : 'GET', headers: { 'X-Jay-Voice': '1', 'Content-Type': 'application/sdp' }, body: sdp, signal }), d = await r.json().catch(() => { throw Error(OFFLINE) });
  if (!r.ok || !d.limit || (sdp && !d.sdp)) throw Error(d.error ?? OFFLINE); return d;
}

/* 글로 적은 말을 AI 서버에 물음. 서버가 없으면 null */
export async function askServer(text, talk) {
  if (!LOCAL) return null; const id = crypto.randomUUID();
  try {
    const r = await fetch('/agent/requests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ request_id: id, conversation_id: talk, input_type: 'text', text }), signal: AbortSignal.timeout(30000) }), d = await r.json();
    return r.ok && d.request_id === id && d.answer ? d : null;
  } catch { return null }
}

const MIC = { NotAllowedError: '브라우저에서 마이크를 허용한 뒤 다시 눌러 주세요.', NotFoundError: '마이크를 찾을 수 없어요.', NotReadableError: '다른 앱에서 마이크를 쓰고 있는지 확인해 주세요.' };
const fault = e => { // 오류 원문에는 계정 정보가 들어 있을 수 있어 빠진 권한 이름만 보여 줌
  if (e?.code !== 'missing_scope') return 'GPT-Live에서 음성을 처리하지 못했어요.';
  return `OpenAI 키에 권한이 모자라요.\n${e.message?.match(/\bapi\.[a-z0-9_.:-]+/gi)?.map(s => s.replace(/\.$/, '')).join(', ') || 'missing_scope'}`;
};

/* 한 번 켠 마이크. ui: ready(), heard(글자), start(), drop(), command(답, 말한 문장) → 읽어 줄 말이나 null, end(까닭) */
export function listen(ui) {
  const off = new AbortController(), { signal } = off, audio = new Audio(), seen = new Set(); let mic, pc, ch, ws, on = false, last = '', T, req = { id: '', used: true };
  const guard = setTimeout(() => stop('음성 연결이 늦어서 멈췄어요. 다시 눌러 주세요.'), 45000);
  function stop(why) {
    if (signal.aborted) return; off.abort(); clearTimeout(guard); clearTimeout(T); ws?.close(); mic?.getTracks().forEach(t => t.stop()); audio.pause(); audio.srcObject = null;
    if (ch?.readyState === 'open') try { ch.send(JSON.stringify({ type: 'session.close' })) } catch { /* 이미 끊긴 연결 */ }
    ch?.close(); pc?.close(); ui.end(why);
  }
  const speak = (content, delegation_id) => { try { ch.send(JSON.stringify({ type: 'session.commentary.append', event_id: crypto.randomUUID(), delegation_id, content })) } catch { stop('답을 읽어 주지 못했어요.') } };
  /* AI 서버의 이벤트 (ai 레포 README의 'WebSocket 이벤트 순서'). 마지막으로 시작한 요청의 첫 답만 받음 */
  async function take(m) {
    if (signal.aborted || !on || ch?.readyState !== 'open') return; const { type, text, request_id: id, delegation_id: d } = m;
    if (type === 'request_started') { if (!id || seen.has(id)) return; seen.add(id); req = { id, used: false }; return ui.start() }
    if (type === 'request_cancelled') { if (id && id === req.id) { req.used = true; ui.drop() } return }
    if (!text) return; if (type === 'caption') return ui.heard(text); if (type !== 'command') return;
    if (m.repeat) return speak(last || '아직 안내한 것이 없어요.', d); // 다시 듣기에는 요청 ID가 없음. 직전 안내만 읽음
    if (id !== req.id || req.used) return; req.used = true;
    const said = await ui.command(m, text); if (said == null || id !== req.id) return; last = said; if (!signal.aborted) speak(said, d); // 그사이 새로 말했으면 늦은 답은 읽지 않음
  }
  (async () => {
    if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) throw Error('Chrome이나 Edge에서 localhost로 열어 주세요.');
    await session(signal); mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); if (signal.aborted) return mic.getTracks().forEach(t => t.stop());
    const track = mic.getAudioTracks()[0], lost = () => stop('음성 연결이 끊겼어요. 다시 눌러 주세요.'); track.onended = () => stop('마이크 연결이 끊겼어요.');
    pc = new RTCPeerConnection(); pc.addTrack(track, mic); pc.ontrack = e => { if (signal.aborted) return; audio.srcObject = e.streams[0] ?? new MediaStream([e.track]); audio.play().catch(() => {}) };
    pc.onconnectionstatechange = () => { if (['failed', 'disconnected'].includes(pc.connectionState)) lost() };
    ch = pc.createDataChannel('oai-events'); ch.onclose = ch.onerror = lost;
    ch.onmessage = ({ data }) => {
      if (signal.aborted) return; const e = JSON.parse(data);
      if (e.type === 'session.started') { on = true; clearTimeout(guard); ui.ready() }
      else if (e.type === 'session.closed') stop('음성 연결이 끝났어요.');
      else if (e.type === 'session.error' || e.type === 'error') stop(fault(e.error ?? e));
      else if (on && (e.type === 'session.input_transcript.delta' || e.type === 'session.delegation.created')) { const { type, event_id, delta, start_ms, end_ms, offset_ms, delegation: g } = e; ws?.send(JSON.stringify({ type, event_id, delta, start_ms, end_ms, offset_ms, delegation: g && { id: g.id, target: g.target } })) }
    };
    await pc.setLocalDescription(await pc.createOffer()); if (pc.iceGatheringState !== 'complete') await new Promise(ok => pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && ok(), { signal })); signal.throwIfAborted();
    await new Promise((ok, no) => { ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/__jay/voice/events`); ws.onopen = ok; ws.onerror = ws.onclose = () => { no(Error(OFFLINE)); stop('AI 서버와 연결이 끊겼어요.') }; ws.onmessage = ({ data }) => take(JSON.parse(data)).catch(() => stop('음성 명령을 처리하지 못했어요.')) }); signal.throwIfAborted();
    const from = Date.now(), a = await session(signal, pc.localDescription.sdp); signal.throwIfAborted(); T = setTimeout(() => stop(`${Math.round(a.limit / 60)}분이 지나서 마이크를 껐어요.`), Math.max(0, from + a.limit * 1000 - Date.now()));
    await pc.setRemoteDescription({ type: 'answer', sdp: a.sdp });
  })().catch(e => stop(MIC[e.name] ?? (e.name === 'Error' ? e.message : OFFLINE)));
  addEventListener('pagehide', () => stop(), { signal }); return { stop };
}
