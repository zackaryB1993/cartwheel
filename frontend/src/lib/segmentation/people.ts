import { MASK_THRESHOLD, type Person } from './types'

/**
 * A person covering less than this fraction of the largest person's area is
 * treated as a background figure and tucked behind "show all".
 *
 * Size is used and confidence is not, because confidence turned out to be a
 * poor guide: in the sample boxing frame the referee scores 0.31, lower than
 * some spectators, and is clearly someone the user may want.
 */
export const BACKGROUND_FRACTION = 0.2

/** Splits people into the ones shown by default and the ones tucked away. */
export function splitBySize(people: Person[]): { main: Person[]; background: Person[] } {
  const largest = Math.max(0, ...people.map((person) => person.area))
  const main: Person[] = []
  const background: Person[] = []
  for (const person of people) {
    if (person.area >= largest * BACKGROUND_FRACTION) main.push(person)
    else background.push(person)
  }
  return { main, background }
}

/**
 * The person at a point in the picture, or null if there is nobody there.
 * Where masks overlap, the smaller person wins, since they are the harder
 * one to click.
 */
export function personAt(people: Person[], x: number, y: number): Person | null {
  let found: Person | null = null
  for (const person of people) {
    const { mask } = person
    const column = Math.floor(x) - mask.x
    const row = Math.floor(y) - mask.y
    if (column < 0 || row < 0 || column >= mask.width || row >= mask.height) continue
    if (mask.data[row * mask.width + column]! < MASK_THRESHOLD) continue
    if (!found || person.area < found.area) found = person
  }
  return found
}

/**
 * Overlay colours, cycled through as more people are found. They come from
 * the Cartwheel palette, with orange and teal added so six people can be told
 * apart before any colour repeats.
 */
export const PERSON_COLOURS: readonly (readonly [number, number, number])[] = [
  [20, 120, 255], // blue
  [15, 210, 58], // green
  [89, 0, 245], // violet
  [255, 63, 86], // red
  [255, 138, 0], // orange
  [0, 184, 196], // teal
]

export function colourFor(person: Person): readonly [number, number, number] {
  return PERSON_COLOURS[(person.id - 1) % PERSON_COLOURS.length]!
}
