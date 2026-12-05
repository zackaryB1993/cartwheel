import { useEffect, useRef, type MouseEvent } from 'react'
import { outlineWidth, paintMask, type OverlayStyle } from '../lib/segmentation/overlay'
import { colourFor, personAt } from '../lib/segmentation/people'
import type { Person } from '../lib/segmentation/types'
import type { SourceImage } from '../lib/source'

type Props = {
  source: SourceImage
  /** The people to draw and make clickable. */
  people: Person[]
  selected: ReadonlySet<number>
  hovered: number | null
  onToggle: (id: number) => void
  onHover: (id: number | null) => void
  label: string
}

/**
 * Draws the picture with each person's mask on top, and lets the user click
 * a person to select them.
 *
 * The canvas keeps the picture's real pixel size and CSS scales it down to
 * fit, so masks are drawn using the picture's own coordinates.
 */
export function PeopleCanvas({ source, people, selected, hovered, onToggle, onHover, label }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  // Painting a mask is the slow part, so each painted version is kept and
  // reused. A WeakMap lets the browser discard them once the people they
  // belong to are no longer in use.
  const layers = useRef(new WeakMap<Person, Partial<Record<OverlayStyle, HTMLCanvasElement>>>())

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return

    canvas.width = source.width
    canvas.height = source.height
    context.drawImage(source.bitmap, 0, 0)

    const outline = outlineWidth(source.width)
    const styleOf = (person: Person): OverlayStyle =>
      selected.has(person.id) ? 'selected' : hovered === person.id ? 'hovered' : 'idle'

    // People are sorted largest first, so smaller ones are drawn on top.
    for (const person of people) {
      const style = styleOf(person)
      const painted = layers.current.get(person) ?? {}
      layers.current.set(person, painted)
      const layer = (painted[style] ??= toCanvas(person, style, outline))
      context.drawImage(layer, person.mask.x, person.mask.y)
    }

    for (const person of people) {
      drawBadge(context, person, selected.has(person.id), source.width)
    }
  }, [source, people, selected, hovered])

  /** Converts a mouse position on screen to a position in the picture. */
  function pointInPicture(event: MouseEvent<HTMLCanvasElement>) {
    const bounds = event.currentTarget.getBoundingClientRect()
    return {
      x: ((event.clientX - bounds.left) / bounds.width) * source.width,
      y: ((event.clientY - bounds.top) / bounds.height) * source.height,
    }
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={label}
        className={`mx-auto block max-h-[70vh] max-w-full ${hovered === null ? '' : 'cursor-pointer'}`}
        onMouseMove={(event) => {
          const { x, y } = pointInPicture(event)
          const id = personAt(people, x, y)?.id ?? null
          if (id !== hovered) onHover(id)
        }}
        onMouseLeave={() => onHover(null)}
        onClick={(event) => {
          const { x, y } = pointInPicture(event)
          const person = personAt(people, x, y)
          if (person) onToggle(person.id)
        }}
      />
    </div>
  )
}

/** Paints one person's mask onto a small canvas the size of their box. */
function toCanvas(person: Person, style: OverlayStyle, outline: number): HTMLCanvasElement {
  const { mask } = person
  const canvas = document.createElement('canvas')
  canvas.width = mask.width
  canvas.height = mask.height
  const pixels = paintMask(mask, colourFor(person), style, outline)
  canvas.getContext('2d')?.putImageData(new ImageData(pixels, mask.width, mask.height), 0, 0)
  return canvas
}

/** Draws the person's number in a pill just above their box. */
function drawBadge(
  context: CanvasRenderingContext2D,
  person: Person,
  isSelected: boolean,
  sourceWidth: number,
) {
  const [red, green, blue] = colourFor(person)
  const fontSize = Math.max(14, Math.round(sourceWidth / 60))
  const height = Math.round(fontSize * 1.6)
  const width = Math.round(fontSize * 2.4)
  const centreX = person.box.x + person.box.width / 2
  const top = Math.max(2, person.box.y - height - fontSize * 0.3)

  context.beginPath()
  context.roundRect(centreX - width / 2, top, width, height, height / 2)
  context.fillStyle = isSelected ? `rgb(${red}, ${green}, ${blue})` : '#ffffff'
  context.fill()
  context.lineWidth = Math.max(1, fontSize / 9)
  context.strokeStyle = isSelected ? '#ffffff' : '#222222'
  context.stroke()

  context.font = `600 ${fontSize}px "Inter Variable", system-ui, sans-serif`
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillStyle = isSelected ? '#ffffff' : '#222222'
  context.fillText(String(person.id), centreX, top + height / 2 + fontSize * 0.05)
}
