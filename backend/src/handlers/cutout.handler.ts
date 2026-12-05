import type { FastifyReply, FastifyRequest } from 'fastify'
import { config } from '../config'
import { TooLargeError, ValidationError } from '../errors'
import { EDGE_STYLES, createCutouts, type EdgeStyle } from '../services/cutout.service'

const IMAGE_TYPES = ['image/png', 'image/jpeg']

/**
 * Cuts the selected people out of a picture.
 *
 * Expects a multipart form with:
 *   image   the picture, PNG or JPEG
 *   mask    one PNG per selected person, repeated, the same size as the picture
 *   edges   "soft" or "hard"
 *
 * Replies with the cutouts as base64 PNGs: `combined` has everyone, and
 * `people` has one per mask in the order the masks were sent.
 */
export async function postCutout(request: FastifyRequest, _reply: FastifyReply) {
  if (!request.isMultipart()) {
    throw new ValidationError('Send the image and masks as a multipart form.')
  }

  let image: Buffer | undefined
  const masks: Buffer[] = []
  let edges: string | undefined

  try {
    for await (const part of request.parts()) {
      if (part.type === 'field') {
        if (part.fieldname === 'edges') edges = String(part.value)
        continue
      }

      // A file must be read even when it is not wanted, or the upload stalls.
      const bytes = await part.toBuffer()
      if (part.fieldname === 'image') {
        if (!IMAGE_TYPES.includes(part.mimetype)) {
          throw new ValidationError('The image must be a PNG or JPEG.')
        }
        image = bytes
      } else if (part.fieldname === 'mask') {
        masks.push(bytes)
      }
    }
  } catch (error) {
    const code = (error as { code?: string }).code
    if (code === 'FST_REQ_FILE_TOO_LARGE') {
      throw new TooLargeError(`A file is larger than the ${megabytes(config.maxUploadBytes)} MB limit.`)
    }
    if (code === 'FST_FILES_LIMIT') {
      throw new ValidationError(`At most ${config.maxMasks} people can be cut out at once.`)
    }
    throw error
  }

  if (!image) throw new ValidationError('The image is missing.')
  if (!isEdgeStyle(edges)) {
    throw new ValidationError(`Edges must be one of: ${EDGE_STYLES.join(', ')}.`)
  }

  const cutouts = await createCutouts({ image, masks, edges })

  return {
    width: cutouts.width,
    height: cutouts.height,
    combined: cutouts.combined.toString('base64'),
    people: cutouts.people.map((person) => person.toString('base64')),
  }
}

function isEdgeStyle(value: string | undefined): value is EdgeStyle {
  return EDGE_STYLES.includes(value as EdgeStyle)
}

function megabytes(bytes: number): number {
  return Math.round(bytes / (1024 * 1024))
}
