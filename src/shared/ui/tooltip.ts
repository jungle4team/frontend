// 모든 단추·탭·아이콘이 같은 툴팁을 쓴다. title이 있으면 그 글, 글자가 없는 단추는 aria-label.
// 마우스가 올라가 있는 동안에만 title을 빼 두어 브라우저 말풍선이 겹치지 않게 하고, 벗어나면 되돌린다
import './tooltip.css'

const TARGET = '[title],button,summary,[role=button],[role=tab]'
const WAIT = 350
const WARM = 400

type Box = { left: number; top: number; bottom: number; width: number }
type Size = { width: number; height: number }

/** "되돌리기 (Ctrl+Z)"의 글쇠 이름은 따로 흐리게 보여 준다 */
export function splitKey(text: string): { text: string; key?: string } {
  const found = text.match(/^(.*?)\s*\(((?:Ctrl|Shift|Alt|Esc|Delete)[^)]*)\)(.*)$/s)
  return found ? { text: found[1] + found[3], key: found[2] } : { text }
}

/** 대상 아래 가운데. 아래에 자리가 없으면 위로, 좌우는 화면 안으로 */
export function placeTip(target: Box, tip: Size, screen: Size) {
  const above = target.bottom + 8 + tip.height > screen.height
  const middle = target.left + target.width / 2
  const x = Math.max(8, Math.min(screen.width - tip.width - 8, middle - tip.width / 2))
  return { x, y: above ? target.top - 8 - tip.height : target.bottom + 8, above, originX: middle - x }
}

const wordless = (el: Element) => !/[\p{L}\p{N}]/u.test(el.textContent ?? '')

/** 문서에 한 번만 붙인다. 돌려주는 함수로 뗀다 */
export function installTooltip() {
  const tip = document.createElement('div')
  tip.className = 'tt'
  tip.popover = 'manual'
  tip.setAttribute('role', 'tooltip')
  document.body.append(tip)

  let current: HTMLElement | null = null
  let held: { title: string; named: boolean } | null = null
  let timer = 0
  let warm = -Infinity

  // 화면이 다시 그려지며 title을 새로 넣으면 다시 가져온다
  const take = (el: HTMLElement) => {
    const title = el.getAttribute('title')
    if (title === null) return
    const named = !el.hasAttribute('aria-label') && !el.hasAttribute('aria-labelledby') && wordless(el) && title !== ''
    if (named) el.setAttribute('aria-label', title)
    held = { title, named: named || held?.named === true }
    el.removeAttribute('title')
  }
  const giveBack = () => {
    if (!current || !held) return
    if (!current.hasAttribute('title')) current.setAttribute('title', held.title)
    if (held.named) current.removeAttribute('aria-label')
    held = null
  }
  const textOf = (el: HTMLElement) => held?.title || (wordless(el) && el.getAttribute('aria-label')) || ''

  const hide = () => {
    clearTimeout(timer)
    if (tip.classList.contains('on')) warm = performance.now()
    tip.classList.remove('on')
    if (tip.matches(':popover-open')) tip.hidePopover()
  }
  const show = (el: HTMLElement) => {
    const raw = textOf(el)
    if (!raw || !el.isConnected) return hide()
    const { text, key } = splitKey(raw)
    tip.textContent = text
    if (key) {
      const mark = document.createElement('kbd')
      mark.textContent = key
      tip.append(mark)
    }
    if (!tip.matches(':popover-open')) tip.showPopover()
    tip.style.left = tip.style.top = '0px'
    const at = placeTip(el.getBoundingClientRect(), { width: tip.offsetWidth, height: tip.offsetHeight }, { width: innerWidth, height: innerHeight })
    tip.style.left = `${at.x}px`
    tip.style.top = `${at.y}px`
    tip.style.transformOrigin = `${at.originX}px ${at.above ? '100%' : '0'}`
    // 하나를 보고 옆 단추로 옮겨 갈 때는 기다리지도 움직이지도 않는다
    tip.classList.toggle('now', performance.now() - warm < WARM)
    void tip.offsetWidth
    tip.classList.add('on')
  }

  const changed = new MutationObserver(() => {
    if (!current?.hasAttribute('title')) return
    take(current)
    if (tip.classList.contains('on')) show(current)
  })
  const leave = () => {
    hide()
    changed.disconnect()
    giveBack()
    current = null
  }
  const enter = (el: HTMLElement | null) => {
    if (el === current) return
    leave()
    if (!el) return
    current = el
    take(el)
    changed.observe(el, { attributes: true, attributeFilter: ['title'] })
    if (performance.now() - warm < WARM) show(el)
    else timer = window.setTimeout(() => show(el), WAIT)
  }

  const target = (node: EventTarget | null) => (node instanceof Element ? node.closest<HTMLElement>(TARGET) : null)
  const stop = new AbortController()
  const on = <K extends keyof DocumentEventMap>(type: K, listener: (event: DocumentEventMap[K]) => void) =>
    document.addEventListener(type, listener, { capture: true, passive: true, signal: stop.signal })

  on('pointerover', (event) => {
    if (event.pointerType !== 'touch') enter(target(event.target))
  })
  on('pointerout', (event) => {
    if (current && !current.contains(event.relatedTarget as Node | null)) leave()
  })
  on('focusin', (event) => {
    if (event.target instanceof Element && event.target.matches(':focus-visible')) enter(target(event.target))
  })
  on('focusout', leave)
  // 누르거나 글쇠를 치거나 화면이 넘어가면 접는다
  on('pointerdown', hide)
  on('keydown', hide)
  on('wheel', hide)
  addEventListener('blur', leave, { signal: stop.signal })

  return () => {
    leave()
    stop.abort()
    tip.remove()
  }
}
