import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ErrorBoundary } from './ErrorScreen'

describe('ErrorBoundary', () => {
  it('오류가 없으면 안의 화면을 그대로 보인다', () => {
    const html = renderToStaticMarkup(createElement(ErrorBoundary, null, createElement('p', null, '본 화면')))
    expect(html).toBe('<p>본 화면</p>')
  })

  // 서버 렌더는 오류를 잡지 않아, 잡은 뒤의 상태를 넣고 그려 본다
  it('오류를 잡으면 다시 불러오기와 홈으로를 보인다', () => {
    const boundary = new ErrorBoundary({ children: '본 화면' })
    boundary.state = ErrorBoundary.getDerivedStateFromError()
    const html = renderToStaticMarkup(boundary.render())
    expect(html).toContain('role="alert"')
    expect(html).toContain('다시 불러오기')
    expect(html).toContain('홈으로')
    expect(html).not.toContain('본 화면')
  })
})
