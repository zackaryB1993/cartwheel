import type { Mask } from './types'

/**
 * Lays a person's mask out as a picture the size of the whole source image,
 * ready to be saved as a PNG and sent to the backend.
 *
 * The mask in memory only covers the person's box. Here it is placed at its
 * position on a black background, so the backend can line it up with the
 * image without being told where the box was. Each pixel is grey: its mask
 * value in the red, green and blue channels, fully opaque.
 */
export function maskToPixels(
  mask: Mask,
  width: number,
  height: number,
): Uint8ClampedArray<ArrayBuffer> {
  const pixels = new Uint8ClampedArray(width * height * 4)

  // Opaque black everywhere to start with.
  for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255

  for (let y = 0; y < mask.height; y++) {
    const row = mask.y + y
    if (row < 0 || row >= height) continue
    for (let x = 0; x < mask.width; x++) {
      const column = mask.x + x
      if (column < 0 || column >= width) continue
      const value = mask.data[y * mask.width + x]!
      const offset = (row * width + column) * 4
      pixels[offset] = value
      pixels[offset + 1] = value
      pixels[offset + 2] = value
    }
  }

  return pixels
}
