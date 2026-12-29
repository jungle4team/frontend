import { useEffect, useRef, useState, type ReactNode } from 'react'
import './SureButton.css'

type Props = {
  /** 무엇을 지우는지. 화면 읽기 도구와 툴팁이 쓴다 */
  label: string
  onSure: () => void
  children: ReactNode
}

/** 지우는 단추. 한 번 누르면 그 자리에서 되묻고, 한 번 더 누르면 지운다. 4초가 지나거나 다른 곳을 누르면 그만둔다 */
export function SureButton({ label, onSure, children }: Props) {
  const [asking, setAsking] = useState(false)
  const askedAt = useRef(0)
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!asking) return
    const stop = () => setAsking(false)
    const timer = setTimeout(stop, 4000)
    const outside = (event: Event) => {
      if (!button.current!.contains(event.target as Node)) stop()
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      stop()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [asking])

  const press = () => {
    if (!asking) {
      askedAt.current = performance.now()
      return setAsking(true)
    }
    // 두 번 빨리 눌러 바로 지워지지 않게
    if (performance.now() - askedAt.current < 350) return
    setAsking(false)
    onSure()
  }

  return (
    <button ref={button} type="button" className="sure" data-asking={asking || undefined} aria-label={asking ? undefined : label} onClick={press}>
      {asking ? <span role="status">정말 삭제할까요?</span> : children}
    </button>
  )
}
