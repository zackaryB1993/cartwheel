import { useEffect, useMemo, useState } from 'react'
import type { EdgeStyle } from '../api/client'
import { useDetection } from '../hooks/useDetection'
import { makeCutouts, releaseCutouts, type Cutout } from '../lib/cutouts'
import { formatTimestamp } from '../lib/format'
import { splitBySize } from '../lib/segmentation/people'
import type { SourceImage } from '../lib/source'
import { CutoutControls } from './CutoutControls'
import { PeopleCanvas } from './PeopleCanvas'
import { PeoplePanel } from './PeoplePanel'
import { ResultStage } from './ResultStage'
import type { Step } from './Stepper'

type Props = {
  source: SourceImage
  /** Present when the picture is a frame from a video. */
  onPickDifferentFrame?: () => void
  /** Tells the page header which step is showing. */
  onStep: (step: Step) => void
}

const NOBODY: never[] = []

/**
 * The second step: find the people in the picture and let the user choose.
 * It also shows the third step, the result, so the selection is still here
 * when the user comes back from it.
 */
export function SelectStage({ source, onPickDifferentFrame, onStep }: Props) {
  const { detection, retry } = useDetection(source)
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set())
  const [hovered, setHovered] = useState<number | null>(null)
  const [showAll, setShowAll] = useState(false)
  const [edges, setEdges] = useState<EdgeStyle>('soft')
  const [cutting, setCutting] = useState(false)
  const [cutError, setCutError] = useState<string | null>(null)
  const [cutouts, setCutouts] = useState<Cutout[] | null>(null)

  // Free the cutout pictures when they are replaced or the screen closes.
  useEffect(() => {
    if (!cutouts) return
    return () => releaseCutouts(cutouts)
  }, [cutouts])

  const people = detection.status === 'done' ? detection.people : NOBODY
  const { main, background } = useMemo(() => splitBySize(people), [people])
  // Only people in the list are drawn and clickable, so the picture and the
  // list always agree.
  const visible = showAll ? people : main

  /**
   * Shows or hides the smaller people. Hiding them also deselects them, so
   * nobody stays selected while out of sight.
   */
  function showSmallerPeople(show: boolean) {
    setShowAll(show)
    if (show) return
    setSelected((current) => {
      const next = new Set(current)
      for (const person of background) next.delete(person.id)
      return next
    })
  }

  function toggle(id: number) {
    setSelected((current) => {
      const next = new Set(current)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }

  /** Sends the selected people to the backend and shows what comes back. */
  async function cutOut() {
    const chosen = people.filter((person) => selected.has(person.id))
    if (chosen.length === 0) return

    setCutting(true)
    setCutError(null)
    try {
      setCutouts(await makeCutouts(source, chosen, edges))
      onStep('result')
    } catch (error) {
      setCutError(error instanceof Error ? error.message : 'The cutout could not be made.')
    } finally {
      setCutting(false)
    }
  }

  function backToSelection() {
    setCutouts(null)
    onStep('select')
  }

  if (cutouts) {
    return <ResultStage cutouts={cutouts} edges={edges} onBack={backToSelection} />
  }

  return (
    <div className="flex flex-wrap gap-6">
      <section className="flex min-w-0 flex-[999_1_560px] flex-col gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="font-heading text-[22px] text-ink">Who should stay in the picture?</h1>
          <span className="text-muted">{describe(source)}</span>
        </div>
        <PeopleCanvas
          source={source}
          people={visible}
          selected={selected}
          hovered={hovered}
          onToggle={toggle}
          onHover={setHovered}
          label={describe(source)}
        />
        <p className="text-[13px] text-muted">
          {source.width} × {source.height} px
          {detection.status === 'done' && people.length > 0 && (
            <> · Click a person in the picture or in the list to select them.</>
          )}
        </p>
      </section>

      <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-5 self-start rounded-2xl border border-line bg-surface p-5">
        {(detection.status === 'loading-model' || detection.status === 'detecting') && (
          <div role="status" className="flex items-center gap-3 py-2">
            <Spinner />
            <div>
              <p className="font-medium text-ink">
                {detection.status === 'loading-model' ? 'Loading the model…' : 'Finding people…'}
              </p>
              {detection.status === 'loading-model' && (
                <p className="text-[13px] text-muted">
                  The first time takes a few seconds. After that it is quick.
                </p>
              )}
            </div>
          </div>
        )}

        {detection.status === 'error' && (
          <div role="alert" className="flex flex-col items-start gap-3">
            <p className="font-medium text-danger">{detection.message}</p>
            <button
              type="button"
              onClick={retry}
              className="min-h-11 cursor-pointer rounded-full bg-brand px-5 font-semibold text-white hover:bg-ink"
            >
              Try again
            </button>
          </div>
        )}

        {detection.status === 'done' && people.length === 0 && (
          <div className="flex flex-col gap-1">
            <p className="font-medium text-ink">No people found</p>
            <p className="text-muted">
              The model did not find anyone in this picture.
              {onPickDifferentFrame ? ' Try a different frame.' : ' Try a different picture.'}
            </p>
          </div>
        )}

        {detection.status === 'done' && people.length > 0 && (
          <PeoplePanel
            people={visible}
            total={people.length}
            backgroundCount={background.length}
            showAll={showAll}
            onShowAll={showSmallerPeople}
            selected={selected}
            hovered={hovered}
            onToggle={toggle}
            onHover={setHovered}
            onClear={() => setSelected(new Set())}
          />
        )}

        {detection.status === 'done' && people.length > 0 && (
          <CutoutControls
            edges={edges}
            onEdges={setEdges}
            count={selected.size}
            busy={cutting}
            error={cutError}
            onCut={cutOut}
          />
        )}

        {onPickDifferentFrame && (
          <button
            type="button"
            onClick={onPickDifferentFrame}
            className="min-h-11 cursor-pointer rounded-full border border-line-strong bg-surface px-4 font-medium text-body hover:border-ink"
          >
            Pick a different frame
          </button>
        )}
      </aside>
    </div>
  )
}

/** A short description of the picture, shown next to the heading. */
function describe(source: SourceImage): string {
  if (source.frameTime === undefined) return source.file.name
  return `${source.file.name}, frame at ${formatTimestamp(source.frameTime)}`
}

function Spinner() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6 shrink-0 animate-spin text-brand" fill="none">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity="0.2" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}
