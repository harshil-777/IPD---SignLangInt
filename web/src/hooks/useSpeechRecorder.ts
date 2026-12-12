import { useCallback, useRef, useState } from 'react'
import type { TranscribeResponse } from '@/types/api'
import type { SupportedLanguage } from '@/types/conversation'

export type SpeechOutcome =
  | { kind: 'ok'; data: TranscribeResponse }
  | { kind: 'permission_denied'; message: string }
  | { kind: 'no_speech_heard'; message: string }
  | { kind: 'error'; message: string }

export function useSpeechRecorder() {
  const [isRecording, setIsRecording] = useState(false)
  const [isUploading, setIsUploading] = useState(false)

  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const startedAtRef = useRef<number>(0)

  const stopTracks = () => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop()
      }
      streamRef.current = null
    }
  }

  const startRecording = useCallback(async (): Promise<SpeechOutcome | null> => {
    if (isRecording) return null
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return {
        kind: 'permission_denied',
        message: 'Microphone recording is not supported in this browser.',
      }
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      chunksRef.current = []
      const recorder = new MediaRecorder(stream)
      recorderRef.current = recorder
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data)
      }
      startedAtRef.current = performance.now()
      recorder.start()
      setIsRecording(true)
      return null
    } catch (err) {
      stopTracks()
      const msg = err instanceof Error ? err.message : 'Microphone permission denied'
      return { kind: 'permission_denied', message: msg }
    }
  }, [isRecording])

  const stopAndTranscribe = useCallback(
    async (language: SupportedLanguage): Promise<SpeechOutcome> => {
      const recorder = recorderRef.current
      if (!recorder || recorder.state === 'inactive') {
        setIsRecording(false)
        stopTracks()
        return { kind: 'no_speech_heard', message: 'Recording did not start.' }
      }

      const elapsedMs = performance.now() - startedAtRef.current
      const blob = await new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          const mime = recorder.mimeType || 'audio/webm'
          resolve(new Blob(chunksRef.current, { type: mime }))
        }
        recorder.stop()
      })

      setIsRecording(false)
      stopTracks()
      recorderRef.current = null

      if (elapsedMs < 250 || blob.size < 256) {
        return { kind: 'no_speech_heard', message: 'Recording was too short.' }
      }

      setIsUploading(true)
      try {
        const form = new FormData()
        form.append('audio', blob, 'speech.webm')
        form.append('language', language)

        const resp = await fetch('/api/transcribe', {
          method: 'POST',
          body: form,
        })

        if (!resp.ok) {
          const errBody = (await resp.json().catch(() => ({}))) as { detail?: string }
          return {
            kind: 'error',
            message: errBody.detail || `Server returned ${resp.status}`,
          }
        }

        const data = (await resp.json()) as TranscribeResponse
        if (!data.original_text && !data.english_text) {
          return { kind: 'no_speech_heard', message: 'No words recognized.' }
        }
        return { kind: 'ok', data }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Network error'
        return { kind: 'error', message: msg }
      } finally {
        setIsUploading(false)
      }
    },
    [],
  )

  return {
    isRecording,
    isUploading,
    startRecording,
    stopAndTranscribe,
  }
}
