// 차트 칸은 넘치는 것을 잘라서, 펼친 목록이 그 칸 안에 들어오게 자리와 크기를 맞춘다

type Box = { left: number; right: number; top: number; bottom: number }

/** 옆으로 옮길 거리와 가장 큰 높이. 둘레에 8px을 남긴다 */
export function placeMenu(menu: Box, area: Box, viewportHeight: number) {
  const shift = menu.left < area.left + 8 ? area.left + 8 - menu.left : menu.right > area.right - 8 ? area.right - 8 - menu.right : 0
  return { shift, maxHeight: Math.max(160, Math.min(area.bottom, viewportHeight) - menu.top - 8) }
}

export function fitMenu(menu: HTMLElement) {
  const area = (menu.parentElement?.closest('section') ?? document.body).getBoundingClientRect()
  menu.style.translate = ''
  menu.style.maxWidth = `${area.width - 16}px`
  const { shift, maxHeight } = placeMenu(menu.getBoundingClientRect(), area, innerHeight)
  menu.style.translate = shift ? `${shift}px 0` : ''
  menu.style.maxHeight = `${maxHeight}px`
}
