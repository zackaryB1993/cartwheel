import { useState } from 'react'
import { BackendStatus } from './components/BackendStatus'
import { ErrorBanner } from './components/ErrorBanner'
import { SourceCanvas } from './components/SourceCanvas'
import { Stepper } from './components/Stepper'
import { UploadDropzone } from './components/UploadDropzone'
import { VideoFramePicker } from './components/VideoFramePicker'
import { formatBytes, formatTimestamp } from './lib/format'
import { loadImage, type SourceImage } from './lib/source'
import { checkUpload } from './lib/uploads'

/** An uploaded video and the object URL the browser plays it from. */
type Video = { file: File; url: string }

/**
 * What the screen is showing. A video passes through `picking` so the user
 * can choose a frame; an image goes straight to `ready`.
 */
type Stage =
  | { kind: 'empty' }
  | { kind: 'picking'; video: Video; startTime?: number }
  | { kind: 'ready'; source: SourceImage; video?: Video }

export default function App() {
  const [stage, setStage] = useState<Stage>({ kind: 'empty' })
  const [error, setError] = useState<string | null>(null)
  const [opening, setOpening] = useState(false)

  async function handleFile(file: File) {
    setError(null)
    const check = checkUpload(file)
    if (!check.ok) {
      setError(check.error)
      return
    }

    if (check.kind === 'video') {
      setStage({ kind: 'picking', video: { file, url: URL.createObjectURL(file) } })
      return
    }

    setOpening(true)
    try {
      setStage({ kind: 'ready', source: await loadImage(file) })
    } catch {
      setError(`"${file.name}" could not be opened. The file may be damaged.`)
    } finally {
      setOpening(false)
    }
  }

  /** Back to the start, releasing the memory the current upload holds. */
  function startOver() {
    if (stage.kind === 'ready') stage.source.bitmap.close()
    if (stage.kind !== 'empty' && stage.video) URL.revokeObjectURL(stage.video.url)
    setError(null)
    setStage({ kind: 'empty' })
  }

  function pickDifferentFrame() {
    if (stage.kind !== 'ready' || !stage.video) return
    stage.source.bitmap.close()
    setStage({ kind: 'picking', video: stage.video, startTime: stage.source.frameTime })
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex flex-wrap items-center gap-x-8 gap-y-4 border-b border-line bg-surface px-6 py-3.5">
        <span className="font-heading text-[17px] text-ink">Person Select</span>
        <div className="flex-1">
          <Stepper current={stage.kind === 'ready' ? 'select' : 'upload'} />
        </div>
        {stage.kind !== 'empty' && (
          <button
            type="button"
            onClick={startOver}
            className="min-h-11 cursor-pointer rounded-full border border-line-strong bg-surface px-4 font-medium text-body hover:border-ink"
          >
            New upload
          </button>
        )}
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 p-6">
        {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

        {stage.kind === 'empty' && (
          <>
            <h1 className="font-heading text-[22px] text-ink">Choose a photo or video</h1>
            <UploadDropzone onFile={handleFile} busy={opening} />
          </>
        )}

        {stage.kind === 'picking' && (
          <>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h1 className="font-heading text-[22px] text-ink">Pick a frame</h1>
              <span className="text-muted">{stage.video.file.name}</span>
            </div>
            <p className="text-muted">
              Play or scrub to the moment you want, then choose "Use this frame".
            </p>
            <VideoFramePicker
              file={stage.video.file}
              url={stage.video.url}
              startTime={stage.startTime}
              onCapture={(source) => setStage({ kind: 'ready', source, video: stage.video })}
              onError={setError}
            />
          </>
        )}

        {stage.kind === 'ready' && (
          <div className="flex flex-wrap gap-6">
            <section className="flex min-w-0 flex-[999_1_560px] flex-col gap-3">
              <h1 className="font-heading text-[22px] text-ink">Your picture</h1>
              <SourceCanvas source={stage.source} label={describe(stage.source)} />
            </section>

            <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-5 self-start rounded-2xl border border-line bg-surface p-5">
              <h2 className="text-[15px] font-semibold text-ink">Details</h2>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
                <dt className="text-muted">File</dt>
                <dd className="break-all">{stage.source.file.name}</dd>
                <dt className="text-muted">File size</dt>
                <dd>{formatBytes(stage.source.file.size)}</dd>
                <dt className="text-muted">Dimensions</dt>
                <dd>
                  {stage.source.width} × {stage.source.height} px
                </dd>
                {stage.source.frameTime !== undefined && (
                  <>
                    <dt className="text-muted">Frame at</dt>
                    <dd className="tabular-nums">{formatTimestamp(stage.source.frameTime)}</dd>
                  </>
                )}
              </dl>
              {stage.video && (
                <button
                  type="button"
                  onClick={pickDifferentFrame}
                  className="min-h-11 cursor-pointer rounded-full border border-line-strong bg-surface px-4 font-medium text-body hover:border-ink"
                >
                  Pick a different frame
                </button>
              )}
            </aside>
          </div>
        )}
      </main>

      <footer className="border-t border-line bg-surface px-6 py-3">
        <BackendStatus />
      </footer>
    </div>
  )
}

/** A text description of the picture, for screen readers. */
function describe(source: SourceImage): string {
  if (source.frameTime === undefined) return `Uploaded image ${source.file.name}`
  return `Frame at ${formatTimestamp(source.frameTime)} from ${source.file.name}`
}
