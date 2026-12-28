// 스크롤바를 숨긴 가로 줄을 마우스로도 넘긴다. 휠을 굴리거나 잡고 끌면 넘어가고, 더 있는 쪽 끝은 흐리게 보인다.
// 손가락으로 미는 것은 브라우저가 해 준다. ref에 그대로 넘겨 쓴다: <div ref={sideScroll}>
import './sideScroll.css'

export function sideScroll(row: HTMLElement | null) {
  if (!row) return
  const over = () => row.scrollWidth > row.clientWidth + 1
  const mark = () => {
    row.toggleAttribute('data-more-left', row.scrollLeft > 1)
    row.toggleAttribute('data-more-right', row.scrollLeft + row.clientWidth < row.scrollWidth - 1)
  }
  const wheel = (event: WheelEvent) => {
    if (event.ctrlKey || !over()) return
    event.preventDefault()
    row.scrollLeft += Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY
  }
  let release = () => {}
  const down = (event: PointerEvent) => {
    if (event.button !== 0 || event.pointerType !== 'mouse' || !over()) return
    const from = event.clientX
    const left = row.scrollLeft
    let moved = false
    const move = (next: PointerEvent) => {
      const distance = next.clientX - from
      // 누를 때 손이 조금 떨린 것은 누름으로 본다
      if (!moved && Math.abs(distance) < 5) return
      moved = true
      row.toggleAttribute('data-dragging', true)
      row.scrollLeft = left - distance
    }
    const up = () => {
      release()
      if (!moved) return
      // 끌고 나서 따라오는 누름은 없앤다. 끌었을 뿐인데 단추가 눌리면 안 된다
      const stop = (click: Event) => {
        click.stopPropagation()
        click.preventDefault()
      }
      window.addEventListener('click', stop, true)
      setTimeout(() => window.removeEventListener('click', stop, true))
    }
    release = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      row.removeAttribute('data-dragging')
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }
  const keep = (event: Event) => event.preventDefault()
  const sizes = new ResizeObserver(mark)
  // 줄의 항목이 바뀌면 처음부터 보인다
  const items = new MutationObserver(() => {
    row.scrollLeft = 0
    mark()
  })

  row.toggleAttribute('data-side-scroll', true)
  sizes.observe(row)
  items.observe(row, { childList: true })
  row.addEventListener('scroll', mark, { passive: true })
  row.addEventListener('wheel', wheel, { passive: false })
  row.addEventListener('pointerdown', down)
  row.addEventListener('dragstart', keep)
  return () => {
    release()
    sizes.disconnect()
    items.disconnect()
    row.removeEventListener('scroll', mark)
    row.removeEventListener('wheel', wheel)
    row.removeEventListener('pointerdown', down)
    row.removeEventListener('dragstart', keep)
  }
}
