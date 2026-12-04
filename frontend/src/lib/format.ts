/** 2048 becomes "2 KB", 5767168 becomes "5.5 MB". */
export function formatBytes(bytes: number): string {
  const megabyte = 1024 * 1024
  if (bytes < megabyte) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / megabyte).toFixed(1)} MB`
}

/** A position in a video: 3.24 seconds becomes "0:03.2". */
export function formatTimestamp(seconds: number): string {
  const tenths = Math.max(0, Math.floor(seconds * 10))
  const minutes = Math.floor(tenths / 600)
  const wholeSeconds = Math.floor((tenths % 600) / 10)
  return `${minutes}:${String(wholeSeconds).padStart(2, '0')}.${tenths % 10}`
}
