// 일정 달력의 날짜 계산. 날짜는 'YYYY-MM-DD', 달은 'YYYY-MM' 글로만 다뤄 시간대에 흔들리지 않게 한다

const KOREA = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' })

/** 한국 날짜 */
export const koreaToday = (now = new Date()) => KOREA.format(now)

export const monthOf = (date: string) => date.slice(0, 7)

export function shiftMonth(month: string, by: number): string {
  const moved = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + by, 1))
  return moved.toISOString().slice(0, 7)
}

export const monthTitle = (month: string) => `${month.slice(0, 4)}년 ${Number(month.slice(5, 7))}월`

/** 일요일부터 시작하는 주 단위 칸. 그 달이 아닌 앞뒤 빈칸은 null */
export function monthCells(month: string): (string | null)[] {
  const year = Number(month.slice(0, 4))
  const index = Number(month.slice(5, 7)) - 1
  const lead = new Date(Date.UTC(year, index, 1)).getUTCDay()
  const days = new Date(Date.UTC(year, index + 1, 0)).getUTCDate()
  const cells: (string | null)[] = Array(lead).fill(null)
  for (let day = 1; day <= days; day++) cells.push(`${month}-${String(day).padStart(2, '0')}`)
  while (cells.length % 7) cells.push(null)
  return cells
}

/** 달을 열었을 때 고를 날. 오늘이나 그 뒤의 첫 일정, 없으면 그 달의 마지막 일정. 일정이 없으면 null. dates는 빠른 날부터 */
export function pickDay(dates: string[], month: string, today: string): string | null {
  const inMonth = dates.filter((date) => monthOf(date) === month)
  return inMonth.find((date) => date >= today) ?? inMonth.at(-1) ?? null
}
