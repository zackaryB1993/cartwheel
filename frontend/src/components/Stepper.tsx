export type Step = 'upload' | 'select' | 'result'

const STEPS: { id: Step; label: string }[] = [
  { id: 'upload', label: 'Upload' },
  { id: 'select', label: 'Select people' },
  { id: 'result', label: 'Result' },
]

/** Shows where the user is in the three step flow. */
export function Stepper({ current }: { current: Step }) {
  const currentIndex = STEPS.findIndex((step) => step.id === current)

  return (
    <ol className="flex flex-wrap items-center gap-3">
      {STEPS.map((step, index) => {
        const state = index < currentIndex ? 'done' : index === currentIndex ? 'current' : 'upcoming'
        return (
          <li key={step.id} className="flex items-center gap-3">
            {index > 0 && <span aria-hidden="true" className="h-px w-8 bg-line-strong" />}
            <span
              aria-current={state === 'current' ? 'step' : undefined}
              className={`flex items-center gap-2 ${
                state === 'current' ? 'font-semibold text-ink' : 'text-muted'
              }`}
            >
              <StepBadge state={state} number={index + 1} />
              {step.label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function StepBadge({ state, number }: { state: 'done' | 'current' | 'upcoming'; number: number }) {
  const base = 'flex size-6 items-center justify-center rounded-full text-[13px]'

  if (state === 'done') {
    return (
      <span className={`${base} bg-ok-tint text-body`}>
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="size-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M5 12l5 5 9-10" />
        </svg>
        <span className="sr-only">Done: </span>
      </span>
    )
  }
  if (state === 'current') {
    return <span className={`${base} bg-brand text-white`}>{number}</span>
  }
  return <span className={`${base} border-[1.5px] border-subtle`}>{number}</span>
}
