import { useRef, useState } from 'react'
import { formatTimestamp } from '../lib/format'
import { captureFrame, type SourceImage } from '../lib/source'

type Props = {
  file: File
  /** An object URL for the file, owned by the parent. */
  url: string
  /** Where to start, so "pick a different frame" returns to the same spot. */
  startTime?: number
  onCapture: (source: SourceImage) => void
  onError: (message: string) => void
}

/** How far the step buttons move, in seconds. */
const STEP_SECONDS = 0.1

/** Plays a video and lets the user choose the frame to work on. */
export function VideoFramePicker({ file, url, startTime = 0, onCapture, onError }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [ready, setReady] = useState(false)
  const [time, setTime] = useState(startTime)
  const [capturing, setCapturing] = useState(false)

  function step(direction: 1 | -1) {
    const video = videoRef.current
    if (!video) return
    video.pause()
    const target = video.currentTime + direction * STEP_SECONDS
    video.currentTime = Math.min(Math.max(0, target), video.duration || 0)
  }

  async function useThisFrame() {
    const video = videoRef.current
    if (!video) return
    video.pause()
    setCapturing(true)
    try {
      onCapture(await captureFrame(video, file))
    } catch {
      onError('That frame could not be captured. Try a different moment in the video.')
    } finally {
      setCapturing(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-hidden rounded-2xl border border-line bg-ink">
        <video
          ref={videoRef}
          src={url}
          controls
          muted
          playsInline
          preload="auto"
          className="block max-h-[65vh] w-full"
          onLoadedData={(event) => {
            if (startTime > 0) event.currentTarget.currentTime = startTime
            setReady(true)
          }}
          onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
          onSeeked={(event) => setTime(event.currentTarget.currentTime)}
          onError={() =>
            onError(
              `"${file.name}" could not be played. The browser may not support how it was encoded.`,
            )
          }
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={!ready}
          onClick={() => step(-1)}
          className="min-h-11 cursor-pointer rounded-full border border-line-strong bg-surface px-4 font-medium text-body hover:border-ink disabled:cursor-default disabled:opacity-50"
        >
          Back {STEP_SECONDS}s
        </button>
        <button
          type="button"
          disabled={!ready}
          onClick={() => step(1)}
          className="min-h-11 cursor-pointer rounded-full border border-line-strong bg-surface px-4 font-medium text-body hover:border-ink disabled:cursor-default disabled:opacity-50"
        >
          Forward {STEP_SECONDS}s
        </button>
        <span className="text-muted tabular-nums">At {formatTimestamp(time)}</span>

        <span className="flex-1" />

        <button
          type="button"
          disabled={!ready || capturing}
          onClick={useThisFrame}
          className="min-h-11 cursor-pointer rounded-full bg-brand px-6 text-[15px] font-semibold text-white hover:bg-ink disabled:cursor-default disabled:opacity-60"
        >
          Use this frame
        </button>
      </div>
    </div>
  )
}
