import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import * as words from './animations/words'
import * as alphabets from './animations/alphabets'
import { DIGITS } from './animations/digits'
import { defaultPose } from './animations/defaultPose'
import { textToGloss } from './textToGloss'
import { createFaceLayer } from './humanLayer'
import { isDigitToken, looksPreTranslated } from '../../lib/islVocabulary'

export type SignInstruction = [string, 'rotation', 'x' | 'y' | 'z', number, '+' | '-']

export type TokenMeta = {
  tokenIndex: number
  token: string
  isFingerspelling: boolean
  isDigit?: boolean
  letter?: string
}

export type TaggedInstructionFrame = SignInstruction[] & {
  _meta?: TokenMeta
}

export type AvatarModelType = 'turquoise' | 'human' | 'default'

export type ModelNotice = {
  type: 'info' | 'warning' | 'success'
  message: string
}

export type SignRuntime = {
  animations: TaggedInstructionFrame[]
  characters: string[]
  pending: boolean
  model?: AvatarModelType
  avatar?: THREE.Object3D
  animate?: () => void
}

type BoneUserData = {
  restQuaternion?: THREE.Quaternion
  gestureRestQuaternion?: THREE.Quaternion
  restPosition?: THREE.Vector3
  restScale?: THREE.Vector3
  delta?: { x: number; y: number; z: number }
}

export type SignProgress = {
  currentSignIndex: number
  currentToken: string
  totalTokens: number
  tokens: string[]
  isFingerspelling: boolean
  isDigit?: boolean
  letter?: string
}

export type AvatarPlayerProps = {
  phrase: string
  requestId: number
  model?: AvatarModelType
  appendToQueue?: boolean
  stopId?: number
  resetId?: number
  replayId?: number
  isPaused?: boolean
  speed?: number
  onlyPlayApproved?: boolean
  approvedSigns?: ReadonlySet<string>
  onStateChange: (state: 'loading' | 'ready' | 'signing' | 'paused' | 'error') => void
  onProgress?: (progress: SignProgress) => void
  onModelNotice?: (notice: ModelNotice | null) => void
}

const wordAnimations = words as unknown as Record<string, (runtime: SignRuntime) => void>
const alphabetAnimations = alphabets as unknown as Record<string, (runtime: SignRuntime) => void>
const digitAnimations = DIGITS as unknown as Record<string, (runtime: SignRuntime) => void>

export function AvatarPlayer({
  phrase,
  requestId,
  model = 'turquoise',
  appendToQueue = false,
  stopId = 0,
  resetId = 0,
  replayId = 0,
  isPaused = false,
  speed = 1,
  onlyPlayApproved = false,
  approvedSigns,
  onStateChange,
  onProgress,
  onModelNotice,
}: AvatarPlayerProps) {
  const mountRef = useRef<HTMLDivElement>(null)
  const runtimeRef = useRef<SignRuntime>({ animations: [], characters: [], pending: true })
  const readyRef = useRef(false)
  const pendingPhraseRef = useRef<{ phrase: string; requestId: number } | null>(null)
  const appendToQueueRef = useRef(appendToQueue)
  const speedRef = useRef(speed)
  const isPausedRef = useRef(isPaused)
  const onlyPlayApprovedRef = useRef(onlyPlayApproved)
  const approvedSignsRef = useRef(approvedSigns)
  const onProgressRef = useRef(onProgress)
  const onStateChangeRef = useRef(onStateChange)
  const onModelNoticeRef = useRef(onModelNotice)
  const activeTokensRef = useRef<string[]>([])
  const lastReportedTokenIndexRef = useRef<number>(-1)

  useEffect(() => {
    appendToQueueRef.current = appendToQueue
  }, [appendToQueue])

  useEffect(() => {
    speedRef.current = speed
  }, [speed])

  useEffect(() => {
    onlyPlayApprovedRef.current = onlyPlayApproved
    approvedSignsRef.current = approvedSigns
  }, [onlyPlayApproved, approvedSigns])

  useEffect(() => {
    onModelNoticeRef.current = onModelNotice
  }, [onModelNotice])

  useEffect(() => {
    isPausedRef.current = isPaused
    if (readyRef.current && runtimeRef.current.animations.length > 0) {
      onStateChangeRef.current(isPaused ? 'paused' : 'signing')
    }
  }, [isPaused])

  useEffect(() => {
    onProgressRef.current = onProgress
  }, [onProgress])

  useEffect(() => {
    onStateChangeRef.current = onStateChange
  }, [onStateChange])

  // Process incoming phrase request
  useEffect(() => {
    if (!requestId) return
    const next = { phrase, requestId }
    if (!readyRef.current) {
      pendingPhraseRef.current = next
      onStateChangeRef.current('loading')
      return
    }
    lastReportedTokenIndexRef.current = -1
    enqueuePhrase(
      next.phrase,
      runtimeRef.current,
      appendToQueue,
      activeTokensRef,
      onlyPlayApprovedRef.current,
      approvedSignsRef.current,
    )
    onStateChangeRef.current(runtimeRef.current.animations.length > 0 ? 'signing' : 'ready')
  }, [phrase, requestId, appendToQueue])

  // Replay request
  useEffect(() => {
    if (!replayId || !readyRef.current) return
    const textToReplay =
      activeTokensRef.current.length > 0 ? activeTokensRef.current.join(' ') : phrase
    if (!textToReplay) return
    lastReportedTokenIndexRef.current = -1
    enqueuePhrase(
      textToReplay,
      runtimeRef.current,
      false,
      activeTokensRef,
      onlyPlayApprovedRef.current,
      approvedSignsRef.current,
    )
    onStateChangeRef.current(runtimeRef.current.animations.length > 0 ? 'signing' : 'ready')
  }, [replayId, phrase])

  // Stop request
  useEffect(() => {
    if (!stopId) return
    pendingPhraseRef.current = null
    runtimeRef.current.animations = []
    lastReportedTokenIndexRef.current = -1
    if (readyRef.current && runtimeRef.current.avatar) {
      resetAvatar(runtimeRef.current, model)
    }
    onStateChangeRef.current('ready')
    onProgressRef.current?.({
      currentSignIndex: -1,
      currentToken: '',
      totalTokens: activeTokensRef.current.length,
      tokens: activeTokensRef.current,
      isFingerspelling: false,
    })
  }, [stopId, model])

  // Reset request
  useEffect(() => {
    if (!resetId || !readyRef.current) return
    pendingPhraseRef.current = null
    runtimeRef.current.animations = []
    lastReportedTokenIndexRef.current = -1
    resetAvatar(runtimeRef.current, model)
    onStateChangeRef.current('ready')
    onProgressRef.current?.({
      currentSignIndex: -1,
      currentToken: '',
      totalTokens: 0,
      tokens: [],
      isFingerspelling: false,
    })
  }, [resetId, model])

  // Three.js Mount & Render Loop
  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return

    const runtime = runtimeRef.current
    runtime.animations = []
    runtime.characters = []
    runtime.pending = true
    runtime.avatar = undefined
    runtime.model = model
    readyRef.current = false
    lastReportedTokenIndexRef.current = -1

    pendingPhraseRef.current = requestId ? { phrase, requestId } : null
    onStateChangeRef.current('loading')

    const scene = new THREE.Scene()
    // Plain, high-contrast desk backdrop (#E9EDF2) per Phase 2 tokens
    scene.background = new THREE.Color('#E9EDF2')

    // Centered perspective camera framed so raised hands never crop
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 1000)
    camera.position.set(0, 0.55, 3.05)

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      })
    } catch (err) {
      console.error('[AvatarPlayer] WebGL initialization failed:', err)
      onStateChangeRef.current('error')
      return
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.outputColorSpace = THREE.SRGBColorSpace
    mount.appendChild(renderer.domElement)

    // Neutral high-contrast studio lighting matching Phase 2 tokens (no colored rim tint)
    const hemiLight = new THREE.HemisphereLight('#FFFFFF', '#CBD5E1', 1.45)
    scene.add(hemiLight)

    const keyLight = new THREE.DirectionalLight('#FFFFFF', 2.0)
    keyLight.position.set(2.5, 4.5, 3.5)
    keyLight.castShadow = true
    keyLight.shadow.mapSize.width = 1024
    keyLight.shadow.mapSize.height = 1024
    keyLight.shadow.bias = -0.0001
    scene.add(keyLight)

    const fillLight = new THREE.DirectionalLight('#FFFFFF', 1.1)
    fillLight.position.set(-2.5, 2.0, 2.5)
    scene.add(fillLight)

    const shadowGeo = new THREE.PlaneGeometry(8, 8)
    const shadowMat = new THREE.ShadowMaterial({ opacity: 0.12 })
    const floor = new THREE.Mesh(shadowGeo, shadowMat)
    floor.rotation.x = -Math.PI / 2
    floor.position.y = -0.85
    floor.receiveShadow = true
    scene.add(floor)

    const resize = () => {
      const { width, height } = mount.getBoundingClientRect()
      if (!width || !height) return
      const aspect = width / height
      camera.aspect = aspect
      // Pull camera back slightly on narrower containers so hands never clip horizontally
      camera.position.z = aspect < 1.25 ? Math.max(3.05, 3.65 / Math.max(aspect, 0.72)) : 3.05
      camera.updateProjectionMatrix()
      renderer.setSize(width, height, false)
    }
    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(mount)
    resize()

    let disposed = false
    const loader = new GLTFLoader()

    loader.load(
      '/models/ybot.glb',
      (gltf) => {
        if (disposed) return
        const avatar = gltf.scene
        avatar.traverse((child) => {
          child.castShadow = true
          child.receiveShadow = true
          child.frustumCulled = false
        })
        runtime.avatar = avatar
        avatar.position.y = -0.85
        scene.add(avatar)

        if (model === 'turquoise') {
          applyHighContrastTokens(avatar)
          onModelNoticeRef.current?.(null)
        } else if (model === 'human') {
          applyWarmArmorColors(avatar)
          const headBone = getAvatarBone(avatar, 'mixamorig:Head')
          if (headBone) {
            const faceLayer = createFaceLayer()
            faceLayer.scale.set(13.5, 13.5, 13.5)
            faceLayer.position.set(0, 2, 1)
            headBone.add(faceLayer)
          }
          onModelNoticeRef.current?.(null)
        } else {
          onModelNoticeRef.current?.(null)
        }

        captureRestQuaternions(avatar)
        resetAvatar(runtime, model)
        readyRef.current = true

        const queuedRequest = pendingPhraseRef.current
        if (queuedRequest) {
          pendingPhraseRef.current = null
          lastReportedTokenIndexRef.current = -1
          enqueuePhrase(
            queuedRequest.phrase,
            runtime,
            appendToQueueRef.current,
            activeTokensRef,
            onlyPlayApprovedRef.current,
            approvedSignsRef.current,
          )
          onStateChangeRef.current(runtime.animations.length > 0 ? 'signing' : 'ready')
        } else {
          onStateChangeRef.current('ready')
        }
      },
      undefined,
      (err) => {
        if (disposed) return
        console.error('[AvatarPlayer] Failed to load model:', err)
        onStateChangeRef.current('error')
      },
    )

    let animationFrame = 0
    let lastFrameTime = performance.now()
    let nextFrameAt = 0
    let wasSigning = false

    const animate = (now: number) => {
      animationFrame = requestAnimationFrame(animate)

      // Elapsed time delta clamped to avoid huge jumps after tab switch
      const dtSeconds = Math.min(Math.max((now - lastFrameTime) / 1000, 0.001), 0.05)
      lastFrameTime = now

      if (isPausedRef.current) {
        renderer.render(scene, camera)
        return
      }

      const queue = runtime.animations
      if (runtime.avatar && queue.length && now >= nextFrameAt) {
        wasSigning = true
        const frame = queue[0]

        if (frame._meta && frame._meta.tokenIndex !== lastReportedTokenIndexRef.current) {
          lastReportedTokenIndexRef.current = frame._meta.tokenIndex
          onProgressRef.current?.({
            currentSignIndex: frame._meta.tokenIndex,
            currentToken: frame._meta.token,
            totalTokens: activeTokensRef.current.length,
            tokens: activeTokensRef.current,
            isFingerspelling: frame._meta.isFingerspelling,
            isDigit: frame._meta.isDigit,
            letter: frame._meta.letter,
          })
        }

        // Frame-rate independent step (~3.0 rad/s at speed 1, equivalent to 0.05 rad/frame @ 60Hz)
        const step = 3.0 * dtSeconds * speedRef.current

        for (let index = 0; index < frame.length; ) {
          const [boneName, , axis, target, direction] = frame[index]
          const bone = getAvatarBone(runtime.avatar, boneName)
          if (!bone) {
            frame.splice(index, 1)
            continue
          }

          const userData = bone.userData as BoneUserData
          const delta = userData.delta ?? (userData.delta = { x: 0, y: 0, z: 0 })
          const [resolvedTarget, resolvedDirection] = resolveInstructionForModel(boneName, axis, target, direction, model)
          const value = delta[axis]
          const inProgress = resolvedDirection === '+' ? value < resolvedTarget : value > resolvedTarget

          if (inProgress) {
            delta[axis] =
              resolvedDirection === '+'
                ? Math.min(value + step, resolvedTarget)
                : Math.max(value - step, resolvedTarget)
            const deltaQuaternion = new THREE.Quaternion().setFromEuler(
              new THREE.Euler(delta.x, delta.y, delta.z),
            )
            const gestureRest = userData.gestureRestQuaternion || userData.restQuaternion
            bone.quaternion.copy(gestureRest ? gestureRest.clone().multiply(deltaQuaternion) : deltaQuaternion)
            index += 1
          } else {
            frame.splice(index, 1)
          }
        }

        if (!frame.length) {
          const finishedFrame = queue.shift()
          const isFingerspell = finishedFrame?._meta?.isFingerspelling ?? false
          const baseHold = isFingerspell ? 140 : 170
          nextFrameAt = now + baseHold / speedRef.current
        }
      }

      if (wasSigning && !queue.length) {
        wasSigning = false
        lastReportedTokenIndexRef.current = -1
        onStateChangeRef.current('ready')
        onProgressRef.current?.({
          currentSignIndex: -1,
          currentToken: '',
          totalTokens: activeTokensRef.current.length,
          tokens: activeTokensRef.current,
          isFingerspelling: false,
        })
      }

      renderer.render(scene, camera)
    }

    animationFrame = requestAnimationFrame(animate)

    return () => {
      disposed = true
      readyRef.current = false
      cancelAnimationFrame(animationFrame)
      resizeObserver.disconnect()
      renderer.dispose()
      mount.replaceChildren()
    }
  }, [model])

  return (
    <div
      ref={mountRef}
      className="h-full w-full"
      aria-label="Interactive 3D Indian Sign Language signing avatar"
      role="img"
    />
  )
}

function applyHighContrastTokens(avatar: THREE.Object3D) {
  // Restyled to Phase 2 visual tokens: ink (#15202B) joints + crisp light armor (#FFFFFF/#CBD5E1) + signer hands (#1F4E9C)
  const paperWhite = new THREE.Color('#FFFFFF')
  const armorSlate = new THREE.Color('#D5DCE6')
  const handHighlight = new THREE.Color('#1F4E9C')
  const jointInk = new THREE.Color('#15202B')

  avatar.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return
    const mesh = child as THREE.Mesh
    const positions = mesh.geometry?.attributes.position
    if (!positions) return

    if (mesh.name === 'Alpha_Surface') {
      const colors = new Float32Array(positions.count * 3)
      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i)
        const y = positions.getY(i)
        const absX = Math.abs(x)
        let color = armorSlate
        if (absX > 0.28 && y < 0.65) {
          color = handHighlight
        } else if (y > 1.52 || (y >= 1.18 && absX <= 0.28)) {
          color = paperWhite
        }
        colors[i * 3] = color.r
        colors[i * 3 + 1] = color.g
        colors[i * 3 + 2] = color.b
      }
      mesh.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
      mesh.material = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.45,
        metalness: 0.08,
      })
    }

    if (mesh.name === 'Alpha_Joints') {
      const colors = new Float32Array(positions.count * 3)
      for (let i = 0; i < positions.count; i++) {
        colors[i * 3] = jointInk.r
        colors[i * 3 + 1] = jointInk.g
        colors[i * 3 + 2] = jointInk.b
      }
      mesh.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
      mesh.material = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.55,
        metalness: 0.2,
      })
    }
  })
}

function applyWarmArmorColors(avatar: THREE.Object3D) {
  const chestCream = new THREE.Color('#e2d3bc')
  const warmBeige = new THREE.Color('#d4bea1')
  const jointCharcoal = new THREE.Color('#15202B')

  avatar.traverse((child) => {
    if (!(child as THREE.Mesh).isMesh) return
    const mesh = child as THREE.Mesh
    const positions = mesh.geometry?.attributes.position
    if (!positions) return

    if (mesh.name === 'Alpha_Surface') {
      const colors = new Float32Array(positions.count * 3)
      for (let index = 0; index < positions.count; index += 1) {
        const y = positions.getY(index)
        const color = y >= 1.18 ? chestCream : warmBeige
        colors[index * 3] = color.r
        colors[index * 3 + 1] = color.g
        colors[index * 3 + 2] = color.b
      }
      mesh.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
      mesh.material = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.63,
        metalness: 0.04,
      })
    }

    if (mesh.name === 'Alpha_Joints') {
      const colors = new Float32Array(positions.count * 3)
      for (let index = 0; index < positions.count; index += 1) {
        colors[index * 3] = jointCharcoal.r
        colors[index * 3 + 1] = jointCharcoal.g
        colors[index * 3 + 2] = jointCharcoal.b
      }
      mesh.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
      mesh.material = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.72,
        metalness: 0.07,
      })
    }
  })
}

function getAvatarBone(avatar: THREE.Object3D, boneName: string): THREE.Object3D | undefined {
  const compact = boneName.replace(/^mixamorig:?/, '')
  const candidates = [boneName, `mixamorig:${compact}`, `mixamorig${compact}`, compact]

  for (const candidate of candidates) {
    const bone = avatar.getObjectByName(candidate)
    if (bone) return bone
  }

  const lowerCandidates = candidates.map((c) => c.toLowerCase())
  let resolved: THREE.Object3D | undefined
  avatar.traverse((child) => {
    if (resolved || child.type !== 'Bone') return
    const normalized = child.name.split('|').pop()?.replace(/^mixamorig:?/, '') || child.name
    if (lowerCandidates.includes(normalized.toLowerCase())) {
      resolved = child
    }
  })
  return resolved
}

function captureRestQuaternions(avatar: THREE.Object3D) {
  avatar.traverse((child) => {
    if (child.type !== 'Bone') return
    const userData = child.userData as BoneUserData
    userData.restQuaternion = child.quaternion.clone()
    userData.gestureRestQuaternion = userData.restQuaternion.clone()
    userData.restPosition = child.position.clone()
    userData.restScale = child.scale.clone()
  })
}

function resetAvatar(runtime: SignRuntime, model: AvatarModelType = 'turquoise') {
  const avatar = runtime.avatar
  if (!avatar) return

  runtime.animations = []
  runtime.characters = []
  avatar.traverse((child) => {
    if (child.type !== 'Bone') return
    const userData = child.userData as BoneUserData
    if (userData.gestureRestQuaternion) child.quaternion.copy(userData.gestureRestQuaternion)
    if (userData.restPosition) child.position.copy(userData.restPosition)
    if (userData.restScale) child.scale.copy(userData.restScale)
    userData.delta = { x: 0, y: 0, z: 0 }
  })

  defaultPose(runtime)
  for (const frame of runtime.animations) {
    for (const [boneName, , axis, target, direction] of frame) {
      const bone = getAvatarBone(avatar, boneName)
      if (!bone) continue
      const userData = bone.userData as BoneUserData
      const delta = userData.delta ?? (userData.delta = { x: 0, y: 0, z: 0 })
      const [resolvedTarget] = resolveInstructionForModel(boneName, axis, target, direction, model)
      delta[axis] = resolvedTarget
      const deltaQuaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(delta.x, delta.y, delta.z))
      const gestureRest = userData.gestureRestQuaternion || userData.restQuaternion
      bone.quaternion.copy(gestureRest ? gestureRest.clone().multiply(deltaQuaternion) : deltaQuaternion)
    }
  }
  runtime.animations = []
  runtime.characters = []
}

function resolveInstructionForModel(
  _boneName: string,
  _axis: 'x' | 'y' | 'z',
  target: number,
  direction: '+' | '-',
  _model: AvatarModelType,
): [number, '+' | '-'] {
  return [target, direction]
}

function enqueuePhrase(
  input: string,
  runtime: SignRuntime,
  append = false,
  activeTokensRef?: { current: string[] },
  onlyPlayApproved = false,
  approvedSigns?: ReadonlySet<string>,
) {
  if (!append) {
    if (runtime.avatar) resetAvatar(runtime, runtime.model ?? 'turquoise')
    runtime.animations = []
  }

  const tokens = looksPreTranslated(input)
    ? input.trim().toUpperCase().split(/\s+/).filter(Boolean)
    : (textToGloss(input) as { tokens: string[] }).tokens

  if (activeTokensRef) {
    activeTokensRef.current = append ? [...activeTokensRef.current, ...tokens] : tokens
  }

  for (let tokenIndex = 0; tokenIndex < tokens.length; tokenIndex++) {
    const token = tokens[tokenIndex]
    const word = token.toUpperCase()
    const isAllowed = !onlyPlayApproved || !approvedSigns || approvedSigns.has(word)

    if (isDigitToken(word)) {
      const digitAnim = digitAnimations[word]
      if (digitAnim && isAllowed) {
        const tempRuntime: SignRuntime = { animations: [], characters: [], pending: true }
        digitAnim(tempRuntime)
        for (const frame of tempRuntime.animations) {
          const tagged: TaggedInstructionFrame = [...frame]
          tagged._meta = {
            tokenIndex,
            token,
            isFingerspelling: false,
            isDigit: true,
          }
          runtime.animations.push(tagged)
        }
      }
      continue
    }

    const wordAnimation = wordAnimations[word]
    if (wordAnimation && isAllowed) {
      const tempRuntime: SignRuntime = { animations: [], characters: [], pending: true }
      wordAnimation(tempRuntime)
      for (const frame of tempRuntime.animations) {
        const tagged: TaggedInstructionFrame = [...frame]
        tagged._meta = {
          tokenIndex,
          token,
          isFingerspelling: false,
        }
        runtime.animations.push(tagged)
      }
      continue
    }

    // Fallback: Fingerspell letter by letter
    for (const letter of word) {
      const letterAnim = alphabetAnimations[letter]
      if (letterAnim) {
        const tempRuntime: SignRuntime = { animations: [], characters: [], pending: true }
        letterAnim(tempRuntime)
        for (const frame of tempRuntime.animations) {
          const tagged: TaggedInstructionFrame = [...frame]
          tagged._meta = {
            tokenIndex,
            token,
            isFingerspelling: true,
            letter,
          }
          runtime.animations.push(tagged)
        }
      }
    }
  }
}
