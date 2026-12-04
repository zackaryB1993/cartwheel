import { formatBytes } from './format'

export type UploadKind = 'image' | 'video'

/**
 * The file types the app accepts. Add an entry here to support another
 * format: the file picker, the check below, and the on-screen hint all read
 * from this list.
 */
export const ACCEPTED_TYPES: Record<string, { kind: UploadKind; label: string }> = {
  'image/png': { kind: 'image', label: 'PNG' },
  'image/jpeg': { kind: 'image', label: 'JPEG' },
  'video/mp4': { kind: 'video', label: 'MP4' },
}

/** 10 MB. The backend enforces the same limit. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024

/** Value for the file input's `accept` attribute. */
export const ACCEPT_ATTRIBUTE = Object.keys(ACCEPTED_TYPES).join(',')

/** "PNG, JPEG, or MP4", built from the list above. */
export const ACCEPTED_LABEL = new Intl.ListFormat('en', { type: 'disjunction' }).format(
  Object.values(ACCEPTED_TYPES).map((type) => type.label),
)

export type UploadCheck = { ok: true; kind: UploadKind } | { ok: false; error: string }

/** Only the fields the check reads, so tests do not need a real File. */
type FileLike = Pick<File, 'type' | 'size' | 'name'>

/** Decides whether a chosen file can be used, before anything is loaded. */
export function checkUpload(file: FileLike): UploadCheck {
  const accepted = ACCEPTED_TYPES[file.type]
  if (!accepted) {
    return {
      ok: false,
      error: `"${file.name}" is not a supported file. Use a ${ACCEPTED_LABEL}.`,
    }
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      error: `"${file.name}" is ${formatBytes(file.size)}. The limit is ${formatBytes(MAX_UPLOAD_BYTES)}.`,
    }
  }
  return { ok: true, kind: accepted.kind }
}
