import { describe, expect, it } from 'vitest'
import { decodeCandidates, type Candidate } from './decode'
import { computeLetterbox, rgbaToTensorData } from './letterbox'
import { maskToPixels } from './maskImage'
import { buildMask, type Prototypes } from './masks'
import { overlap, removeDuplicates } from './nms'
import { outlineWidth, paintMask } from './overlay'
import { personAt, splitBySize } from './people'
import { findPeople } from './postprocess'
import type { Mask, Person } from './types'

describe('computeLetterbox', () => {
  it('fits a wide picture to the width and pads top and bottom', () => {
    expect(computeLetterbox(1920, 1080, 640)).toEqual({
      size: 640,
      scale: 1 / 3,
      width: 640,
      height: 360,
      padX: 0,
      padY: 140,
    })
  })

  it('fits a tall picture to the height and pads left and right', () => {
    const box = computeLetterbox(1080, 1920, 640)
    expect(box.width).toBe(360)
    expect(box.height).toBe(640)
    expect(box.padX).toBe(140)
    expect(box.padY).toBe(0)
  })

  it('enlarges a picture smaller than the square', () => {
    expect(computeLetterbox(320, 320, 640).scale).toBe(2)
  })
})

describe('rgbaToTensorData', () => {
  it('groups all reds, then greens, then blues, as fractions', () => {
    // A 2 by 2 picture: red, green, blue, white.
    const rgba = new Uint8ClampedArray([
      255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255,
    ])
    expect(Array.from(rgbaToTensorData(rgba, 2))).toEqual([
      1, 0, 0, 1, // reds
      0, 1, 0, 1, // greens
      0, 0, 1, 1, // blues
    ])
  })
})

describe('overlap', () => {
  const box = (x1: number, y1: number, x2: number, y2: number) => ({ x1, y1, x2, y2 })

  it('is 1 for identical boxes and 0 for boxes apart', () => {
    expect(overlap(box(0, 0, 10, 10), box(0, 0, 10, 10))).toBe(1)
    expect(overlap(box(0, 0, 10, 10), box(20, 20, 30, 30))).toBe(0)
  })

  it('is 0 for boxes that only touch along an edge', () => {
    expect(overlap(box(0, 0, 10, 10), box(10, 0, 20, 10))).toBe(0)
  })

  it('is shared area over combined area', () => {
    // Two 10 by 10 boxes sharing a 5 by 10 strip: 50 / (100 + 100 - 50).
    expect(overlap(box(0, 0, 10, 10), box(5, 0, 15, 10))).toBeCloseTo(1 / 3)
  })
})

describe('removeDuplicates', () => {
  const box = (x1: number, score: number) => ({ x1, y1: 0, x2: x1 + 10, y2: 10, score })

  it('keeps the most confident of a cluster and drops the rest', () => {
    const kept = removeDuplicates([box(1, 0.6), box(0, 0.9), box(2, 0.7)], 0.45)
    expect(kept).toEqual([box(0, 0.9)])
  })

  it('keeps boxes that do not overlap much, most confident first', () => {
    const kept = removeDuplicates([box(0, 0.5), box(50, 0.8)], 0.45)
    expect(kept.map((k) => k.score)).toEqual([0.8, 0.5])
  })

  it('keeps a box that overlaps exactly at the threshold', () => {
    // Overlap of one third, as in the test above.
    expect(removeDuplicates([box(0, 0.9), box(5, 0.8)], 1 / 3)).toHaveLength(2)
  })
})

describe('decodeCandidates', () => {
  // Three candidates, 2 classes, 2 mask coefficients: 4 + 2 + 2 = 8 rows.
  const dims = [1, 8, 3]
  // prettier-ignore
  const output = new Float32Array([
    100, 200, 300,   // centre x
    100, 200, 300,   // centre y
     20,  40,  60,   // width
     40,  80, 120,   // height
    0.9, 0.1, 0.5,   // score: person
    0.2, 0.0, 0.8,   // score: other class
    1.5, 9.0, 9.0,   // coefficient 0
   -2.5, 9.0, 9.0,   // coefficient 1
  ])

  const decoded = decodeCandidates(output, dims, { numClasses: 2, scoreThreshold: 0.25 })

  it('keeps a confident person and converts the box to corners', () => {
    expect(decoded).toHaveLength(1)
    expect(decoded[0]).toMatchObject({ x1: 90, y1: 80, x2: 110, y2: 120 })
    expect(decoded[0]!.score).toBeCloseTo(0.9)
    expect(Array.from(decoded[0]!.coefficients)).toEqual([1.5, -2.5])
  })

  it('drops a candidate below the score threshold', () => {
    expect(decoded.some((c) => c.x1 === 180)).toBe(false)
  })

  it('drops a candidate that scores higher as something else', () => {
    expect(decoded.some((c) => c.x1 === 270)).toBe(false)
  })
})

describe('buildMask', () => {
  // A tiny setup with easy numbers: the model square is 16 wide, patterns are
  // 4 by 4 (so one pattern pixel covers 4 square pixels), and the picture is
  // also 16 by 16, so nothing is scaled or padded.
  const letterbox = computeLetterbox(16, 16, 16)
  const strong = 20 // sigmoid(20) rounds to 255, sigmoid(-20) to 0

  /** One pattern whose left half says "person" and right half says "not". */
  const leftHalf: Prototypes = {
    count: 1,
    width: 4,
    height: 4,
    data: new Float32Array(Array.from({ length: 16 }, (_, i) => (i % 4 < 2 ? strong : -strong))),
  }
  const whole = (coefficients: number[]): Candidate => ({
    x1: 0,
    y1: 0,
    x2: 16,
    y2: 16,
    score: 0.9,
    coefficients: new Float32Array(coefficients),
  })
  const valueAt = (mask: Mask, x: number, y: number) =>
    mask.data[(y - mask.y) * mask.width + (x - mask.x)]!

  it('enlarges the pattern to the size of the picture', () => {
    const built = buildMask(whole([1]), leftHalf, letterbox, 16, 16)!
    expect(built.mask).toMatchObject({ x: 0, y: 0, width: 16, height: 16 })
    expect(valueAt(built.mask, 2, 8)).toBe(255)
    expect(valueAt(built.mask, 13, 8)).toBe(0)
    // Half the picture, give or take the blended column at the boundary.
    expect(built.area).toBeGreaterThanOrEqual(16 * 7)
    expect(built.area).toBeLessThanOrEqual(16 * 9)
  })

  it('blends across the boundary, giving in-between values', () => {
    const { mask } = buildMask(whole([0.05]), leftHalf, letterbox, 16, 16)!
    const row = Array.from({ length: 16 }, (_, x) => valueAt(mask, x, 8))
    // Values fall steadily from left to right with no sudden jump.
    for (let x = 1; x < 16; x++) expect(row[x]!).toBeLessThanOrEqual(row[x - 1]!)
    expect(row[7]!).toBeGreaterThan(row[8]!)
    expect(row[7]! - row[8]!).toBeLessThan(40)
  })

  it('flips the shape when the coefficient is negative', () => {
    const { mask } = buildMask(whole([-1]), leftHalf, letterbox, 16, 16)!
    expect(valueAt(mask, 2, 8)).toBe(0)
    expect(valueAt(mask, 13, 8)).toBe(255)
  })

  it('mixes several patterns by their coefficients', () => {
    const two: Prototypes = {
      count: 2,
      width: 4,
      height: 4,
      data: new Float32Array([...Array(16).fill(strong), ...Array(16).fill(-strong)]),
    }
    // 1 x 20 + 2 x -20 = -20, so nothing is the person.
    expect(buildMask(whole([1, 2]), two, letterbox, 16, 16)!.area).toBe(0)
    // 2 x 20 + 1 x -20 = 20, so everything is.
    expect(buildMask(whole([2, 1]), two, letterbox, 16, 16)!.area).toBe(256)
  })

  it('only covers the box, and clips a box that runs off the picture', () => {
    const candidate = { ...whole([1]), x1: 8, y1: 4, x2: 30, y2: 12 }
    const { mask } = buildMask(candidate, leftHalf, letterbox, 16, 16)!
    expect(mask).toMatchObject({ x: 8, y: 4, width: 8, height: 8 })
    expect(mask.data).toHaveLength(64)
  })

  it('returns null for a box entirely outside the picture', () => {
    const candidate = { ...whole([1]), x1: 40, x2: 60 }
    expect(buildMask(candidate, leftHalf, letterbox, 16, 16)).toBeNull()
  })

  it('maps positions back through the letterbox for a wide picture', () => {
    // A 32 by 16 picture in a 16 square: half size, with bars of 4 above and below.
    const wide = computeLetterbox(32, 16, 16)
    expect(wide).toMatchObject({ scale: 0.5, padX: 0, padY: 4 })
    // The model reports the picture's area of the square: rows 4 to 12.
    const candidate = { ...whole([1]), y1: 4, y2: 12 }
    const { mask } = buildMask(candidate, leftHalf, wide, 32, 16)!
    expect(mask).toMatchObject({ x: 0, y: 0, width: 32, height: 16 })
    // The left half of the square is the left half of the picture.
    expect(valueAt(mask, 4, 8)).toBe(255)
    expect(valueAt(mask, 27, 8)).toBe(0)
  })
})

describe('findPeople', () => {
  it('returns one person per unique candidate, largest first, numbered from 1', () => {
    // Two candidates far apart, 80 classes, 1 coefficient: 85 rows.
    const rows = 4 + 80 + 1
    const data = new Float32Array(rows * 2)
    const set = (row: number, values: [number, number]) => data.set(values, row * 2)
    set(0, [4, 12]) // centre x
    set(1, [8, 8]) // centre y
    set(2, [4, 8]) // width: the second is larger
    set(3, [8, 16]) // height
    set(4, [0.9, 0.6]) // person score
    set(84, [1, 1]) // coefficient

    const people = findPeople(
      {
        detections: { data, dims: [1, rows, 2] },
        prototypes: { data: new Float32Array(16).fill(20), dims: [1, 1, 4, 4] },
      },
      computeLetterbox(16, 16, 16),
      16,
      16,
    )

    expect(people.map((p) => p.id)).toEqual([1, 2])
    expect(people[0]!.area).toBeGreaterThan(people[1]!.area)
    expect(people[0]!.score).toBeCloseTo(0.6)
    expect(people[0]!.box).toEqual({ x: 8, y: 0, width: 8, height: 16 })
  })
})

/** A solid rectangular person, for the tests below. */
function person(id: number, x: number, y: number, width: number, height: number): Person {
  const mask: Mask = { x, y, width, height, data: new Uint8ClampedArray(width * height).fill(255) }
  return { id, score: 0.9, box: { x, y, width, height }, mask, area: width * height }
}

describe('splitBySize', () => {
  it('tucks away people much smaller than the largest', () => {
    const big = person(1, 0, 0, 10, 10) // 100
    const medium = person(2, 0, 0, 5, 5) // 25, a quarter
    const small = person(3, 0, 0, 4, 4) // 16, under a fifth
    expect(splitBySize([big, medium, small])).toEqual({ main: [big, medium], background: [small] })
  })

  it('handles an empty list', () => {
    expect(splitBySize([])).toEqual({ main: [], background: [] })
  })
})

describe('personAt', () => {
  const big = person(1, 0, 0, 20, 20)
  const small = person(2, 5, 5, 4, 4)

  it('finds the person under a point', () => {
    expect(personAt([big, small], 15, 15)).toBe(big)
  })

  it('prefers the smaller person where two overlap', () => {
    expect(personAt([big, small], 6.5, 6.5)).toBe(small)
  })

  it('returns null outside every box', () => {
    expect(personAt([big, small], 25, 25)).toBeNull()
    expect(personAt([big, small], -1, 5)).toBeNull()
  })

  it('ignores a point inside the box but off the mask', () => {
    const holed = person(3, 0, 0, 2, 1)
    holed.mask.data[1] = 0
    expect(personAt([holed], 0.5, 0.5)).toBe(holed)
    expect(personAt([holed], 1.5, 0.5)).toBeNull()
  })
})

describe('paintMask', () => {
  const mask = person(1, 0, 0, 5, 5).mask
  const blue = [20, 120, 255] as const
  const pixel = (pixels: Uint8ClampedArray, x: number, y: number) =>
    Array.from(pixels.slice((y * 5 + x) * 4, (y * 5 + x) * 4 + 4))

  it('draws a solid outline and a see-through fill when selected', () => {
    const pixels = paintMask(mask, blue, 'selected', 1)
    expect(pixel(pixels, 0, 2)).toEqual([20, 120, 255, 255])
    expect(pixel(pixels, 2, 2)).toEqual([20, 120, 255, 130])
  })

  it('draws only a white outline when idle', () => {
    const pixels = paintMask(mask, blue, 'idle', 1)
    expect(pixel(pixels, 0, 2)).toEqual([255, 255, 255, 255])
    expect(pixel(pixels, 2, 2)).toEqual([0, 0, 0, 0])
  })

  it('leaves pixels outside the mask clear', () => {
    const holed: Mask = { ...mask, data: new Uint8ClampedArray(mask.data) }
    holed.data[12] = 0
    expect(pixel(paintMask(holed, blue, 'selected', 1), 2, 2)).toEqual([0, 0, 0, 0])
  })
})

describe('outlineWidth', () => {
  it('grows with the picture and never drops below 2', () => {
    expect(outlineWidth(1920)).toBe(6)
    expect(outlineWidth(200)).toBe(2)
  })
})

describe('maskToPixels', () => {
  it('places the mask at its position on an opaque black picture', () => {
    const mask: Mask = { x: 1, y: 1, width: 2, height: 1, data: new Uint8ClampedArray([255, 100]) }
    const pixels = maskToPixels(mask, 4, 2)
    const pixel = (x: number, y: number) => [...pixels.subarray((y * 4 + x) * 4, (y * 4 + x) * 4 + 4)]

    expect(pixels).toHaveLength(4 * 2 * 4)
    expect(pixel(0, 0)).toEqual([0, 0, 0, 255])
    expect(pixel(1, 1)).toEqual([255, 255, 255, 255])
    expect(pixel(2, 1)).toEqual([100, 100, 100, 255])
    expect(pixel(3, 1)).toEqual([0, 0, 0, 255])
  })
})
