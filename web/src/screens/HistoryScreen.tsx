import { ArrowLeft, Copy, Download, Hand, RotateCcw, Trash2, Volume2 } from 'lucide-react'
import { useState } from 'react'
import type { HistoryEntry } from '@/types/conversation'

export interface HistoryScreenProps {
  entries: HistoryEntry[]
  onBack: () => void
  onReplayEntry: (entry: HistoryEntry) => void
  onDeleteAll: () => void
}

export function HistoryScreen({
  entries,
  onBack,
  onReplayEntry,
  onDeleteAll,
}: HistoryScreenProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(id)
    } catch {
      // Clipboard may be blocked in non-HTTPS contexts
    }
  }

  const handleCopyAll = async () => {
    const formatted = entries
      .map(
        (e) =>
          `[${e.timestamp}] ${e.role === 'speaker' ? 'Speaker' : 'Signer'}: ${e.englishText}`,
      )
      .join('\n')
    await handleCopy(formatted, 'ALL')
  }

  const handleSaveFile = () => {
    const blob = new Blob([JSON.stringify(entries, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `sli-conversation-${new Date().toISOString().slice(0, 10)}.json`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="min-h-screen bg-desk text-ink px-4 py-8 sm:px-6">
      <main className="secondary-page mx-auto flex max-w-4xl flex-col gap-5 rounded-xl border border-ink/15 bg-paper p-6 sm:p-8">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/10 pb-4">
          <div>
            <h1 className="font-semibold text-[26px] leading-tight">Conversation history</h1>
            <p className="text-[18px] text-ink/80">
              Kept in memory only unless you copy or save it.
            </p>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="min-h-14 inline-flex items-center gap-2 rounded-lg border-2 border-ink bg-paper px-5 font-semibold text-ink hover:bg-desk"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            <span>Back to conversation</span>
          </button>
        </header>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleCopyAll}
            disabled={entries.length === 0}
            className="min-h-14 inline-flex items-center gap-2 rounded-lg border-2 border-ink bg-paper px-4 font-semibold text-ink hover:bg-desk disabled:border-ink/25 disabled:bg-desk disabled:text-ink/60"
          >
            <Copy className="h-5 w-5" aria-hidden="true" />
            <span>{copiedId === 'ALL' ? 'Copied all' : 'Copy all'}</span>
          </button>
          <button
            type="button"
            onClick={handleSaveFile}
            disabled={entries.length === 0}
            className="min-h-14 inline-flex items-center gap-2 rounded-lg border-2 border-signer bg-paper px-4 font-semibold text-signer hover:bg-desk disabled:border-ink/25 disabled:bg-desk disabled:text-ink/60"
          >
            <Download className="h-5 w-5" aria-hidden="true" />
            <span>Save to file</span>
          </button>
          <button
            type="button"
            onClick={onDeleteAll}
            disabled={entries.length === 0}
            className="min-h-14 inline-flex items-center gap-2 rounded-lg border-2 border-alert bg-paper px-4 font-semibold text-alert hover:bg-desk disabled:border-ink/25 disabled:bg-desk disabled:text-ink/60"
          >
            <Trash2 className="h-5 w-5" aria-hidden="true" />
            <span>Delete all</span>
          </button>
        </div>

        {entries.length === 0 ? (
          <p className="rounded-lg border-2 border-ink/15 bg-desk p-6 text-[18px] text-ink/80">
            No messages in this conversation yet.
          </p>
        ) : (
          <ol className="flex flex-col gap-3" aria-label="Conversation turns in order">
            {entries.map((entry) => {
              const isSpeaker = entry.role === 'speaker'
              return (
                <li
                  key={entry.id}
                  className={`flex flex-col gap-3 rounded-lg border-2 p-4 ${
                    isSpeaker ? 'border-speaker bg-paper' : 'border-signer bg-paper'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-2 font-semibold text-[18px] ${
                        isSpeaker ? 'text-speaker' : 'text-signer'
                      }`}
                    >
                      {isSpeaker ? (
                        <Volume2 className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <Hand className="h-5 w-5" aria-hidden="true" />
                      )}
                      {isSpeaker ? 'Speaker' : 'Signer'}
                    </span>
                    <span className="text-[16px] text-ink/70">{entry.timestamp}</span>
                  </div>

                  <p className="text-[22px] font-semibold text-ink">{entry.englishText}</p>
                  {entry.originalText && entry.originalText !== entry.englishText && (
                    <p className="text-[18px] text-ink/80" lang="hi">
                      Original: {entry.originalText}
                    </p>
                  )}

                  {entry.glossTokens.length > 0 && (
                    <p className="text-[18px] text-ink/80">
                      Gloss: {entry.glossTokens.map((t) => `[${t}]`).join(' ')}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onReplayEntry(entry)}
                      className="min-h-14 inline-flex items-center gap-2 rounded-lg border-2 border-ink bg-paper px-4 font-semibold text-ink hover:bg-desk"
                    >
                      <RotateCcw className="h-5 w-5" aria-hidden="true" />
                      <span>Replay in sign</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(entry.englishText, entry.id)}
                      className="min-h-14 inline-flex items-center gap-2 rounded-lg border-2 border-ink/30 bg-paper px-4 font-semibold text-ink hover:bg-desk"
                    >
                      <Copy className="h-5 w-5" aria-hidden="true" />
                      <span>{copiedId === entry.id ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </main>
    </div>
  )
}
