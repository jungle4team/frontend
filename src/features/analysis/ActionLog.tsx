// 행동 로그: 지금까지의 내 행동, 나는 어떻게 투자하는 사람인지
import { useMemo } from 'react'
import { balance, todayOrders } from '../account/mock'
import './ActionLog.css'
import { buildHistory } from './history'
import { buysOf, setStop, styleOf, useRecords } from './log'
import { After, Holding, Recent, Screens, Sectors, Style, Surge } from './LogPanels'
import { Panel } from './Panel'
import { useReasons } from './reasons'
import { Manage, RecordList } from './Records'
import { sectorOf } from './risk'

export function ActionLog({ onOpenStock }: { onOpenStock: (symbol: string) => void }) {
  const account = useMemo(() => balance(), [])
  const history = useMemo(() => buildHistory({ holdings: account.holdings, orders: todayOrders(), cashKrw: account.d2EstimatedDepositKrw }), [account])
  const records = useRecords()
  const { list: reasons } = useReasons()
  const all = useMemo(() => buysOf(history, reasons), [history, reasons])
  // 지운 뒤에는 그 전의 매매를 다시 보여 주지 않는다
  const buys = records.clearedAt ? [] : all
  const style = styleOf(buys)
  const rows = account.holdings.map((holding) => ({
    symbol: holding.symbol,
    name: holding.name,
    sector: sectorOf(holding.symbol),
    value: holding.evaluationAmountKrw,
    price: holding.currentPriceKrw,
    quantity: holding.quantity,
    day: holding.dayChangePct,
  }))
  const { on } = records
  const manage = <Manage on={on} cleared={records.clearedAt !== null} />

  if (!style)
    return (
      <>
        <Panel title="행동 로그">
          <p className="an-void sub">{records.clearedAt ? '쌓인 기록을 지웠어요. 지금부터 다시 모아요.' : '매수 기록이 모자라 아직 성향을 알 수 없어요.'}</p>
        </Panel>
        <RecordList records={records} buys={[]} reasons={reasons} />
        {manage}
      </>
    )

  return (
    <>
      <Style style={style} filled={history.fills.length} />
      <div className="an-two">
        <Sectors opened={records.views} rows={rows} on={on.views} />
        <Screens buys={buys} on={on.screens} />
      </div>
      <div className="an-two">
        <Surge buys={buys} on={on.surge} />
        <Holding days={history.days} buys={buys} stop={records.stop} onStop={setStop} />
      </div>
      <After buys={buys} />
      <Recent buys={buys} onOpenStock={onOpenStock} />
      <RecordList records={records} buys={buys} reasons={reasons} />
      {manage}
      <p className="sub an-tail">기록에서 계산한 사실만 보여 주고 매매 의견은 드리지 않아요. 조회, 본 화면, 살 때 등락률은 지어낸 예시예요.</p>
    </>
  )
}
