// 봉 주기(분·시간·일·주·월·년). 시각은 한국 시간을 UTC 칸에 그대로 적은 값 (예: 09:00 → 09:00Z)
import type { Bar } from './types';

export type Frame = '1m' | '3m' | '5m' | '10m' | '15m' | '30m' | '1h' | '2h' | '4h' | 'day' | 'week' | 'month' | 'year';

export const FRAME_GROUPS: { title: string; items: { key: Frame; label: string }[] }[] = [
  { title: '분', items: [{ key: '1m', label: '1분' }, { key: '3m', label: '3분' }, { key: '5m', label: '5분' }, { key: '10m', label: '10분' }, { key: '15m', label: '15분' }, { key: '30m', label: '30분' }] },
  { title: '시간', items: [{ key: '1h', label: '1시간' }, { key: '2h', label: '2시간' }, { key: '4h', label: '4시간' }] },
  { title: '일·주·월·년', items: [{ key: 'day', label: '일' }, { key: 'week', label: '주' }, { key: 'month', label: '월' }, { key: 'year', label: '년' }] },
];

const MIN = 60_000;
const DAY = 86_400_000;
export const OPEN = 9 * 60; // 정규장 09:00~15:30
export const SESSION = 390; // 분
// 하루 장의 시작(자정부터 센 분)과 길이(분). 대체거래소와 통합 시세는 프리·애프터마켓까지 08:00~20:00
export type Session = { open: number; minutes: number };
export const REGULAR: Session = { open: OPEN, minutes: SESSION };
export const EXTENDED: Session = { open: 8 * 60, minutes: 720 };
const MINUTES: Partial<Record<Frame, number>> = { '1m': 1, '3m': 3, '5m': 5, '10m': 10, '15m': 15, '30m': 30, '1h': 60, '2h': 120, '4h': 240 };

export const isIntraday = (f: Frame) => f in MINUTES;
export const perDay = (f: Frame, s: Session = REGULAR) => Math.ceil(s.minutes / MINUTES[f]!);

// 시각 → 몇 번째 봉 칸인지. 장이 없는 시간은 건너뛰므로 칸 번호는 항상 1씩 이어짐.
// 날짜만 있는 시각(일봉에서 찍은 점, 사건)은 분·시간봉에서 그날 첫 봉이 됨
export function slotOf(f: Frame, t: number, s: Session = REGULAR): number {
  const day = Math.floor(t / DAY);
  const m = MINUTES[f];
  if (m) return day * perDay(f, s) + Math.min(perDay(f, s) - 1, Math.max(0, Math.floor(((t - day * DAY) / MIN - s.open) / m)));
  if (f === 'day') return day;
  if (f === 'week') return Math.floor((day + 3) / 7); // 월요일 시작
  const d = new Date(t);
  return f === 'month' ? d.getUTCFullYear() * 12 + d.getUTCMonth() : d.getUTCFullYear();
}

// 칸 번호 → 그 봉이 시작하는 시각
export function timeOf(f: Frame, slot: number, s: Session = REGULAR): number {
  const m = MINUTES[f];
  if (m) {
    const n = perDay(f, s);
    const day = Math.floor(slot / n);
    return day * DAY + (s.open + (slot - day * n) * m) * MIN;
  }
  if (f === 'day') return slot * DAY;
  if (f === 'week') return (slot * 7 - 3) * DAY;
  return f === 'month' ? Date.UTC(Math.floor(slot / 12), slot % 12, 1) : Date.UTC(slot, 0, 1);
}

export const merge = (a: Bar, b: Bar): Bar => ({ time: a.time, open: a.open, high: Math.max(a.high, b.high), low: Math.min(a.low, b.low), close: b.close, volume: a.volume + b.volume, pending: a.pending || b.pending });

// 작은 봉들을 모아 큰 봉으로
export function aggregate(bars: Bar[], f: Frame, session: Session = REGULAR): Bar[] {
  const out: Bar[] = [];
  let cur = NaN;
  for (const b of bars) {
    const s = slotOf(f, b.time, session);
    if (s === cur) out[out.length - 1] = merge(out[out.length - 1], b);
    else out.push({ ...b, time: timeOf(f, s, session) });
    cur = s;
  }
  return out;
}

// ---------- 글자 ----------
// 분봉의 시각을 적을 때 더할 분. 칸은 언제나 09:00부터 세고, 미국 장은 09:30에 열어서 30을 더해 적음
let shift = 0;
export const setShift = (minutes: number) => { shift = minutes; };
const two = (n: number) => String(n).padStart(2, '0');

// 봉 하나를 가리키는 말. 올해(기준 시각과 같은 해)가 아니면 연도를 붙임
export function fmtBar(f: Frame, t: number, now: number): string {
  const d = new Date(isIntraday(f) ? t + shift * MIN : t);
  const y = d.getUTCFullYear();
  if (f === 'year') return `${y}년`;
  if (f === 'month') return `${y}/${d.getUTCMonth() + 1}`;
  const day = `${y === new Date(now).getUTCFullYear() ? '' : `${y}/`}${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
  return isIntraday(f) ? `${day} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}` : f === 'week' ? `${day} 주` : day;
}

// 시간축 눈금. 날이나 해가 바뀌는 눈금에는 바뀐 날짜·연도를 적음
export function fmtTick(f: Frame, t: number, before: number | null): string {
  const d = new Date(isIntraday(f) ? t + shift * MIN : t);
  const p = before === null ? null : new Date(before);
  const y = d.getUTCFullYear();
  const newYear = !!p && p.getUTCFullYear() !== y;
  if (f === 'year' || newYear) return `${y}년`;
  if (f === 'month') return `${d.getUTCMonth() + 1}월`;
  const day = `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
  if (!isIntraday(f)) return day;
  return p && Math.floor(before! / DAY) === Math.floor(t / DAY) ? `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}` : day;
}
