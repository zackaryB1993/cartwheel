import * as ort from 'onnxruntime-web/wasm'
// Vite copies the runtime's WebAssembly file into the build and gives back
// its address, so nothing is fetched from another site.
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import type { SourceImage } from '../source'
import { LETTERBOX_FILL, computeLetterbox, rgbaToTensorData } from './letterbox'
import { findPeople } from './postprocess'
import type { Person } from './types'

/** The model file, served from the frontend's public folder. */
const MODEL_URL = '/model/yolov8n-seg.onnx'

/** The model takes a square picture with this many pixels on each side. */
const MODEL_SIZE = 640

ort.env.wasm.wasmPaths = { wasm: wasmUrl }
// One thread keeps setup simple. More threads need special security headers
// from the server (cross-origin isolation), which is not worth it at this size.
ort.env.wasm.numThreads = 1

let session: Promise<ort.InferenceSession> | null = null

/**
 * Downloads and prepares the model. Safe to call more than once: the work
 * happens the first time and later calls share the result.
 */
export function loadModel(): Promise<ort.InferenceSession> {
  session ??= ort.InferenceSession.create(MODEL_URL, { executionProviders: ['wasm'] }).catch(
    (error: unknown) => {
      // Forget a failed attempt so the user can retry.
      session = null
      throw error
    },
  )
  return session
}

/** Finds the people in a picture. Each comes back with their own mask. */
export async function detectPeople(source: SourceImage): Promise<Person[]> {
  const model = await loadModel()

  const letterbox = computeLetterbox(source.width, source.height, MODEL_SIZE)
  const input = new ort.Tensor('float32', rgbaToTensorData(drawLetterboxed(source, letterbox), MODEL_SIZE), [
    1,
    3,
    MODEL_SIZE,
    MODEL_SIZE,
  ])

  const result = await model.run({ images: input })
  const detections = result.output0
  const prototypes = result.output1
  if (!detections || !prototypes) {
    throw new Error('The model did not return the outputs this app expects.')
  }

  return findPeople(
    {
      detections: { data: detections.data as Float32Array, dims: detections.dims },
      prototypes: { data: prototypes.data as Float32Array, dims: prototypes.dims },
    },
    letterbox,
    source.width,
    source.height,
  )
}

/** Draws the picture into the model's square, with grey bars, and reads the pixels back. */
function drawLetterboxed(
  source: SourceImage,
  letterbox: ReturnType<typeof computeLetterbox>,
): Uint8ClampedArray {
  const canvas = document.createElement('canvas')
  canvas.width = letterbox.size
  canvas.height = letterbox.size

  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('This browser could not create a drawing surface.')

  context.fillStyle = `rgb(${LETTERBOX_FILL}, ${LETTERBOX_FILL}, ${LETTERBOX_FILL})`
  context.fillRect(0, 0, letterbox.size, letterbox.size)
  context.imageSmoothingQuality = 'high'
  context.drawImage(source.bitmap, letterbox.padX, letterbox.padY, letterbox.width, letterbox.height)

  return context.getImageData(0, 0, letterbox.size, letterbox.size).data
}
