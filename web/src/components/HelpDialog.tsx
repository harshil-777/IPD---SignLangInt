import { X } from 'lucide-react'
import { useEffect } from 'react'

export function HelpDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border-2 border-ink bg-paper p-6 text-ink">
        <div className="flex items-center justify-between gap-4 border-b-2 border-ink/10 pb-3">
          <h2 id="help-dialog-title" className="font-bold text-[24px]">
            How to use SLI
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close help"
            className="min-h-14 min-w-14 inline-flex items-center justify-center rounded-lg border-2 border-ink bg-paper text-ink hover:bg-desk"
          >
            <X className="h-6 w-6" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-[18px]">
          <p>
            <strong>Turn-based conversation:</strong> The microphone and the camera sign recogniser never run at the same time. Use the switch button above the live view to change turns.
          </p>
          <p>
            <strong>Speaker:</strong> Hold <em>Hold to speak</em> while talking, or type in the message box and press <em>Sign it</em>. Quick phrases send common replies immediately.
          </p>
          <p>
            <strong>Signer:</strong> Sign in front of the camera or type anytime. Use <em>Send</em> to deliver your sentence, <em>Delete last</em> to undo, or <em>I don&apos;t understand</em> / <em>Please type it</em> during the speaker&apos;s turn.
          </p>
          <p>
            <strong>Messages</strong> shows the conversation in order. Select the expand button to read the latest message in large type. A draft is visible while signing and enters history only when sent.
          </p>
          <p className="rounded-lg border-2 border-alert/40 bg-desk p-3 font-semibold text-ink">
            Notice: Automated sign translation can make mistakes and does not replace a qualified human interpreter for medical, legal, or other serious matters.
          </p>
        </div>
      </div>
    </div>
  )
}
