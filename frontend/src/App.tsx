import { BackendStatus } from './components/BackendStatus'
import { Stepper } from './components/Stepper'

export default function App() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex flex-wrap items-center gap-x-8 gap-y-4 border-b border-line bg-surface px-6 py-3.5">
        <span className="font-heading text-[17px] text-ink">Person Select</span>
        <Stepper current="upload" />
      </header>

      <main className="flex flex-1 flex-col gap-3 p-6">
        <h1 className="font-heading text-[22px] text-ink">Choose a photo or video</h1>
        <div className="rounded-2xl border border-line bg-surface p-10 text-center text-muted">
          The upload area goes here in the next step.
        </div>
      </main>

      <footer className="border-t border-line bg-surface px-6 py-3">
        <BackendStatus />
      </footer>
    </div>
  )
}
