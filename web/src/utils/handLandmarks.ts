import type { HandLandmarkerResult } from '@mediapipe/tasks-vision'

export interface ExtractedHands {
  right: number[][] | null
  left: number[][] | null
  cutOff: boolean
  hasHands: boolean
}

const EDGE_MARGIN = 0.03

/**
 * Extract 21 (x, y, z) landmarks for Right and Left hands matching
 * sign_language/landmarker.py (extract_frame_features).
 */
export function extractRightLeftHands(result: HandLandmarkerResult): ExtractedHands {
  let right: number[][] | null = null
  let left: number[][] | null = null
  let cutOff = false

  const landmarksList = result.landmarks ?? []
  const handednessList = result.handedness ?? []

  for (let idx = 0; idx < landmarksList.length; idx += 1) {
    const handLandmarks = landmarksList[idx]
    const category = handednessList[idx]?.[0]?.categoryName
    if (!handLandmarks || handLandmarks.length === 0) continue

    const coords: number[][] = new Array(handLandmarks.length)
    for (let j = 0; j < handLandmarks.length; j += 1) {
      const lm = handLandmarks[j]
      coords[j] = [lm.x, lm.y, lm.z]
      if (
        lm.x < EDGE_MARGIN ||
        lm.x > 1 - EDGE_MARGIN ||
        lm.y < EDGE_MARGIN ||
        lm.y > 1 - EDGE_MARGIN
      ) {
        cutOff = true
      }
    }

    if (category === 'Right') {
      right = coords
    } else if (category === 'Left') {
      left = coords
    }
  }

  return {
    right,
    left,
    cutOff,
    hasHands: right !== null || left !== null,
  }
}

export function buildSessionWsUrl(): string {
  if (typeof window === 'undefined') return 'ws://127.0.0.1:8000/api/session'
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}/api/session`
}
