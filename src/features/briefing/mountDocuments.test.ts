// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { canShowStock } from '../../pages/stockView'
import { mountDocuments } from './mountDocuments'

it('서버가 연결한 010140은 차트로 열리고 연결하지 못한 코드는 텍스트로 유지한다', async () => {
  const root = document.createElement('section')
  const item = {
    id: 'DART:102', version: 1, kind: '공시', title: '제목', date: '2027-01-02', time: null, source: 'DART',
    symbols: ['010140', '999999'], url: null, originalId: null, access: 'LINK_ONLY', text: null,
  }
  const read = vi.fn().mockResolvedValueOnce({
    items: [item], stocks: [{ symbol: '010140', name: '삼성중공업', sector: null }],
    total: 1, nextCursor: null, sectors: [], warnings: [],
  }).mockResolvedValueOnce({ item })
  const openStock = vi.fn()
  const dispose = mountDocuments(root, { read, openStock, canOpen: canShowStock })
  try {
    await vi.waitFor(() => expect(root.querySelector('.doc-row')).not.toBeNull())
    root.querySelector<HTMLButtonElement>('.doc-row')!.click()
    await vi.waitFor(() => expect(root.querySelector('.doc-detail button')?.textContent).toBe('삼성중공업'))
    expect(root.querySelectorAll('.doc-detail button')).toHaveLength(1)
    expect(root.querySelector('.doc-detail')?.textContent).toContain('999999')
    root.querySelector<HTMLButtonElement>('.doc-detail button')!.click()
    expect(openStock).toHaveBeenCalledExactlyOnceWith('010140', false)
  } finally {
    dispose()
  }
})
