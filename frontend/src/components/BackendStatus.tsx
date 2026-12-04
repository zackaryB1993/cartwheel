import { useEffect, useState } from 'react'
import { checkBackend } from '../api/client'

type Status = 'checking' | 'connected' | 'unreachable'

const LABELS: Record<Status, string> = {
  checking: 'Checking backend…',
  connected: 'Backend connected',
  unreachable: 'Backend not reachable. Start it with "npm run dev" in the backend folder.',
}

const DOT_COLOURS: Record<Status, string> = {
  checking: 'bg-line-strong',
  connected: 'bg-ok',
  unreachable: 'bg-danger',
}

/** A small line in the footer that says whether the backend is running. */
export function BackendStatus() {
  const [status, setStatus] = useState<Status>('checking')

  useEffect(() => {
    let cancelled = false
    checkBackend().then((ok) => {
      if (!cancelled) setStatus(ok ? 'connected' : 'unreachable')
    })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <p role="status" className="flex items-center gap-2 text-[13px] text-muted">
      <span aria-hidden="true" className={`size-2 rounded-full ${DOT_COLOURS[status]}`} />
      {LABELS[status]}
    </p>
  )
}
