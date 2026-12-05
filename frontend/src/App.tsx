import { useState } from 'react'
import { BackendStatus } from './components/BackendStatus'
import { ErrorBanner } from './components/ErrorBanner'
import { SelectStage } from './components/SelectStage'
import { Stepper, type Step } from './components/Stepper'
import { UploadDropzone } from './components/UploadDropzone'
import { VideoFramePicker } from './components/VideoFramePicker'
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
  // Whether the "ready" stage is showing the selection or the result.
  const [readyStep, setReadyStep] = useState<Step>('select')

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
    setReadyStep('select')
    setStage({ kind: 'empty' })
  }

  function pickDifferentFrame() {
    if (stage.kind !== 'ready' || !stage.video) return
    stage.source.bitmap.close()
    setReadyStep('select')
    setStage({ kind: 'picking', video: stage.video, startTime: stage.source.frameTime })
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex flex-wrap items-center gap-x-8 gap-y-4 border-b border-line bg-surface px-6 py-3.5">
        <span className="font-heading text-[17px] text-ink">Person Select</span>
        <div className="flex-1">
          <Stepper current={stage.kind === 'ready' ? readyStep : 'upload'} />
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

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 p-6">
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
          <SelectStage
            source={stage.source}
            onPickDifferentFrame={stage.video ? pickDifferentFrame : undefined}
            onStep={setReadyStep}
          />
        )}
      </main>

      <footer className="border-t border-line bg-surface px-6 py-3">
        <BackendStatus />
      </footer>
    </div>
  )
}
