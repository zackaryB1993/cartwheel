import { useEffect, useRef } from 'react'
import type { SourceImage } from '../lib/source'

/**
 * Draws the working picture. The canvas keeps the picture's real pixel size
 * and CSS scales it to fit, so later steps can draw masks on top using the
 * picture's own coordinates.
 */
export function SourceCanvas({ source, label }: { source: SourceImage; label: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    canvas.width = source.width
    canvas.height = source.height
    canvas.getContext('2d')?.drawImage(source.bitmap, 0, 0)
  }, [source])

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={label}
        className="mx-auto block max-h-[70vh] max-w-full"
      />
    </div>
  )
}
