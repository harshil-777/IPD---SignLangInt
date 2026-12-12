import { Camera, CameraOff, Hand, Loader2, WifiOff } from 'lucide-react'
import type { RefObject } from 'react'
import type {
  CameraLifecycleStatus,
  HandTrackingStatus,
  WsConnectionStatus,
} from '@/hooks/useSignRecognizer'

export interface CameraSignStageProps {
  active: boolean
  consentCamera: boolean
  isPaused?: boolean
  videoRef: RefObject<HTMLVideoElement | null>
  canvasRef: RefObject<HTMLCanvasElement | null>
  cameraStatus: CameraLifecycleStatus
  wsStatus: WsConnectionStatus
  handStatus: HandTrackingStatus
  detectedLabel?: string
}

export function CameraSignStage({
  active,
  consentCamera,
  isPaused = false,
  videoRef,
  canvasRef,
  cameraStatus,
  wsStatus,
  handStatus,
  detectedLabel,
}: CameraSignStageProps) {
  if (!consentCamera) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-desk px-4 text-center text-ink">
        <CameraOff className="h-7 w-7 text-ink/70" aria-hidden="true" />
        <p className="font-semibold text-[18px]">Camera off — type below instead</p>
      </div>
    )
  }

  if (isPaused) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-desk px-4 text-center text-ink">
        <CameraOff className="h-7 w-7 text-ink/70" aria-hidden="true" />
        <p className="font-semibold text-[18px]">Camera paused</p>
      </div>
    )
  }

  if (!active) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-desk px-4 text-center text-ink/80">
        <Camera className="h-7 w-7 text-ink/70" aria-hidden="true" />
        <p className="font-semibold text-[18px]">Camera on standby until Signer&apos;s turn</p>
      </div>
    )
  }

  if (cameraStatus === 'permission_denied' || cameraStatus === 'unavailable') {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-desk px-4 text-center text-ink">
        <CameraOff className="h-7 w-7 text-alert" aria-hidden="true" />
        <p className="font-semibold text-[18px] text-alert">
          {cameraStatus === 'permission_denied'
            ? 'Camera access blocked'
            : 'Camera unavailable'}
        </p>
        <p className="text-[16px] text-ink/80">Allow camera permission or type below.</p>
      </div>
    )
  }

  let framingNote = 'Place both hands in frame'
  if (handStatus === 'no_hands') framingNote = 'No hands seen'
  else if (handStatus === 'hands_cut_off') framingNote = 'Keep wrists inside frame'
  else if (handStatus === 'tracking') {
    framingNote = detectedLabel ? `Detected: ${detectedLabel}` : 'Hands detected'
  }

  return (
    <div className="relative flex h-full w-full items-center justify-center bg-ink">
      <video ref={videoRef} playsInline muted className="sr-only" />
      <canvas
        ref={canvasRef}
        aria-label="Mirrored camera view for sign detection"
        className="h-full w-full object-contain"
      />

      {cameraStatus === 'starting' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-desk/95 px-4 text-center text-ink">
          <Loader2 className="h-7 w-7 animate-spin text-signer" aria-hidden="true" />
          <p className="font-semibold text-[18px]">Starting camera and sign detector...</p>
        </div>
      )}

      {cameraStatus === 'ready' && (
        <div className="pointer-events-none absolute inset-x-2 bottom-2 flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[16px] font-semibold ${
              handStatus === 'hands_cut_off' || handStatus === 'no_hands'
                ? 'bg-alert text-paper'
                : 'bg-paper/95 text-ink border border-ink/20'
            }`}
          >
            <Hand className="h-4 w-4" aria-hidden="true" />
            <span>{framingNote}</span>
          </span>

          {wsStatus === 'disconnected' && (
            <span className="inline-flex items-center gap-1.5 rounded-md bg-alert px-2.5 py-1 text-[16px] font-semibold text-paper">
              <WifiOff className="h-4 w-4" aria-hidden="true" />
              <span>Reconnecting...</span>
            </span>
          )}
        </div>
      )}
    </div>
  )
}
