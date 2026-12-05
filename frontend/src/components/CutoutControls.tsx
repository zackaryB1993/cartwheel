import type { EdgeStyle } from '../api/client'

type Props = {
  edges: EdgeStyle
  onEdges: (edges: EdgeStyle) => void
  /** How many people are selected. */
  count: number
  busy: boolean
  error: string | null
  onCut: () => void
}

const EDGE_OPTIONS: { value: EdgeStyle; label: string; hint: string }[] = [
  { value: 'soft', label: 'Soft', hint: 'Fades at the outline. Smoother, may show a faint halo.' },
  { value: 'hard', label: 'Hard', hint: 'A clean cut. Crisper, may look slightly jagged.' },
]

/** The edge choice and the button that sends the selection to the backend. */
export function CutoutControls({ edges, onEdges, count, busy, error, onCut }: Props) {
  const hint = EDGE_OPTIONS.find((option) => option.value === edges)?.hint

  return (
    <section className="flex flex-col gap-4 border-t border-line pt-5">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[15px] font-semibold text-ink">Edges</legend>
        <div className="grid grid-cols-2 gap-1 rounded-full bg-canvas p-1">
          {EDGE_OPTIONS.map((option) => (
            <label
              key={option.value}
              className="flex min-h-9 cursor-pointer items-center justify-center rounded-full font-medium text-muted has-checked:bg-surface has-checked:text-ink has-checked:shadow-sm has-focus-visible:outline-2 has-focus-visible:outline-brand"
            >
              <input
                type="radio"
                name="edges"
                value={option.value}
                checked={edges === option.value}
                onChange={() => onEdges(option.value)}
                disabled={busy}
                className="sr-only"
              />
              {option.label}
            </label>
          ))}
        </div>
        <p className="text-[13px] text-muted">{hint}</p>
      </fieldset>

      {error && (
        <p role="alert" className="font-medium text-danger">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={onCut}
        disabled={count === 0 || busy}
        className="min-h-11 cursor-pointer rounded-full bg-brand px-5 font-semibold text-white hover:bg-ink disabled:cursor-not-allowed disabled:bg-line disabled:text-subtle"
      >
        {busy
          ? 'Cutting out…'
          : count === 0
            ? 'Select someone to cut out'
            : `Cut out ${count} ${count === 1 ? 'person' : 'people'}`}
      </button>
    </section>
  )
}
