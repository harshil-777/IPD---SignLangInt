import { ArrowLeft, CheckCircle2, Download, HelpCircle, Play, XCircle } from 'lucide-react'
import { useMemo, useState } from 'react'
import { AvatarPlayer } from '@/components/SigningAvatar'
import {
  getAllReviewableSigns,
  type SignReviewEntry,
  type SignReviewStatus,
} from '@/signflow/lib/signReview'

export interface SignReviewScreenProps {
  reviews: Record<string, SignReviewEntry>
  onUpdateReview: (sign: string, status: SignReviewStatus, note?: string) => void
  onBack: () => void
}

export function SignReviewScreen({
  reviews,
  onUpdateReview,
  onBack,
}: SignReviewScreenProps) {
  const allSigns = useMemo(() => getAllReviewableSigns(), [])
  const [filter, setFilter] = useState<'all' | SignReviewStatus>('all')
  const [selectedSign, setSelectedSign] = useState<string>(allSigns[0] ?? 'A')
  const [requestId, setRequestId] = useState(1)
  const [avatarState, setAvatarState] = useState<'loading' | 'ready' | 'signing' | 'paused' | 'error'>('loading')

  const visibleSigns = useMemo(() => {
    if (filter === 'all') return allSigns
    return allSigns.filter((s) => (reviews[s]?.status ?? 'unreviewed') === filter)
  }, [allSigns, filter, reviews])

  const counts = useMemo(() => {
    let approved = 0
    let wrong = 0
    let unclear = 0
    for (const s of allSigns) {
      const st = reviews[s]?.status ?? 'unreviewed'
      if (st === 'approved') approved++
      else if (st === 'wrong') wrong++
      else if (st === 'unclear') unclear++
    }
    return {
      approved,
      wrong,
      unclear,
      unreviewed: allSigns.length - approved - wrong - unclear,
    }
  }, [allSigns, reviews])

  const currentStatus: SignReviewStatus = reviews[selectedSign]?.status ?? 'unreviewed'

  const playSign = (sign: string) => {
    setSelectedSign(sign)
    setRequestId((r) => r + 1)
  }

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(reviews, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'sli-sign-reviews.json'
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="min-h-screen bg-desk text-ink px-4 py-6 sm:px-6">
      <main className="secondary-page mx-auto flex max-w-6xl flex-col gap-5 rounded-xl border border-ink/15 bg-paper p-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/10 pb-4">
          <div>
            <h1 className="font-semibold text-[26px] leading-tight">Sign review (Deaf reviewer tool)</h1>
            <p className="text-[18px] text-ink/80">
              Play each sign with its label and mark it correct, wrong, or unclear.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="min-h-14 inline-flex items-center gap-2 rounded-lg border-2 border-signer bg-paper px-4 font-semibold text-signer hover:bg-desk"
            >
              <Download className="h-5 w-5" aria-hidden="true" />
              <span>Export reviews</span>
            </button>
            <button
              type="button"
              onClick={onBack}
              className="min-h-14 inline-flex items-center gap-2 rounded-lg border-2 border-ink bg-paper px-5 font-semibold text-ink hover:bg-desk"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
              <span>Back</span>
            </button>
          </div>
        </header>

        {/* Summary counts & filter */}
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['all', `All (${allSigns.length})`],
              ['unreviewed', `Unreviewed (${counts.unreviewed})`],
              ['approved', `Approved (${counts.approved})`],
              ['wrong', `Wrong (${counts.wrong})`],
              ['unclear', `Unclear (${counts.unclear})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              aria-pressed={filter === key}
              className={`min-h-14 rounded-lg border-2 px-4 font-semibold ${
                filter === key
                  ? 'border-signer bg-signer text-paper'
                  : 'border-ink/25 bg-desk text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Active sign player */}
          <section className="lg:col-span-6 flex flex-col gap-4 rounded-xl border-2 border-speaker p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-[24px]">
                Label: <span className="text-speaker">{selectedSign}</span>
              </h2>
              <span className="rounded-md border border-ink/15 bg-desk px-3 py-1 font-semibold text-[18px]">
                Status: {currentStatus}
              </span>
            </div>

            <div className="relative h-[320px] w-full overflow-hidden rounded-lg border border-ink/15 bg-desk">
              <AvatarPlayer
                phrase={selectedSign}
                requestId={requestId}
                onStateChange={setAvatarState}
              />
              {avatarState === 'loading' && (
                <div className="absolute inset-0 flex items-center justify-center bg-paper/80 font-semibold">
                  Loading avatar...
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => playSign(selectedSign)}
                className="min-h-14 inline-flex items-center gap-2 rounded-lg border-2 border-ink bg-paper px-4 font-semibold text-ink hover:bg-desk"
              >
                <Play className="h-5 w-5" aria-hidden="true" />
                <span>Play again</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateReview(selectedSign, 'approved')}
                className="min-h-14 inline-flex items-center gap-2 rounded-lg bg-confirm px-5 font-semibold text-paper"
              >
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                <span>Correct</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateReview(selectedSign, 'unclear')}
                className="min-h-14 inline-flex items-center gap-2 rounded-lg border-2 border-speaker bg-paper px-4 font-semibold text-speaker hover:bg-desk"
              >
                <HelpCircle className="h-5 w-5" aria-hidden="true" />
                <span>Unclear</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateReview(selectedSign, 'wrong')}
                className="min-h-14 inline-flex items-center gap-2 rounded-lg bg-alert px-5 font-semibold text-paper"
              >
                <XCircle className="h-5 w-5" aria-hidden="true" />
                <span>Wrong</span>
              </button>
            </div>
          </section>

          {/* Sign picker grid */}
          <section className="lg:col-span-6 flex flex-col gap-3">
            <h2 className="font-semibold text-[20px]">Select a sign to review</h2>
            <div className="max-h-[460px] overflow-y-auto rounded-xl border-2 border-ink/15 bg-desk p-3">
              <div className="flex flex-wrap gap-2">
                {visibleSigns.map((sign) => {
                  const st = reviews[sign]?.status ?? 'unreviewed'
                  const selected = sign === selectedSign
                  return (
                    <button
                      key={sign}
                      type="button"
                      onClick={() => playSign(sign)}
                      className={`min-h-14 rounded-lg border-2 px-3 font-semibold ${
                        selected
                          ? 'border-speaker bg-speaker text-paper'
                          : st === 'approved'
                            ? 'border-confirm bg-paper text-confirm'
                            : st === 'wrong'
                              ? 'border-alert bg-paper text-alert'
                              : 'border-ink/25 bg-paper text-ink'
                      }`}
                    >
                      {sign}
                    </button>
                  )
                })}
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}
