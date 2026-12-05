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

/** Hard edges keep or remove each pixel outright. Soft edges fade at the outline. */
export type EdgeStyle = 'soft' | 'hard'

export type CutoutRequest = {
  /** The picture, as a PNG or JPEG file. */
  image: Blob
  /** One PNG per selected person, the same size as the picture. */
  masks: Blob[]
  edges: EdgeStyle
}

export type Cutouts = {
  width: number
  height: number
  /** Every selected person in one PNG. */
  combined: Blob
  /** One PNG per person, in the order the masks were sent. */
  people: Blob[]
}

/**
 * Asks the backend to cut the selected people out of the picture. Throws an
 * Error with a message that can be shown to the user if it fails.
 */
export async function requestCutouts({ image, masks, edges }: CutoutRequest): Promise<Cutouts> {
  const form = new FormData()
  form.append('image', image, 'image')
  for (const mask of masks) form.append('mask', mask, 'mask.png')
  form.append('edges', edges)

  let response: Response
  try {
    response = await fetch('/api/cutout', { method: 'POST', body: form })
  } catch {
    throw new Error('The backend could not be reached. Check that it is running.')
  }

  const body: unknown = await response.json().catch(() => null)

  if (!response.ok) {
    const message = (body as { error?: unknown } | null)?.error
    throw new Error(typeof message === 'string' ? message : 'The backend could not make the cutout.')
  }

  const { width, height, combined, people } = (body ?? {}) as Record<string, unknown>
  if (
    typeof width !== 'number' ||
    typeof height !== 'number' ||
    typeof combined !== 'string' ||
    !Array.isArray(people) ||
    !people.every((person) => typeof person === 'string')
  ) {
    throw new Error('The backend sent a reply this app does not understand.')
  }

  return { width, height, combined: base64ToPng(combined), people: people.map(base64ToPng) }
}

/** The backend sends each PNG as base64 text inside JSON. This turns it back into a file. */
function base64ToPng(base64: string): Blob {
  const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0))
  return new Blob([bytes], { type: 'image/png' })
}
