const digits = value => String(value).padStart(2, '0');
const dateOf = day => /^\d{4}-\d{2}-\d{2}$/.test(day) ? day.replaceAll('-', '.') : '';
const clock = time => typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(time) ? time : '';

// 거래일과 데이터를 가져온 시각은 주말·장 마감 뒤에 서로 다를 수 있다.
export function marketStamp({ venue, day, fetchedAt, tick }) {
  const market = { KRX: 'KRX', NXT: 'NXT', INTEGRATED: '통합' }[venue];
  const fields = ['한국투자증권', market];
  const time = clock(tick);
  const date = dateOf(day);
  if (date || time) fields.push([date, time, time ? '체결' : '기준'].filter(Boolean).join(' '));
  const at = typeof fetchedAt === 'string' && /(?:Z|[+-]\d\d:\d\d)$/.test(fetchedAt) ? Date.parse(fetchedAt) : NaN;
  if (Number.isFinite(at)) {
    const kst = new Date(at + 9 * 3600_000);
    const fetchedDate = dateOf(kst.toISOString().slice(0, 10));
    const when = [kst.getUTCHours(), kst.getUTCMinutes(), kst.getUTCSeconds()].map(digits).join(':');
    fields.push((date === fetchedDate ? '' : fetchedDate + ' ') + when + ' 조회');
  } else if (!time) fields.push('조회 시각 미제공');
  return fields.filter(Boolean).join(' · ');
}
