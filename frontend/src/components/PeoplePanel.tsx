import { colourFor } from '../lib/segmentation/people'
import type { Person } from '../lib/segmentation/types'

type Props = {
  /** The people listed right now, largest first. */
  people: Person[]
  /** How many people were found in total, listed or not. */
  total: number
  /** How many small background figures there are to show or hide. */
  backgroundCount: number
  showAll: boolean
  onShowAll: (show: boolean) => void
  selected: ReadonlySet<number>
  hovered: number | null
  onToggle: (id: number) => void
  onHover: (id: number | null) => void
  onClear: () => void
}

/** The list of people found, where each row selects or deselects a person. */
export function PeoplePanel({
  people,
  total,
  backgroundCount,
  showAll,
  onShowAll,
  selected,
  hovered,
  onToggle,
  onHover,
  onClear,
}: Props) {
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-baseline gap-2">
        <h2 className="flex-1 text-[15px] font-semibold text-ink">People</h2>
        <span className="text-[13px] text-muted">
          {selected.size} of {total} selected
        </span>
      </div>

      <ul className="flex flex-col gap-2.5">
        {people.map((person) => (
          <li key={person.id}>
            <PersonRow
              person={person}
              isSelected={selected.has(person.id)}
              isHovered={hovered === person.id}
              onToggle={() => onToggle(person.id)}
              onHover={onHover}
            />
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center gap-x-4">
        {backgroundCount > 0 && (
          <button
            type="button"
            aria-expanded={showAll}
            onClick={() => onShowAll(!showAll)}
            className="min-h-11 cursor-pointer font-medium text-brand hover:text-ink"
          >
            {showAll
              ? 'Hide smaller people'
              : `Show ${backgroundCount} smaller ${backgroundCount === 1 ? 'person' : 'people'}`}
          </button>
        )}
        <span className="flex-1" />
        {selected.size > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="min-h-11 cursor-pointer font-medium text-muted hover:text-ink"
          >
            Clear selection
          </button>
        )}
      </div>
    </section>
  )
}

function PersonRow({
  person,
  isSelected,
  isHovered,
  onToggle,
  onHover,
}: {
  person: Person
  isSelected: boolean
  isHovered: boolean
  onToggle: () => void
  onHover: (id: number | null) => void
}) {
  const [red, green, blue] = colourFor(person)
  const colour = `rgb(${red}, ${green}, ${blue})`

  return (
    <button
      type="button"
      aria-pressed={isSelected}
      onClick={onToggle}
      onMouseEnter={() => onHover(person.id)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(person.id)}
      onBlur={() => onHover(null)}
      // The border and tint use the person's own colour, which Tailwind
      // cannot know ahead of time, so they are set as inline styles.
      style={
        isSelected
          ? { borderColor: colour, backgroundColor: `rgba(${red}, ${green}, ${blue}, 0.08)` }
          : undefined
      }
      className={`flex min-h-13 w-full cursor-pointer items-center gap-3 rounded-[10px] border-[1.5px] px-3 text-left ${
        isSelected ? '' : isHovered ? 'border-line-strong bg-canvas' : 'border-line bg-surface'
      }`}
    >
      <span
        aria-hidden="true"
        className="size-3.5 rounded"
        style={
          isSelected
            ? { backgroundColor: colour }
            : { border: `1.5px dashed ${colour}`, boxSizing: 'border-box' }
        }
      />
      <span className="flex-1 font-medium">Person {person.id}</span>
      <span className="text-[13px] text-muted" title="How confident the model is that this is a person">
        {Math.round(person.score * 100)}%
      </span>
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className={`size-4.5 ${isSelected ? '' : 'invisible'}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M5 12l5 5 9-10" />
      </svg>
    </button>
  )
}
