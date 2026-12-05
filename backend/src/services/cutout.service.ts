import sharp from 'sharp'
import { ValidationError } from '../errors'

/** Hard edges keep or remove each pixel outright. Soft edges fade at the outline. */
export type EdgeStyle = 'soft' | 'hard'

export const EDGE_STYLES: readonly EdgeStyle[] = ['soft', 'hard']

/** Mask values at or above this count as the person when edges are hard. */
const MASK_THRESHOLD = 128

export type CutoutRequest = {
  /** The picture, as the bytes of a PNG or JPEG file. */
  image: Buffer
  /** One PNG per selected person, the same size as the picture. */
  masks: Buffer[]
  edges: EdgeStyle
}

export type Cutouts = {
  width: number
  height: number
  /** Every selected person in one picture, as PNG bytes. */
  combined: Buffer
  /** One picture per person, in the order the masks were given. */
  people: Buffer[]
}

/**
 * Cuts the selected people out of a picture. Everything outside their masks
 * becomes transparent.
 *
 * A mask is a greyscale picture: white where the person is, black where they
 * are not, and grey along a soft outline. Each mask value becomes the
 * transparency of the matching pixel in the result.
 */
export async function createCutouts(request: CutoutRequest): Promise<Cutouts> {
  if (request.masks.length === 0) {
    throw new ValidationError('Select at least one person.')
  }

  const picture = await readPicture(request.image)
  const { width, height } = picture
  const pixelCount = width * height

  const masks = await Promise.all(
    request.masks.map((mask, index) => readMask(mask, index, width, height)),
  )

  if (request.edges === 'hard') {
    for (const mask of masks) {
      for (let i = 0; i < pixelCount; i++) {
        mask[i] = mask[i]! >= MASK_THRESHOLD ? 255 : 0
      }
    }
  }

  // Where two people overlap, a pixel is kept if either mask keeps it.
  const everyone = new Uint8Array(pixelCount)
  for (const mask of masks) {
    for (let i = 0; i < pixelCount; i++) {
      if (mask[i]! > everyone[i]!) everyone[i] = mask[i]!
    }
  }

  const [combined, ...people] = await Promise.all(
    [everyone, ...masks].map((mask) => applyMask(picture, mask)),
  )

  return { width, height, combined: combined!, people }
}

type Picture = { width: number; height: number; rgba: Buffer }

/** Decodes the picture to red, green, blue, alpha values for each pixel. */
async function readPicture(image: Buffer): Promise<Picture> {
  try {
    const { data, info } = await sharp(image)
      // A phone photo can be stored sideways with a note saying how to turn
      // it. The browser turned it before building the masks, so the same
      // turn is applied here, or the masks would not line up.
      .rotate()
      .toColourspace('srgb')
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    return { width: info.width, height: info.height, rgba: data }
  } catch {
    throw new ValidationError('The image could not be read. Use a PNG or JPEG.')
  }
}

/** Decodes a mask to one value per pixel and checks it fits the picture. */
async function readMask(
  mask: Buffer,
  index: number,
  width: number,
  height: number,
): Promise<Uint8Array> {
  const { data, info } = await sharp(mask)
    .extractChannel(0)
    .raw()
    .toBuffer({ resolveWithObject: true })
    .catch(() => {
      throw new ValidationError(`Mask ${index + 1} could not be read. Masks must be PNG pictures.`)
    })

  if (info.width !== width || info.height !== height) {
    throw new ValidationError(
      `Mask ${index + 1} is ${info.width} by ${info.height}, but the image is ${width} by ${height}. They must match.`,
    )
  }
  return new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
}

/** Returns the picture as a PNG with the mask as its transparency. */
async function applyMask(picture: Picture, mask: Uint8Array): Promise<Buffer> {
  const { width, height, rgba } = picture
  const output = Buffer.alloc(rgba.length)

  for (let i = 0; i < mask.length; i++) {
    // A picture that was already partly transparent stays that way.
    const alpha = Math.round((mask[i]! * rgba[i * 4 + 3]!) / 255)
    // Fully removed pixels are left blank, so the background cannot be
    // recovered from the file and the PNG compresses well.
    if (alpha === 0) continue

    const offset = i * 4
    output[offset] = rgba[offset]!
    output[offset + 1] = rgba[offset + 1]!
    output[offset + 2] = rgba[offset + 2]!
    output[offset + 3] = alpha
  }

  return sharp(output, { raw: { width, height, channels: 4 } }).png().toBuffer()
}
