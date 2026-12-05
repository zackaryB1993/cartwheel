type Corners = { x1: number; y1: number; x2: number; y2: number }

/**
 * How much two boxes overlap, from 0 (not at all) to 1 (identical). It is the
 * area they share divided by the area they cover together, known as
 * "intersection over union" or IoU.
 */
export function overlap(a: Corners, b: Corners): number {
  const sharedWidth = Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1)
  const sharedHeight = Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1)
  if (sharedWidth <= 0 || sharedHeight <= 0) return 0

  const shared = sharedWidth * sharedHeight
  const areaA = (a.x2 - a.x1) * (a.y2 - a.y1)
  const areaB = (b.x2 - b.x1) * (b.y2 - b.y1)
  return shared / (areaA + areaB - shared)
}

/**
 * Removes duplicates. The model reports each person many times, as a cluster
 * of boxes that mostly overlap. This keeps the most confident box, drops
 * every box that overlaps it by more than the threshold, and repeats with
 * what is left. The technique is called non-maximum suppression (NMS).
 *
 * Returns the survivors, most confident first.
 */
export function removeDuplicates<T extends Corners & { score: number }>(
  candidates: T[],
  overlapThreshold: number,
): T[] {
  const byConfidence = [...candidates].sort((a, b) => b.score - a.score)
  const kept: T[] = []

  for (const candidate of byConfidence) {
    const duplicatesAKeptBox = kept.some((other) => overlap(candidate, other) > overlapThreshold)
    if (!duplicatesAKeptBox) kept.push(candidate)
  }

  return kept
}
