import { useEffect } from 'react'
import { ConfirmOrderDialog } from './ConfirmOrderDialog'
import { cancelReview, confirmReview, resetReview, useReview } from './review'

/** 주문 확인 창은 화면에 하나만 둔다. 주문 칸에서 열든 AI가 열든 여기에 뜬다 */
export function OrderReview() {
  const { review, busy } = useReview()
  useEffect(() => resetReview, [])
  if (!review) return null
  return (
    <ConfirmOrderDialog
      key={review.draft.id}
      name={review.name}
      draft={review.draft}
      busy={busy === 'send'}
      onCancel={cancelReview}
      onConfirm={() => void confirmReview()}
    />
  )
}
