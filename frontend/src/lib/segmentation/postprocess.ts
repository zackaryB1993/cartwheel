import { decodeCandidates } from './decode'
import type { Letterbox } from './letterbox'
import { buildMask, type Prototypes } from './masks'
import { removeDuplicates } from './nms'
import type { Person } from './types'

/** What the model returns, as plain arrays with their shapes. */
export type ModelOutput = {
  /** Candidates: shape [1, 116, 8400]. */
  detections: { data: Float32Array; dims: readonly number[] }
  /** Pattern images: shape [1, 32, 160, 160]. */
  prototypes: { data: Float32Array; dims: readonly number[] }
}

export type DetectionOptions = {
  /** Candidates the model is less sure about than this are ignored. */
  scoreThreshold: number
  /** Boxes overlapping more than this are treated as the same person. */
  overlapThreshold: number
}

/** The values the reference project uses, and the usual defaults for this model. */
export const DEFAULT_OPTIONS: DetectionOptions = {
  scoreThreshold: 0.25,
  overlapThreshold: 0.45,
}

/** The model was trained on the COCO dataset, which has 80 kinds of object. */
const NUM_CLASSES = 80

/**
 * Turns the model's raw output into a list of people, each with their own
 * mask at the size of the original picture. Largest person first.
 *
 * This has no browser or Node specifics in it, so the same code can run in
 * both places.
 */
export function findPeople(
  output: ModelOutput,
  letterbox: Letterbox,
  sourceWidth: number,
  sourceHeight: number,
  options: DetectionOptions = DEFAULT_OPTIONS,
): Person[] {
  const candidates = decodeCandidates(output.detections.data, output.detections.dims, {
    numClasses: NUM_CLASSES,
    scoreThreshold: options.scoreThreshold,
  })
  const unique = removeDuplicates(candidates, options.overlapThreshold)

  const [, count, height, width] = output.prototypes.dims
  const prototypes: Prototypes = {
    data: output.prototypes.data,
    count: count!,
    height: height!,
    width: width!,
  }

  const people: Omit<Person, 'id'>[] = []
  for (const candidate of unique) {
    const built = buildMask(candidate, prototypes, letterbox, sourceWidth, sourceHeight)
    // A box with no mask pixels in it gives the user nothing to select.
    if (!built || built.area === 0) continue

    const { mask, area } = built
    people.push({
      score: candidate.score,
      box: { x: mask.x, y: mask.y, width: mask.width, height: mask.height },
      mask,
      area,
    })
  }

  return people
    .sort((a, b) => b.area - a.area)
    .map((person, index) => ({ ...person, id: index + 1 }))
}
