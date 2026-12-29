// 장이 열리는 날과 시간. 돌려주는 시각은 진짜 시각(ms)이고, 날짜는 그 나라 달력의 날짜
const DAY = 86_400_000;
const MIN = 60_000;
const KST = 9 * 3_600_000;

// 쉬는 날 (월-일). 국내는 실제 시세를 쓰면 한국투자증권의 휴장일 자료로 덮어씀
const OFF = {
  KR: {
    2024: ['1-1', '2-9', '2-12', '3-1', '4-10', '5-1', '5-6', '5-15', '6-6', '8-15', '9-16', '9-17', '9-18', '10-1', '10-3', '10-9', '12-25', '12-31'],
    2025: ['1-1', '1-27', '1-28', '1-29', '1-30', '3-3', '5-1', '5-5', '5-6', '6-3', '6-6', '8-15', '10-3', '10-6', '10-7', '10-8', '10-9', '12-25', '12-31'],
    2026: ['1-1', '2-16', '2-17', '2-18', '3-2', '5-1', '5-5', '5-25', '6-3', '7-17', '8-17', '9-24', '9-25', '10-5', '10-9', '12-25', '12-31'],
    2027: ['1-1', '2-8', '2-9', '3-1', '5-5', '5-13', '8-16', '9-14', '9-15', '9-16', '10-4', '10-11', '12-27', '12-31'],
  },
  US: {
    2026: ['1-1', '1-19', '2-16', '4-3', '5-25', '6-19', '7-3', '9-7', '11-26', '12-25'],
    2027: ['1-1', '1-18', '2-15', '3-26', '5-31', '6-18', '7-5', '9-6', '11-25', '12-24'],
  },
};
// 여닫는 시각이 다른 날 (그 나라 시각의 분): 새해 첫날과 수능 날은 한 시간 늦게 엶. 미국은 연휴 앞날에 일찍 닫음
const ODD = {
  'KR2026-1-2': [600, 930], 'KR2026-11-19': [600, 990], 'KR2027-1-4': [600, 930], 'KR2027-11-18': [600, 990],
  'US2026-11-27': [570, 780], 'US2026-12-24': [570, 780], 'US2027-11-26': [570, 780],
};
const HOURS = { KR: [540, 930], US: [570, 960] };
const told = new Map(); // 한국투자증권이 알려 준 날 (연월일 → 여는 날인지)
export const learnDays = (days) => { for (const [d, on] of Object.entries(days)) told.set(d, on); };

const ny = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
// 그 시각이 그 나라에서 며칠 몇 분인지. day는 그 날짜를 UTC 칸에 적은 값
function local(region, t) {
  if (region === 'KR') { const k = t + KST; return { day: k - (((k % DAY) + DAY) % DAY), min: Math.floor((k % DAY) / MIN) }; }
  const p = Object.fromEntries(ny.formatToParts(t).map((x) => [x.type, Number(x.value)]));
  return { day: Date.UTC(p.year, p.month - 1, p.day), min: p.hour * 60 + p.minute };
}
// 그 나라 날짜와 분 → 진짜 시각
function real(region, day, min) {
  const t = day + min * MIN;
  if (region === 'KR') return t - KST;
  for (const h of [4, 5]) { const at = local('US', t + h * 60 * MIN); if (at.day === day && at.min === min) return t + h * 60 * MIN; } // 여름에는 네 시간, 겨울에는 다섯 시간 차이
  return t + 5 * 60 * MIN;
}
const ymd = (day) => new Date(day).toISOString().slice(0, 10).replaceAll('-', '');
export function isOpenDay(day, region = 'KR') {
  const on = region === 'KR' ? told.get(ymd(day)) : undefined;
  if (on !== undefined) return on;
  const d = new Date(day);
  const w = d.getUTCDay();
  return w > 0 && w < 6 && !OFF[region][d.getUTCFullYear()]?.includes(`${d.getUTCMonth() + 1}-${d.getUTCDate()}`);
}
const hours = (day, region) => { const d = new Date(day); return ODD[`${region}${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`] ?? HOURS[region]; };

// 오늘. 쉬는 날이면 가장 가까운 지난 거래일
export const lastOpenDay = () => { let { day } = local('KR', Date.now()); while (!isOpenDay(day)) day -= DAY; return day; };

// export type Phase = '쉬는 날' | '장 시작 전' | '장중' | '장 마감';
export function phaseOf(region, now = Date.now()) {
  const { day, min } = local(region, now);
  if (!isOpenDay(day, region)) return '쉬는 날';
  const [a, b] = hours(day, region);
  return min < a ? '장 시작 전' : min < b ? '장중' : '장 마감';
}
// 다음에 여는 시각
export function nextOpen(region, now = Date.now()) {
  let { day, min } = local(region, now);
  if (!isOpenDay(day, region) || min >= hours(day, region)[0]) do day += DAY; while (!isOpenDay(day, region));
  return real(region, day, hours(day, region)[0]);
}
// 가장 최근에 닫은 시각. 이보다 먼저 낸 주문은 그날로 끝난 것
export function lastClose(region, now = Date.now()) {
  let { day, min } = local(region, now);
  if (!isOpenDay(day, region) || min < hours(day, region)[1]) do day -= DAY; while (!isOpenDay(day, region));
  return real(region, day, hours(day, region)[1]);
}
// "12월 28일(월) 09:00". 한국 시각
export function whenText(t, now = Date.now()) {
  const d = new Date(t + KST);
  const time = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  return local('KR', t).day === local('KR', now).day ? `오늘 ${time}` : `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일(${'일월화수목금토'[d.getUTCDay()]}) ${time}`;
}
