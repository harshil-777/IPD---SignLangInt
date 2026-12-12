import { lazy, Suspense } from 'react'
import type { AvatarPlayerProps } from '@/signflow/components/avatar/AvatarPlayer'

const Player = lazy(async () => ({
  default: (await import('@/signflow/components/avatar/AvatarPlayer')).AvatarPlayer,
}))

export function AvatarPlayer(props: AvatarPlayerProps) {
  return (
    <Suspense fallback={<p role="status" className="p-4">Loading signing avatar?</p>}>
      <Player {...props} />
    </Suspense>
  )
}
