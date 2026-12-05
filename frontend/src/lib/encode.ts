import { formatBytes } from './format'
import type { SourceImage } from './source'
import { MAX_UPLOAD_BYTES } from './uploads'

/** Saves a canvas-style picture in a given format. Quality applies to JPEG. */
type Encoder = (type: 'image/png' | 'image/jpeg', quality?: number) => Promise<Blob>

const JPEG_QUALITY = 0.92

/**
 * Chooses the file format for a frame captured from a video. PNG keeps the
 * pixels exact, so it is used when it fits under the upload limit. A frame
 * from a high resolution video can be too big as a PNG, and then a high
 * quality JPEG is used.
 */
export async function encodeFrame(encode: Encoder, limit = MAX_UPLOAD_BYTES): Promise<Blob> {
  const png = await encode('image/png')
  if (png.size <= limit) return png

  const jpeg = await encode('image/jpeg', JPEG_QUALITY)
  if (jpeg.size <= limit) return jpeg

  throw new Error(
    `This frame is ${formatBytes(jpeg.size)}, over the ${formatBytes(limit)} limit. Try a lower resolution video.`,
  )
}

/**
 * The picture as a file to send to the backend. An uploaded image is sent as
 * the file the user chose. A video frame has no file of its own, so one is
 * made from its pixels.
 */
export async function sourceToFile(source: SourceImage): Promise<Blob> {
  if (source.frameTime === undefined) return source.file

  const canvas = newCanvas(source.width, source.height)
  canvas.getContext('2d')?.drawImage(source.bitmap, 0, 0)
  return encodeFrame((type, quality) => canvasToBlob(canvas, type, quality))
}

/** Saves red, green, blue, alpha pixel values as a PNG. */
export function pixelsToPng(
  pixels: Uint8ClampedArray<ArrayBuffer>,
  width: number,
  height: number,
): Promise<Blob> {
  const canvas = newCanvas(width, height)
  canvas.getContext('2d')?.putImageData(new ImageData(pixels, width, height), 0, 0)
  return canvasToBlob(canvas, 'image/png')
}

function newCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('The picture could not be prepared for upload.'))),
      type,
      quality,
    )
  })
}
