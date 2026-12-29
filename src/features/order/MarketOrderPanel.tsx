// 시세에 맞춘 주문 칸. 어떤 값을 참고가로 채워도 되는지는 상세 창과 내 탭이 여기에서 똑같이 정한다
import { useMemo } from 'react'
import { referencePrice, visibleBook } from '../market/state'
import type { Market } from '../market/useMarket'
import { orderBook, quote } from '../stock/mock'
import { OrderPanel } from './OrderPanel'

type Props = Pick<Parameters<typeof OrderPanel>[0], 'initial' | 'showName'> & {
  market: Market
  symbol: string
}

export function MarketOrderPanel({ market, symbol, ...rest }: Props) {
  const { state, live } = market
  const stock = useMemo(() => quote(symbol), [symbol])
  const sample = useMemo(() => orderBook(symbol), [symbol])
  // 시세 서버에 붙었으면 호가와 참고가는 서버 값만 쓴다
  const book = live ? visibleBook(state) : sample
  const price = live ? referencePrice(state) : stock.price
  return (
    <OrderPanel
      // 종목이 바뀌거나 예시에서 실시간으로 바뀌면 새로 만들어, 앞의 값이 주문 칸에 남지 않게 한다
      key={`${symbol}:${live ? 'live' : 'sample'}`}
      symbol={symbol}
      name={stock.name}
      price={price}
      bestAsk={book?.asks[0].price || null}
      bestBid={book?.bids[0].price || null}
      stale={live && price === null}
      sample={!live}
      {...rest}
    />
  )
}
