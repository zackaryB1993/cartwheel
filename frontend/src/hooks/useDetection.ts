import { useEffect, useState } from 'react'
import { detectPeople, loadModel } from '../lib/segmentation/detector'
import type { Person } from '../lib/segmentation/types'
import type { SourceImage } from '../lib/source'

export type Detection =
  | { status: 'loading-model' }
  | { status: 'detecting' }
  | { status: 'done'; people: Person[] }
  | { status: 'error'; message: string }

/**
 * Runs detection whenever the picture changes and reports progress.
 * `retry` runs it again after a failure.
 */
export function useDetection(source: SourceImage): { detection: Detection; retry: () => void } {
  const [detection, setDetection] = useState<Detection>({ status: 'loading-model' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    // If the picture changes while this run is still going, its result is
    // out of date and must not overwrite the newer one.
    let cancelled = false
    const update = (next: Detection) => {
      if (!cancelled) setDetection(next)
    }

    async function run() {
      update({ status: 'loading-model' })
      try {
        await loadModel()
      } catch {
        update({
          status: 'error',
          message: 'The model could not be loaded. Check your connection and try again.',
        })
        return
      }

      update({ status: 'detecting' })
      // Let the browser paint the "finding people" message before the model
      // takes over the main thread.
      await new Promise((resolve) => setTimeout(resolve, 30))
      try {
        update({ status: 'done', people: await detectPeople(source) })
      } catch {
        update({ status: 'error', message: 'Something went wrong while looking for people.' })
      }
    }

    run()
    return () => {
      cancelled = true
    }
  }, [source, attempt])

  return { detection, retry: () => setAttempt((count) => count + 1) }
}
