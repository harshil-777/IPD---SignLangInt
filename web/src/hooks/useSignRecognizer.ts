import {
  FilesetResolver,
  HandLandmarker,
  type HandLandmarkerResult,
} from '@mediapipe/tasks-vision'
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type {
  SessionCommandMessage,
  SessionFrameMessage,
  SessionStateMessage,
} from '@/types/api'
import type { UiStateKind } from '@/types/conversation'
import { buildSessionWsUrl, extractRightLeftHands } from '@/utils/handLandmarks'

export type CameraLifecycleStatus =
  | 'idle'
  | 'starting'
  | 'ready'
  | 'permission_denied'
  | 'unavailable'

export type WsConnectionStatus = 'idle' | 'connecting' | 'open' | 'disconnected'

export type HandTrackingStatus = 'idle' | 'no_hands' | 'hands_cut_off' | 'tracking'

export interface UseSignRecognizerOptions {
  enabled: boolean
  videoRef: RefObject<HTMLVideoElement | null>
  canvasRef: RefObject<HTMLCanvasElement | null>
  wsUrl?: string
  onStateMessage?: (state: SessionStateMessage) => void
  onUiIssue?: (issue: UiStateKind | null, detail?: string) => void
}

export interface UseSignRecognizerResult {
  cameraStatus: CameraLifecycleStatus
  wsStatus: WsConnectionStatus
  handStatus: HandTrackingStatus
  sessionState: SessionStateMessage | null
  sendCommand: (command: SessionCommandMessage['command']) => void
}

const MAX_BUFFERED_BYTES = 4096
const NO_HANDS_FRAME_THRESHOLD = 15
const LOW_CONF_FRAME_THRESHOLD = 6

function drawMirroredFrameWithLandmarks(
  ctx: CanvasRenderingContext2D,
  source: HTMLCanvasElement,
  result: HandLandmarkerResult | null,
) {
  const { width, height } = ctx.canvas
  ctx.clearRect(0, 0, width, height)
  ctx.drawImage(source, 0, 0, width, height)

  if (!result?.landmarks?.length) return

  ctx.save()
  ctx.lineWidth = 2.5
  ctx.strokeStyle = '#0F766E'
  ctx.fillStyle = '#FAFAFA'

  for (const handLandmarks of result.landmarks) {
    for (const conn of HandLandmarker.HAND_CONNECTIONS) {
      const a = handLandmarks[conn.start]
      const b = handLandmarks[conn.end]
      if (!a || !b) continue
      ctx.beginPath()
      ctx.moveTo(a.x * width, a.y * height)
      ctx.lineTo(b.x * width, b.y * height)
      ctx.stroke()
    }

    for (const lm of handLandmarks) {
      ctx.beginPath()
      ctx.arc(lm.x * width, lm.y * height, 3.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
  }
  ctx.restore()
}

export function useSignRecognizer({
  enabled,
  videoRef,
  canvasRef,
  wsUrl,
  onStateMessage,
  onUiIssue,
}: UseSignRecognizerOptions): UseSignRecognizerResult {
  const [cameraStatus, setCameraStatus] = useState<CameraLifecycleStatus>('idle')
  const [wsStatus, setWsStatus] = useState<WsConnectionStatus>('idle')
  const [handStatus, setHandStatus] = useState<HandTrackingStatus>('idle')
  const [sessionState, setSessionState] = useState<SessionStateMessage | null>(null)

  const wsRef = useRef<WebSocket | null>(null)
  const seqRef = useRef(0)
  const onStateMessageRef = useRef(onStateMessage)
  const onUiIssueRef = useRef(onUiIssue)
  onStateMessageRef.current = onStateMessage
  onUiIssueRef.current = onUiIssue

  const sendCommand = useCallback((command: SessionCommandMessage['command']) => {
    const ws = wsRef.current
    if (ws && ws.readyState === WebSocket.OPEN) {
      const msg: SessionCommandMessage = { type: 'command', command }
      ws.send(JSON.stringify(msg))
    }
  }, [])

  useEffect(() => {
    if (!enabled) {
      setCameraStatus('idle')
      setWsStatus('idle')
      setHandStatus('idle')
      return
    }

    let cancelled = false
    let cancelFrame: (() => void) | undefined
    let reconnectTimer: number | null = null
    let stream: MediaStream | null = null
    let landmarker: HandLandmarker | null = null
    let lastTimestampMs = 0
    let noHandsFrames = 0
    let lowConfFrames = 0
    let currentCamStatus: CameraLifecycleStatus = 'starting'
    let currentWsStatus: WsConnectionStatus = 'connecting'
    let currentHandStatus: HandTrackingStatus = 'idle'
    let offscreen: HTMLCanvasElement | null = null
    let offCtx: CanvasRenderingContext2D | null = null

    const syncUiIssue = (latestState: SessionStateMessage | null) => {
      const cb = onUiIssueRef.current
      if (!cb) return
      if (currentCamStatus === 'permission_denied') {
        cb('permission_denied', 'Allow camera access or use the typing box below.')
        return
      }
      if (currentCamStatus === 'unavailable') {
        cb('permission_denied', 'Camera unavailable — check your connection or type below.')
        return
      }
      if (currentWsStatus === 'disconnected') {
        cb('disconnected', 'Sign detector connection lost; retrying...')
        return
      }
      if (currentHandStatus === 'hands_cut_off') {
        cb('hands_cut_off')
        return
      }
      if (currentHandStatus === 'no_hands') {
        cb('no_hands')
        return
      }
      if (
        currentHandStatus === 'tracking' &&
        latestState &&
        latestState.buffer_len >= 30 &&
        !latestState.stabilized &&
        latestState.confidence > 0 &&
        latestState.confidence < 0.5 &&
        lowConfFrames >= LOW_CONF_FRAME_THRESHOLD
      ) {
        cb('low_confidence')
        return
      }
      cb(null)
    }

    const connectWs = () => {
      if (cancelled) return
      currentWsStatus = 'connecting'
      setWsStatus('connecting')

      let ws: WebSocket
      try {
        ws = new WebSocket(wsUrl ?? buildSessionWsUrl())
      } catch {
        currentWsStatus = 'disconnected'
        setWsStatus('disconnected')
        syncUiIssue(null)
        return
      }

      wsRef.current = ws

      ws.onopen = () => {
        if (cancelled) {
          ws.close()
          return
        }
        currentWsStatus = 'open'
        setWsStatus('open')
        syncUiIssue(null)
      }

      ws.onmessage = (event) => {
        if (cancelled) return
        try {
          const parsed = JSON.parse(String(event.data)) as SessionStateMessage
          if (parsed.type === 'state') {
            setSessionState(parsed)
            onStateMessageRef.current?.(parsed)
            if (
              parsed.buffer_len >= 30 &&
              !parsed.stabilized &&
              parsed.confidence > 0 &&
              parsed.confidence < 0.5
            ) {
              lowConfFrames += 1
            } else {
              lowConfFrames = 0
            }
            syncUiIssue(parsed)
          }
        } catch {
          // Ignore malformed server payload
        }
      }

      ws.onclose = () => {
        if (wsRef.current === ws) {
          wsRef.current = null
        }
        if (cancelled) return
        currentWsStatus = 'disconnected'
        setWsStatus('disconnected')
        syncUiIssue(null)
        reconnectTimer = window.setTimeout(() => {
          connectWs()
        }, 1500)
      }

      ws.onerror = () => {
        // onclose handles state transition and retry
      }
    }

    const startPipeline = async () => {
      setCameraStatus('starting')

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        currentCamStatus = 'unavailable'
        setCameraStatus('unavailable')
        syncUiIssue(null)
        return
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
          audio: false,
        })
      } catch (err) {
        if (cancelled) return
        const name = err instanceof DOMException ? err.name : ''
        currentCamStatus =
          name === 'NotAllowedError' || name === 'PermissionDeniedError'
            ? 'permission_denied'
            : 'unavailable'
        setCameraStatus(currentCamStatus)
        syncUiIssue(null)
        return
      }

      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }

      connectWs()

      const videoEl = videoRef.current
      if (!videoEl) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      videoEl.srcObject = stream
      try {
        await videoEl.play()
      } catch {
        // Autoplay restriction shouldn't apply to muted inline video; continue when metadata arrives
      }

      try {
        const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm')
        try {
          landmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: '/mediapipe/hand_landmarker.task',
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            numHands: 2,
          })
        } catch {
          landmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: '/mediapipe/hand_landmarker.task',
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            numHands: 2,
          })
        }
      } catch {
        if (cancelled) return
        currentCamStatus = 'unavailable'
        setCameraStatus('unavailable')
        syncUiIssue(null)
        return
      }

      if (cancelled) {
        landmarker.close()
        return
      }

      currentCamStatus = 'ready'
      setCameraStatus('ready')
      syncUiIssue(null)

      offscreen = document.createElement('canvas')
      offscreen.width = 640
      offscreen.height = 480
      offCtx = offscreen.getContext('2d')

      // Run detection once per camera frame, even on high-refresh displays.
      let frameId: number
      const hasVideoFrames = typeof videoEl.requestVideoFrameCallback === 'function'
      const scheduleFrame = () => {
        frameId = hasVideoFrames
          ? videoEl.requestVideoFrameCallback(step)
          : window.requestAnimationFrame(step)
      }
      cancelFrame = () => {
        if (hasVideoFrames) videoEl.cancelVideoFrameCallback(frameId)
        else window.cancelAnimationFrame(frameId)
      }

      const step = () => {
        if (cancelled) return
        scheduleFrame()

        if (!videoEl || videoEl.readyState < 2 || !offscreen || !offCtx || !landmarker) return

        const vw = videoEl.videoWidth || 640
        const vh = videoEl.videoHeight || 480
        if (offscreen.width !== vw || offscreen.height !== vh) {
          offscreen.width = vw
          offscreen.height = vh
        }

        // Mirror horizontally to match OpenCV cv2.flip(frame, 1) in app/live_interpreter.py
        offCtx.save()
        offCtx.translate(vw, 0)
        offCtx.scale(-1, 1)
        offCtx.drawImage(videoEl, 0, 0, vw, vh)
        offCtx.restore()

        const nowMs = performance.now()
        const monotonicTs = Math.max(Math.round(nowMs), lastTimestampMs + 1)
        lastTimestampMs = monotonicTs

        let result: HandLandmarkerResult | null = null
        try {
          result = landmarker.detectForVideo(offscreen, monotonicTs)
        } catch {
          result = null
        }

        const displayCanvas = canvasRef.current
        if (displayCanvas) {
          if (displayCanvas.width !== vw || displayCanvas.height !== vh) {
            displayCanvas.width = vw
            displayCanvas.height = vh
          }
          const displayCtx = displayCanvas.getContext('2d')
          if (displayCtx) {
            drawMirroredFrameWithLandmarks(displayCtx, offscreen, result)
          }
        }

        if (!result) return

        const hands = extractRightLeftHands(result)
        let nextHandStatus: HandTrackingStatus = currentHandStatus
        if (!hands.hasHands) {
          noHandsFrames += 1
          if (noHandsFrames >= NO_HANDS_FRAME_THRESHOLD) {
            nextHandStatus = 'no_hands'
          }
        } else {
          noHandsFrames = 0
          nextHandStatus = hands.cutOff ? 'hands_cut_off' : 'tracking'
        }

        if (nextHandStatus !== currentHandStatus) {
          currentHandStatus = nextHandStatus
          setHandStatus(nextHandStatus)
          syncUiIssue(null)
        }

        const ws = wsRef.current
        if (ws && ws.readyState === WebSocket.OPEN && ws.bufferedAmount < MAX_BUFFERED_BYTES) {
          seqRef.current += 1
          const payload: SessionFrameMessage = {
            type: 'frame',
            seq: seqRef.current,
            timestamp_ms: monotonicTs,
            right: hands.right,
            left: hands.left,
          }
          ws.send(JSON.stringify(payload))
        }
      }

      scheduleFrame()
    }

    void startPipeline()

    return () => {
      cancelled = true
      cancelFrame?.()
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer)

      const ws = wsRef.current
      wsRef.current = null
      if (ws) {
        if (ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: 'command', command: 'reset' }))
          } catch {
            // ignore send errors on teardown
          }
        }
        ws.close()
      }

      if (landmarker) {
        try {
          landmarker.close()
        } catch {
          // ignore close errors
        }
      }

      if (stream) {
        stream.getTracks().forEach((track) => track.stop())
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null
      }
    }
  }, [enabled, wsUrl, videoRef, canvasRef])

  return {
    cameraStatus,
    wsStatus,
    handStatus,
    sessionState,
    sendCommand,
  }
}
