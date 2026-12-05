import { MASK_THRESHOLD, type Mask } from './types'

/** How a person's mask is drawn over the picture. */
export type OverlayStyle = 'selected' | 'hovered' | 'idle'

type Paint = {
  /** How strongly the person's colour tints their body, from 0 to 255. */
  fill: number
  /** The outline uses the person's colour when true, and white when false. */
  colouredOutline: boolean
}

const PAINTS: Record<OverlayStyle, Paint> = {
  selected: { fill: 130, colouredOutline: true },
  hovered: { fill: 70, colouredOutline: true },
  idle: { fill: 0, colouredOutline: false },
}

/**
 * Turns a mask into coloured pixels (red, green, blue, alpha for each pixel)
 * the same size as the mask, ready to draw over the picture.
 *
 * The body gets a see-through tint and the outline a solid line. A pixel is
 * on the outline when it belongs to the person but a pixel `outline` steps
 * away, in any of the four directions, does not.
 */
export function paintMask(
  mask: Mask,
  colour: readonly [number, number, number],
  style: OverlayStyle,
  outline: number,
): Uint8ClampedArray<ArrayBuffer> {
  const { width, height, data } = mask
  const paint = PAINTS[style]
  const [red, green, blue] = paint.colouredOutline ? colour : [255, 255, 255]
  const pixels = new Uint8ClampedArray(width * height * 4)

  const inside = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < width && y < height && data[y * width + x]! >= MASK_THRESHOLD

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!inside(x, y)) continue
      const offset = (y * width + x) * 4

      const onOutline =
        !inside(x - outline, y) ||
        !inside(x + outline, y) ||
        !inside(x, y - outline) ||
        !inside(x, y + outline)

      if (onOutline) {
        pixels[offset] = red
        pixels[offset + 1] = green
        pixels[offset + 2] = blue
        pixels[offset + 3] = 255
      } else if (paint.fill > 0) {
        pixels[offset] = colour[0]
        pixels[offset + 1] = colour[1]
        pixels[offset + 2] = colour[2]
        pixels[offset + 3] = paint.fill
      }
    }
  }

  return pixels
}

/** Outline thickness in picture pixels, so it looks similar at any picture size. */
export function outlineWidth(sourceWidth: number): number {
  return Math.max(2, Math.round(sourceWidth / 320))
}
