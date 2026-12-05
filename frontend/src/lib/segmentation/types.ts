/** A rectangle in pixels, measured from the top left corner. */
export type Box = { x: number; y: number; width: number; height: number }

/**
 * One person's mask. To save memory it only covers the person's box, not the
 * whole picture: `x` and `y` say where the box sits in the picture, and
 * `data` holds one value per pixel inside it, row by row.
 *
 * Values run from 0 (not the person) to 255 (the person). The in-between
 * values near the outline are what "soft edges" keeps. A hard edge treats
 * anything from 128 up as the person.
 */
export type Mask = Box & { data: Uint8ClampedArray }

export type Person = {
  /** 1 for the largest person, 2 for the next, and so on. */
  id: number
  /** How confident the model is that this is a person, from 0 to 1. */
  score: number
  /** Where the person is in the picture. */
  box: Box
  mask: Mask
  /** How many pixels the person covers. */
  area: number
}

/** Mask values at or above this count as the person when a yes or no is needed. */
export const MASK_THRESHOLD = 128
