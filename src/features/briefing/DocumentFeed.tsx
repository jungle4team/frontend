import { useEffect, useRef } from 'react'
import { readApiResponse } from '../../shared/api/response'
import { canShowStock } from '../../pages/stockView'
import { goPage } from '../../pages/routes'
import { useSession } from '../auth/session'
import { message } from './documents'
import { mountDocuments } from './mountDocuments'
import './Documents.css'

async function read(path: string, signal: AbortSignal) {
  const response = await fetch(path, {
    credentials: 'same-origin', signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
  }).catch(() => { throw Error(message(0)) })
  const result = await readApiResponse<unknown>(response).catch(() => { throw Error(message(0)) })
  if (!result.ok) throw Error(message(result.error.status, path))
  return result.data
}

export function Documents({ openStock, compact = false }: { openStock: (symbol: string) => void; compact?: boolean }) {
  const root = useRef<HTMLElement>(null)
  const session = useSession()
  const owner = session.status === 'member' ? session.me.userId : undefined
  const open = useRef(openStock)
  useEffect(() => { open.current = openStock }, [openStock])
  useEffect(() => {
    if (owner === undefined) return
    return mountDocuments(root.current!, {
      read, canOpen: canShowStock, openStock: code => open.current(code),
      onRead: item => {
        const symbols = [...new Set(item.symbols)]
        if (symbols.length !== 1) return
        root.current?.dispatchEvent(new CustomEvent('jay:document-read', {
          bubbles: true,
          detail: { symbol: symbols[0], screen: item.kind === '공시' ? 'file' : 'news', contentId: item.id },
        }))
      },
      onAll: compact ? () => goPage('briefing') : undefined,
    })
  }, [owner, compact])
  return owner === undefined
    ? <section className="jay-documents" key="guest"><p role="status">{session.status === 'checking' ? '로그인을 확인하고 있어요.' : message(401)}</p></section>
    : <section key={owner} ref={root} className="jay-documents" aria-label="뉴스와 공시" data-block="brNews" />
}
