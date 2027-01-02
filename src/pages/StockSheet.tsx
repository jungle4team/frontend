import { useEffect, useRef, type ReactNode } from 'react'
import './StockSheet.css'

/** 보던 화면 위에 뜨는 종목 상세 창. 닫기 단추, Esc, 바깥 누르기로 닫는다 */
export function StockSheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const sheet = useRef<HTMLDivElement>(null)

  // 열면 창으로 초점을 옮기고, 닫으면 열기 전에 있던 곳으로 돌려준다
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    sheet.current!.focus()
    return () => before?.focus()
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // 차트 도구나 지표 목록이 먼저 썼으면 그대로 둔다
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return
      // 주문 확인 창이 떠 있으면 그것부터 닫힌다
      if (sheet.current!.querySelector('dialog[open]')) return
      const target = event.target as HTMLElement
      // 펼친 고르는 상자에서는 초점이 항목에 있다. Esc는 그 목록만 닫는다
      if (target.matches('option')) return
      if (target.matches('input, textarea, select')) target.blur()
      else onClose()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="sheet-layer">
      <div className="sheet-scrim" onClick={onClose} />
      <div ref={sheet} className="sheet" role="dialog" aria-label="종목 상세" tabIndex={-1}>
        {children}
      </div>
      <button type="button" className="sheet-close" aria-label="닫기" onClick={onClose}>
        ×
      </button>
    </div>
  )
}
