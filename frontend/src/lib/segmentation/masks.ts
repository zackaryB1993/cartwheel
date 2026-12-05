import type { Candidate } from './decode'
import type { Letterbox } from './letterbox'
import { MASK_THRESHOLD, type Mask } from './types'

/** The model's second output: a stack of small pattern images. */
export type Prototypes = {
  data: Float32Array
  /** How many patterns there are (32). */
  count: number
  /** Size of each pattern (160 by 160). */
  width: number
  height: number
}

/**
 * Builds one person's mask at the size of the original picture.
 *
 * The model does not draw a mask for each person. It draws 32 shared pattern
 * images for the whole picture, and gives each person 32 numbers (the
 * coefficients) saying how much of each pattern to use. Adding the patterns
 * together in those amounts produces that person's shape.
 *
 * The patterns are small (160 by 160) and the picture is usually much larger,
 * so the result has to be enlarged. For each pixel of the original picture
 * inside the person's box, this finds the matching spot in the small mask and
 * blends the four nearest values (bilinear interpolation), which gives a
 * smooth outline in place of large square steps.
 *
 * Returns null when the box falls outside the picture.
 */
export function buildMask(
  candidate: Candidate,
  prototypes: Prototypes,
  letterbox: Letterbox,
  sourceWidth: number,
  sourceHeight: number,
): { mask: Mask; area: number } | null {
  const { scale, padX, padY, size } = letterbox

  // The person's box in the original picture, clipped to its edges.
  const left = clamp(Math.floor((candidate.x1 - padX) / scale), 0, sourceWidth)
  const top = clamp(Math.floor((candidate.y1 - padY) / scale), 0, sourceHeight)
  const right = clamp(Math.ceil((candidate.x2 - padX) / scale), 0, sourceWidth)
  const bottom = clamp(Math.ceil((candidate.y2 - padY) / scale), 0, sourceHeight)
  const width = right - left
  const height = bottom - top
  if (width <= 0 || height <= 0) return null

  // How many pixels of the 640 square one pattern pixel covers (4).
  const stride = size / prototypes.width

  // The part of the small mask this box needs, with a one pixel margin so
  // blending at the box's edge has neighbours to read.
  const regionLeft = clamp(Math.floor(candidate.x1 / stride) - 1, 0, prototypes.width - 1)
  const regionTop = clamp(Math.floor(candidate.y1 / stride) - 1, 0, prototypes.height - 1)
  const regionRight = clamp(Math.ceil(candidate.x2 / stride) + 1, regionLeft + 1, prototypes.width)
  const regionBottom = clamp(Math.ceil(candidate.y2 / stride) + 1, regionTop + 1, prototypes.height)
  const regionWidth = regionRight - regionLeft
  const regionHeight = regionBottom - regionTop

  // Mix the patterns. Each value is a "logit": above zero means the model
  // thinks the pixel is the person, below zero means it is not.
  const small = new Float32Array(regionWidth * regionHeight)
  const patternSize = prototypes.width * prototypes.height
  for (let k = 0; k < prototypes.count; k++) {
    const amount = candidate.coefficients[k]!
    const pattern = k * patternSize
    for (let y = 0; y < regionHeight; y++) {
      const patternRow = pattern + (regionTop + y) * prototypes.width + regionLeft
      const smallRow = y * regionWidth
      for (let x = 0; x < regionWidth; x++) {
        small[smallRow + x]! += amount * prototypes.data[patternRow + x]!
      }
    }
  }

  // For each column of the output, work out once which two columns of the
  // small mask it falls between and how far along it is.
  const columnIndex = new Int32Array(width)
  const columnBlend = new Float32Array(width)
  for (let x = 0; x < width; x++) {
    const position = sourceToSmall(left + x, scale, padX, stride) - regionLeft
    const clamped = clamp(position, 0, regionWidth - 1)
    const index = Math.min(Math.floor(clamped), Math.max(0, regionWidth - 2))
    columnIndex[x] = index
    columnBlend[x] = clamped - index
  }

  const data = new Uint8ClampedArray(width * height)
  let area = 0

  for (let y = 0; y < height; y++) {
    const position = sourceToSmall(top + y, scale, padY, stride) - regionTop
    const clamped = clamp(position, 0, regionHeight - 1)
    const rowIndex = Math.min(Math.floor(clamped), Math.max(0, regionHeight - 2))
    const rowBlend = clamped - rowIndex
    const upper = rowIndex * regionWidth
    const lower = Math.min(rowIndex + 1, regionHeight - 1) * regionWidth

    for (let x = 0; x < width; x++) {
      const near = columnIndex[x]!
      const far = Math.min(near + 1, regionWidth - 1)
      const blend = columnBlend[x]!

      const upperValue = small[upper + near]! * (1 - blend) + small[upper + far]! * blend
      const lowerValue = small[lower + near]! * (1 - blend) + small[lower + far]! * blend
      const logit = upperValue * (1 - rowBlend) + lowerValue * rowBlend

      // The sigmoid squeezes a logit into the range 0 to 1, read as "how
      // likely is this pixel to be the person". Scaled to 0 to 255 for storage.
      const value = Math.round(255 / (1 + Math.exp(-logit)))
      data[y * width + x] = value
      if (value >= MASK_THRESHOLD) area++
    }
  }

  return { mask: { x: left, y: top, width, height, data }, area }
}

/**
 * Converts a pixel position in the original picture to a position in the
 * small mask. The half pixel shifts line up pixel centres, not pixel corners.
 */
function sourceToSmall(source: number, scale: number, pad: number, stride: number): number {
  return ((source + 0.5) * scale + pad) / stride - 0.5
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}
