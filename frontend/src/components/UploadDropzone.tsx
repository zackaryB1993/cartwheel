import { useRef, useState, type DragEvent } from 'react'
import { formatBytes } from '../lib/format'
import { ACCEPTED_LABEL, ACCEPT_ATTRIBUTE, MAX_UPLOAD_BYTES } from '../lib/uploads'

type Props = {
  onFile: (file: File) => void
  /** True while a chosen file is being decoded. */
  busy?: boolean
}

/** Lets the user pick a file with the button or by dropping it on the box. */
export function UploadDropzone({ onFile, busy = false }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  function handleDrop(event: DragEvent) {
    event.preventDefault()
    setDragging(false)
    const file = event.dataTransfer.files[0]
    if (file) onFile(file)
  }

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault()
        setDragging(true)
      }}
      onDragLeave={(event) => {
        // Moving over a child element also fires this, so only react when the
        // pointer has left the box itself.
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false)
      }}
      onDrop={handleDrop}
      className={`flex flex-col items-center gap-4 rounded-2xl border-2 border-dashed px-6 py-16 text-center transition-colors ${
        dragging ? 'border-brand-bright bg-brand-tint' : 'border-line-strong bg-surface'
      }`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="size-10 text-subtle"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 16V4" />
        <path d="M7 9l5-5 5 5" />
        <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
      </svg>

      <div className="flex flex-col gap-1">
        <p className="text-base font-semibold text-ink">Drop a photo or video here</p>
        <p className="text-muted">
          {ACCEPTED_LABEL}, up to {formatBytes(MAX_UPLOAD_BYTES)}
        </p>
      </div>

      <button
        type="button"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
        className="min-h-11 cursor-pointer rounded-full bg-brand px-6 text-[15px] font-semibold text-white hover:bg-ink disabled:cursor-wait disabled:opacity-60"
      >
        {busy ? 'Opening…' : 'Choose a file'}
      </button>

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT_ATTRIBUTE}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const file = event.target.files?.[0]
          // Clear the input so choosing the same file again still fires.
          event.target.value = ''
          if (file) onFile(file)
        }}
      />
    </div>
  )
}
