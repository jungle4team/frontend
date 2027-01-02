import { useEffect } from 'react'
import { ConfirmOrderDialog } from './ConfirmOrderDialog'
import { useSendBlock } from './quote'
import { cancelReview, confirmReview, resetReview, useReview } from './review'

/** 주문 확인 창은 화면에 하나만 둔다. 주문 칸에서 열든 AI가 열든 여기에 뜬다 */
export function OrderReview() {
  const { review, busy } = useReview()
  const block = useSendBlock(review?.draft)
  useEffect(() => resetReview, [])
  if (!review) return null
  return (
    <ConfirmOrderDialog
      key={review.draft.id}
      name={review.name}
      draft={review.draft}
      said={review.said}
      busy={busy === 'send'}
      block={block}
      onCancel={cancelReview}
      onEdit={() => {
        // AI가 말한 조건은 주문 칸에도 담겨 있다. 창이 닫힌 뒤에 가격 칸으로 간다
        cancelReview()
        setTimeout(() => document.getElementById('order-price')?.focus())
      }}
      onConfirm={() => void confirmReview()}
    />
  )
}
