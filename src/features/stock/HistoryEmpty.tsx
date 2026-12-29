import type { History } from './history'

/** 일·주·월봉을 그릴 수 없을 때 차트 자리에 두는 말 */
export function HistoryEmpty({ history, label, onRetry }: { history: History; label: string; onRetry: () => void }) {
  return (
    <div className="live-empty sub" role="status">
      {history.kind === 'loading' ? `${label}봉을 불러오는 중이에요` : history.kind === 'failed' ? `${label}봉을 불러오지 못했어요` : `${label}봉이 없어요`}
      {history.kind === 'failed' && (
        <button type="button" onClick={onRetry}>
          다시
        </button>
      )}
    </div>
  )
}
