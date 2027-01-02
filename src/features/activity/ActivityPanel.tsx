import { useEffect, useState } from 'react'
import { activity } from './collector'
import './activity.css'

const rank = (rows: Record<string, number>) =>
  Object.entries(rows).sort((a,b) => b[1] - a[1]).slice(0, 5).map(([id,n]) => `${id} ${n}회`).join(' · ')
const names: Record<string, string> = {
  chart: '차트', order: '주문', book: '호가', watch: '관심종목', acOrd: '오늘 주문', acSum: '계좌 요약', acHold: '보유 종목',
  brNews: '뉴스·공시', rank: '조건검색', recent: '최근 본 종목', mine: '내 종목', sector: '업종',
}

export function ActivityPanel() {
  const [data, update] = useState(activity.snapshot)
  const [error, setError] = useState('')
  useEffect(() => {
    const read = () => update(activity.snapshot())
    read()
    return activity.subscribe(read)
  }, [])
  const { local, summary, report } = data
  return <section aria-label="행동 기록" className="activity-panel">
    <h2>행동 기록</h2>
    {report ? <>
      <h3>{report.title}</h3><p>{report.description}</p>
      <ul>{report.evidence.map((s,i) => <li key={i}>{s}</li>)}</ul><small>{report.asOf} 기준</small>
    </> : <p>{data.canReport ? '아직 도착한 분석이 없어요.' : '서버의 투자 성향 분석은 아직 연결되지 않았어요.'}</p>}
    {data.canReport && <button type="button" onClick={() => {
      setError('')
      void activity.refreshReport().catch(e => setError(e.message))
    }}>분석 조회</button>}
    {error && <p role="alert">{error}</p>}
    <label><input type="checkbox" checked={local} onChange={e => activity.setLocal(e.target.checked)} /> 이 창에서 사용 횟수 집계</label>
    <p>집계를 끄거나 로그아웃하면 이 창의 기록이 사라져요. 매수·매도는 버튼 사용 횟수예요.</p>
    {local && <>
      <p>종목 조회 · {rank(summary.symbols) || '아직 없어요'}</p>
      <p>조회 종목의 업종 · {rank(summary.sectors) || '아직 없어요'}</p>
      <p>업종 열기 · {rank(summary.sectorOpens) || '아직 없어요'}</p>
      <div className="activity-overflow">
        <table><thead><tr>{['블록', '클릭', '진입', '휠', '매수 선택', '매도 선택', '매수 검토', '매도 검토'].map(k => <th key={k}>{k}</th>)}</tr></thead>
          <tbody>{Object.entries(summary.blocks).map(([key, row]) => <tr key={key}>
            <th>{names[key] ?? key}</th><td>{row.click}</td><td>{row.hover}</td><td>{row.wheel}</td>
            <td>{row.buySelect}</td><td>{row.sellSelect}</td><td>{row.buyReview}</td><td>{row.sellReview}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <button type="button" onClick={() => activity.clearLocal()}>이 창의 기록 지우기</button>
    </>}
    {data.ready && <p role="status">전송 대기 {data.pending}건</p>}
    {data.failed && <p role="alert">기록 서버에 연결하지 못했어요.</p>}
  </section>
}
