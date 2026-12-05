import { requestCutouts, type EdgeStyle } from '../api/client'
import { sourceToFile, pixelsToPng } from './encode'
import { maskToPixels } from './segmentation/maskImage'
import type { Person } from './segmentation/types'
import type { SourceImage } from './source'

/** One finished cutout, ready to show and download. */
export type Cutout = {
  /** "Everyone selected" or "Person 2". */
  label: string
  /** The name the file is saved under when downloaded. */
  filename: string
  blob: Blob
  /** An address the browser can show the picture from. Released by `releaseCutouts`. */
  url: string
}

/**
 * Sends the picture and the chosen people's masks to the backend and returns
 * the cutouts it makes: everyone together first, then each person alone.
 * When only one person is chosen the two would be identical, so only one is
 * returned.
 */
export async function makeCutouts(
  source: SourceImage,
  people: Person[],
  edges: EdgeStyle,
): Promise<Cutout[]> {
  const image = await sourceToFile(source)

  // One at a time, because each full-size mask briefly needs a lot of memory.
  const masks: Blob[] = []
  for (const person of people) {
    const pixels = maskToPixels(person.mask, source.width, source.height)
    masks.push(await pixelsToPng(pixels, source.width, source.height))
  }

  const result = await requestCutouts({ image, masks, edges })
  const base = baseName(source.file.name)

  const each = people.map((person, index) =>
    toCutout(`Person ${person.id}`, `${base}-person-${person.id}.png`, result.people[index]!),
  )
  if (people.length === 1) return each

  return [toCutout('Everyone selected', `${base}-cutout.png`, result.combined), ...each]
}

/** Frees the memory the cutouts' pictures hold. Call when they are no longer shown. */
export function releaseCutouts(cutouts: Cutout[]) {
  for (const cutout of cutouts) URL.revokeObjectURL(cutout.url)
}

function toCutout(label: string, filename: string, blob: Blob): Cutout {
  return { label, filename, blob, url: URL.createObjectURL(blob) }
}

/** "holiday.photo.jpg" becomes "holiday.photo". */
export function baseName(filename: string): string {
  const dot = filename.lastIndexOf('.')
  return dot > 0 ? filename.slice(0, dot) : filename
}
