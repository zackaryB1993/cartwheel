/**
 * The still picture the rest of the app works on. An uploaded image and a
 * frame captured from a video both end up as one of these, so detection,
 * selection, and upload never need to know which it started as.
 */
export type SourceImage = {
  /** The decoded pixels, ready to draw to a canvas or feed to the model. */
  bitmap: ImageBitmap
  width: number
  height: number
  /** The file the user chose. */
  file: File
  /** Position in the video, in seconds. Absent for an uploaded image. */
  frameTime?: number
}

/**
 * Decodes an image file. `from-image` applies the rotation stored in a phone
 * photo's metadata, so the pixels match what the user sees.
 */
export async function loadImage(file: File): Promise<SourceImage> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  return { bitmap, width: bitmap.width, height: bitmap.height, file }
}

/** Copies the frame a video element is currently showing. */
export async function captureFrame(video: HTMLVideoElement, file: File): Promise<SourceImage> {
  const bitmap = await createImageBitmap(video)
  return {
    bitmap,
    width: bitmap.width,
    height: bitmap.height,
    file,
    frameTime: video.currentTime,
  }
}
