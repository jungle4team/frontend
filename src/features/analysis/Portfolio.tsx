// 포트폴리오 점검: 지금 계좌의 구성과 위험, 산 이유가 아직 맞는지
import { useMemo } from 'react'
import { balance } from '../account/mock'
import './Portfolio.css'
import { Rebalance, RuleCheck } from './Adjust'
import { Diagnosis, First } from './Diagnosis'
import { Correlation, Indicators, Kospi, Mix, RiskShare, SectorTable } from './Exposure'
import { Panel } from './Panel'
import { useLimits } from './prefs'
import { ReasonCheck } from './ReasonCheck'
import { checkOf, useReasons } from './reasons'
import { basisOf } from './risk'

export function Portfolio({ onOpenStock }: { onOpenStock: (symbol: string) => void }) {
  const account = useMemo(() => balance(), [])
  const limits = useLimits()
  const { list } = useReasons()
  const basis = useMemo(() => basisOf(account, limits), [account, limits])

  if (!basis)
    return (
      <Panel title="포트폴리오 점검">
        <p className="an-void sub">가진 종목이 없어요. 종목을 사면 여기에서 점검해 드려요.</p>
      </Panel>
    )

  const { rows, risk, rules, topRisk } = basis
  const broken = rules.filter((rule) => !rule.ok)
  const first: [string, string][] = [
    ...rows.filter((row) => list[row.symbol] && checkOf(row.symbol).verdict === '사라짐').map((row): [string, string] => ['why', `${row.name}: 적어 둔 구매 이유가 사라졌어요.`]),
    ...(topRisk.contribution > topRisk.weight * 1.3
      ? [['sector', `${topRisk.name}는 총자산의 ${topRisk.weight.toFixed(0)}%인데 위험의 ${topRisk.contribution.toFixed(0)}%를 차지해요.`] as [string, string]]
      : []),
    ['corr', `비중만 보면 ${risk.byWeight.toFixed(1)}종목인데, 같이 움직이는 정도까지 보면 ${risk.byMovement.toFixed(1)}종목이에요.`],
    ...(broken.length ? [['rule', `내 기준을 벗어난 항목이 ${broken.length}개 있어요.`] as [string, string]] : []),
  ]
  const day = account.fetchedAt.slice(5, 10).replace('-', '.')

  return (
    <>
      <First items={first} />
      <Diagnosis basis={basis} cashLimit={limits.cash} onOpenStock={onOpenStock} />
      <ReasonCheck rows={rows} today={day} onOpenStock={onOpenStock} />
      <SectorTable basis={basis} />
      <div className="an-two">
        <Mix basis={basis} />
        <Kospi basis={basis} />
      </div>
      <div className="an-two">
        <Correlation basis={basis} />
        <RiskShare basis={basis} />
      </div>
      <Indicators basis={basis} onOpenStock={onOpenStock} />
      <RuleCheck basis={basis} />
      <Rebalance basis={basis} limits={limits} />
    </>
  )
}
