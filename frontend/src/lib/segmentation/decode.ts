/** A possible person, straight from the model, before duplicates are removed. */
export type Candidate = {
  /** Corners of the box, in the model's 640 by 640 square. */
  x1: number
  y1: number
  x2: number
  y2: number
  score: number
  /**
   * The recipe for this candidate's mask: how much of each of the model's
   * pattern images to mix together. See masks.ts.
   */
  coefficients: Float32Array
}

/** In the list of 80 things the model can recognise, "person" is the first. */
export const PERSON_CLASS = 0

/**
 * Reads the model's first output and keeps the candidates that are people.
 *
 * The output is a grid of numbers with one column per candidate (8400 of
 * them) and one row per property (116 of them):
 *
 *   rows 0 to 3     the box: centre x, centre y, width, height
 *   rows 4 to 83    a score for each of the 80 kinds of object
 *   rows 84 to 115  the 32 mask coefficients
 *
 * The numbers are stored row by row, so property `row` of candidate `i` is at
 * `row * candidates + i`.
 */
export function decodeCandidates(
  output: Float32Array,
  dims: readonly number[],
  options: { numClasses: number; scoreThreshold: number },
): Candidate[] {
  const rows = dims[1]!
  const count = dims[2]!
  const { numClasses, scoreThreshold } = options
  const firstCoefficientRow = 4 + numClasses
  const numCoefficients = rows - firstCoefficientRow

  const candidates: Candidate[] = []

  for (let i = 0; i < count; i++) {
    const score = output[(4 + PERSON_CLASS) * count + i]!
    if (score < scoreThreshold) continue

    // Keep it only if "person" is the model's best guess. Something scored
    // as 30% person and 80% teddy bear is a teddy bear.
    let personIsBest = true
    for (let c = 0; c < numClasses; c++) {
      if (output[(4 + c) * count + i]! > score) {
        personIsBest = false
        break
      }
    }
    if (!personIsBest) continue

    const centreX = output[i]!
    const centreY = output[count + i]!
    const width = output[2 * count + i]!
    const height = output[3 * count + i]!

    const coefficients = new Float32Array(numCoefficients)
    for (let k = 0; k < numCoefficients; k++) {
      coefficients[k] = output[(firstCoefficientRow + k) * count + i]!
    }

    candidates.push({
      x1: centreX - width / 2,
      y1: centreY - height / 2,
      x2: centreX + width / 2,
      y2: centreY + height / 2,
      score,
      coefficients,
    })
  }

  return candidates
}
