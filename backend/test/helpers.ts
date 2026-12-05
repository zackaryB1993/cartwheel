import sharp from 'sharp'

/** A picture filled with one colour, as PNG or JPEG bytes. */
export function solidImage(
  width: number,
  height: number,
  colour: { r: number; g: number; b: number },
  format: 'png' | 'jpeg' = 'png',
): Promise<Buffer> {
  const image = sharp({ create: { width, height, channels: 3, background: colour } })
  return (format === 'png' ? image.png() : image.jpeg()).toBuffer()
}

/** A mask PNG built from one value per pixel, row by row. */
export function maskImage(width: number, height: number, values: number[]): Promise<Buffer> {
  return sharp(Buffer.from(values), { raw: { width, height, channels: 1 } }).png().toBuffer()
}

/** Decodes a PNG to red, green, blue, alpha values. */
export async function readRgba(png: Buffer) {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const pixel = (x: number, y: number) => [...data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4)]
  return { width: info.width, height: info.height, pixel }
}
