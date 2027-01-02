import { useEffect, useState } from 'react'
import { readApiResponse } from './response'

/** 백엔드가 답하는지 본다. 닿지 않거나, 5초 넘게 걸리거나, 약속한 모양이 아니면 false */
export async function isServerUp(): Promise<boolean> {
  try {
    const result = await readApiResponse<{ status: string }>(
      await fetch('/api/health', { signal: AbortSignal.timeout(5000) }),
    )
    return result.ok && result.data?.status === 'ok'
  } catch {
    return false
  }
}

/** 30초마다 확인해 서버에 닿지 않으면 true. 첫 확인이 끝나기 전에는 false라 화면이 깜빡이지 않는다 */
export function useServerDown() {
  const [down, setDown] = useState(false)

  useEffect(() => {
    let alive = true
    const check = async () => {
      const up = await isServerUp()
      if (alive) setDown(!up)
    }
    void check()
    const timer = window.setInterval(check, 30_000)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [])

  return down
}
