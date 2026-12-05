import { useState } from 'react'
import type { EdgeStyle } from '../api/client'
import type { Cutout } from '../lib/cutouts'
import { formatBytes } from '../lib/format'

type Props = {
  cutouts: Cutout[]
  edges: EdgeStyle
  onBack: () => void
}

/**
 * The third step: shows the cutouts the backend made. The checkered
 * background marks the parts that are now see-through.
 */
export function ResultStage({ cutouts, edges, onBack }: Props) {
  const [shownIndex, setShownIndex] = useState(0)
  const shown = cutouts[shownIndex] ?? cutouts[0]
  if (!shown) return null

  return (
    <div className="flex flex-wrap gap-6">
      <section className="flex min-w-0 flex-[999_1_560px] flex-col gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="font-heading text-[22px] text-ink">Your cutout</h1>
          <span className="text-muted">{shown.label}</span>
        </div>
        <div className="bg-checker overflow-hidden rounded-2xl border border-line">
          <img
            src={shown.url}
            alt={`Cutout: ${shown.label}`}
            className="mx-auto block max-h-[70vh] max-w-full"
          />
        </div>
        <p className="text-[13px] text-muted">
          PNG with a transparent background · {edges === 'soft' ? 'Soft' : 'Hard'} edges ·{' '}
          {formatBytes(shown.blob.size)}
        </p>
      </section>

      <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-5 self-start rounded-2xl border border-line bg-surface p-5">
        {cutouts.length > 1 && (
          <section className="flex flex-col gap-2.5">
            <h2 className="text-[15px] font-semibold text-ink">Cutouts</h2>
            <ul className="flex flex-col gap-2.5">
              {cutouts.map((cutout, index) => (
                <li key={cutout.filename}>
                  <button
                    type="button"
                    aria-pressed={index === shownIndex}
                    onClick={() => setShownIndex(index)}
                    className={`flex w-full cursor-pointer items-center gap-3 rounded-[10px] border-[1.5px] p-2 text-left ${
                      index === shownIndex
                        ? 'border-brand bg-brand-tint'
                        : 'border-line bg-surface hover:border-line-strong'
                    }`}
                  >
                    <span className="bg-checker flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border border-line">
                      <img src={cutout.url} alt="" className="max-h-full max-w-full" />
                    </span>
                    <span className="flex-1 font-medium">{cutout.label}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="flex flex-col gap-2.5">
          <a
            href={shown.url}
            download={shown.filename}
            className="flex min-h-11 items-center justify-center rounded-full bg-brand px-5 font-semibold text-white hover:bg-ink"
          >
            Download {cutouts.length > 1 ? shown.label.toLowerCase() : 'PNG'}
          </a>
          <button
            type="button"
            onClick={onBack}
            className="min-h-11 cursor-pointer rounded-full border border-line-strong bg-surface px-4 font-medium text-body hover:border-ink"
          >
            Back to selection
          </button>
        </div>
      </aside>
    </div>
  )
}
