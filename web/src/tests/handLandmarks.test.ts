import type { HandLandmarkerResult } from '@mediapipe/tasks-vision'
import { describe, expect, it } from 'vitest'
import { extractRightLeftHands } from '@/utils/handLandmarks'

function makeHand(baseX: number, baseY: number) {
  return Array.from({ length: 21 }, (_, idx) => ({
    x: baseX + idx * 0.001,
    y: baseY + idx * 0.001,
    z: -0.02 * idx,
    visibility: 1,
  }))
}

describe('extractRightLeftHands', () => {
  it('maps Right and Left hands by categoryName and preserves 21x3 coords', () => {
    const rightHand = makeHand(0.6, 0.5)
    const leftHand = makeHand(0.3, 0.5)

    const result = {
      landmarks: [leftHand, rightHand],
      worldLandmarks: [],
      handednesses: [],
      handedness: [
        [{ score: 0.95, index: 0, categoryName: 'Left', displayName: 'Left' }],
        [{ score: 0.98, index: 1, categoryName: 'Right', displayName: 'Right' }],
      ],
    } as unknown as HandLandmarkerResult

    const extracted = extractRightLeftHands(result)
    expect(extracted.hasHands).toBe(true)
    expect(extracted.cutOff).toBe(false)
    expect(extracted.right).toHaveLength(21)
    expect(extracted.left).toHaveLength(21)
    expect(extracted.right?.[0]).toEqual([rightHand[0].x, rightHand[0].y, rightHand[0].z])
    expect(extracted.left?.[0]).toEqual([leftHand[0].x, leftHand[0].y, leftHand[0].z])
  })

  it('flags hands_cut_off when any landmark touches the frame edge (<0.03 or >0.97)', () => {
    const clipped = makeHand(0.01, 0.5)
    const result = {
      landmarks: [clipped],
      worldLandmarks: [],
      handednesses: [],
      handedness: [
        [{ score: 0.91, index: 0, categoryName: 'Right', displayName: 'Right' }],
      ],
    } as unknown as HandLandmarkerResult

    const extracted = extractRightLeftHands(result)
    expect(extracted.hasHands).toBe(true)
    expect(extracted.cutOff).toBe(true)
    expect(extracted.left).toBeNull()
  })

  it('returns empty state cleanly when no hands are detected', () => {
    const result = {
      landmarks: [],
      worldLandmarks: [],
      handednesses: [],
      handedness: [],
    } as unknown as HandLandmarkerResult

    const extracted = extractRightLeftHands(result)
    expect(extracted.hasHands).toBe(false)
    expect(extracted.cutOff).toBe(false)
    expect(extracted.right).toBeNull()
    expect(extracted.left).toBeNull()
  })
})
