import { useLayoutEffect } from 'react'
import { isCurrentMember } from '../auth/session'
import { observeBlocks } from './observe'
import type { ActivityPort } from './collector'

export function useActivity(owner?: number, backend?: ActivityPort) {
  useLayoutEffect(() => {
    if (owner === undefined) return
    return observeBlocks(() => isCurrentMember(owner), target => {
      if (target.closest('[inert],[data-example]')) return
      const root = target.closest<HTMLElement>('.my-block[data-block]') ?? target.closest<HTMLElement>('[data-block]')
      if (!root?.dataset.block) return
      if (root.dataset.type === 'brNews' && !target.closest('[data-block=brNews]')) return
      return { root, key: root.dataset.block }
    }, backend)
  }, [owner, backend])
}
