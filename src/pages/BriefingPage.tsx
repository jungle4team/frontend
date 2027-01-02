import { Documents } from '../features/briefing/DocumentFeed'
import { goPage } from './routes'
import { rememberStockView } from './stockView'
import './BriefingPage.css'

export function BriefingPage() {
  return (
    <div className="br-page">
      <h1 className="sr-only">브리핑</h1>
      <Documents openStock={symbol => {
        rememberStockView({ symbol })
        goPage('stock')
      }} />
    </div>
  )
}
