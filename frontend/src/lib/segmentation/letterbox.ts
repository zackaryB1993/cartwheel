/**
 * The model only accepts a square picture of a fixed size (640 by 640). A
 * letterbox fits any picture into that square without stretching it: the
 * picture is scaled down to fit, then centred, and the leftover space is
 * filled with grey bars, like a widescreen film on an old television.
 *
 * This records how the picture was fitted, so positions the model reports can
 * be converted back to positions in the original picture.
 */
export type Letterbox = {
  /** Side of the square the model sees. */
  size: number
  /** Multiply an original measurement by this to get the model's. */
  scale: number
  /** Size of the scaled picture inside the square. */
  width: number
  height: number
  /** Width of the bar on the left, and height of the bar on top. */
  padX: number
  padY: number
}

export function computeLetterbox(sourceWidth: number, sourceHeight: number, size: number): Letterbox {
  const scale = Math.min(size / sourceWidth, size / sourceHeight)
  const width = Math.round(sourceWidth * scale)
  const height = Math.round(sourceHeight * scale)
  return {
    size,
    scale,
    width,
    height,
    padX: Math.floor((size - width) / 2),
    padY: Math.floor((size - height) / 2),
  }
}

/** The grey used for the bars, the same value the model was trained with. */
export const LETTERBOX_FILL = 114

/**
 * Turns the square picture's pixels into the layout the model expects.
 *
 * A canvas stores pixels as red, green, blue, alpha for the first pixel, then
 * the next pixel, and so on, with each value from 0 to 255. The model wants
 * all the reds first, then all the greens, then all the blues, each as a
 * fraction from 0 to 1, with no alpha.
 */
export function rgbaToTensorData(rgba: Uint8ClampedArray | Uint8Array, size: number): Float32Array {
  const pixels = size * size
  const data = new Float32Array(pixels * 3)
  for (let i = 0; i < pixels; i++) {
    data[i] = rgba[i * 4]! / 255
    data[pixels + i] = rgba[i * 4 + 1]! / 255
    data[pixels * 2 + i] = rgba[i * 4 + 2]! / 255
  }
  return data
}
