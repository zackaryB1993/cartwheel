/**
 * The only module that talks to the backend. Components call these functions
 * and never use fetch directly, so the request format lives in one place.
 */

/** True when the backend answers its health check. */
export async function checkBackend(): Promise<boolean> {
  try {
    const response = await fetch('/api/health')
    if (!response.ok) return false
    const body: unknown = await response.json()
    return (body as { status?: unknown }).status === 'ok'
  } catch {
    // A network error means the backend is not running or not reachable.
    return false
  }
}
