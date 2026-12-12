import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const args = process.argv.slice(2)
function argValue(flag, fallback) {
  const idx = args.indexOf(flag)
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : fallback
}

const appUrl = argValue('--app-url', 'http://127.0.0.1:5173')
const wsUrl = argValue('--ws-url', 'ws://127.0.0.1:8000/api/session')
const imagePath = resolve(argValue('--image', '../tests/fixtures/hand_parity.png'))
const imageBase64 = readFileSync(imagePath).toString('base64')
const dataUrl = `data:image/png;base64,${imageBase64}`

const channel = process.platform === 'win32' ? 'chrome' : undefined

const browser = await chromium.launch({
  channel,
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader'],
})

try {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } })
  const page = await context.newPage()
  await page.goto(appUrl, { waitUntil: 'networkidle' })

  // 1. Run @mediapipe/tasks-vision HandLandmarker on horizontally flipped 640x480 image
  const mediaPipeResult = await page.evaluate(async (imgUrl) => {
    const mp = await import('/node_modules/@mediapipe/tasks-vision/vision_bundle.mjs')
    const vision = await mp.FilesetResolver.forVisionTasks('/mediapipe/wasm')
    const landmarker = await mp.HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: '/mediapipe/hand_landmarker.task',
        delegate: 'CPU',
      },
      runningMode: 'IMAGE',
      numHands: 2,
    })

    const img = await new Promise((resolveImg, rejectImg) => {
      const el = new Image()
      el.onload = () => resolveImg(el)
      el.onerror = rejectImg
      el.src = imgUrl
    })

    const canvas = document.createElement('canvas')
    canvas.width = 640
    canvas.height = 480
    const ctx = canvas.getContext('2d')
    ctx.save()
    ctx.translate(640, 0)
    ctx.scale(-1, 1)
    ctx.drawImage(img, 0, 0, 640, 480)
    ctx.restore()

    const result = landmarker.detect(canvas)
    let right = null
    let left = null
    const handedness = []
    for (let i = 0; i < (result.landmarks?.length ?? 0); i += 1) {
      const cat = result.handedness?.[i]?.[0]?.categoryName ?? 'Unknown'
      handedness.push(cat)
      const coords = result.landmarks[i].map((lm) => [lm.x, lm.y, lm.z])
      if (cat === 'Right') right = coords
      else if (cat === 'Left') left = coords
    }
    landmarker.close()
    return { handedness, right, left }
  }, dataUrl)

  // 2. Measure WS /api/session sign-to-text latency (frame 30 -> predicted SessionStateMessage)
  const wsTiming = await page.evaluate(
    async ({ targetWsUrl, hands }) => {
      return await new Promise((resolveWs, rejectWs) => {
        const ws = new WebSocket(targetWsUrl)
        const timeout = setTimeout(() => {
          ws.close()
          rejectWs(new Error('WS parity timing timed out'))
        }, 15000)

        let seq = 0
        let frame30SentAt = 0
        let firstPredAfter30 = null
        let msgCount = 0

        ws.onopen = () => {
          for (let i = 0; i < 45; i += 1) {
            seq += 1
            if (seq === 30) frame30SentAt = performance.now()
            ws.send(
              JSON.stringify({
                type: 'frame',
                seq,
                timestamp_ms: seq * 33,
                right: hands.right,
                left: hands.left,
              }),
            )
          }
        }

        ws.onmessage = (ev) => {
          msgCount += 1
          const msg = JSON.parse(String(ev.data))
          if (msg.buffer_len >= 30 && msg.prediction && msg.prediction !== '...' && !firstPredAfter30) {
            firstPredAfter30 = {
              signToTextMs: Math.round((performance.now() - frame30SentAt) * 100) / 100,
              prediction: msg.prediction,
              confidence: msg.confidence,
              stabilized: msg.stabilized,
              sentence: msg.sentence,
              buffer_len: msg.buffer_len,
            }
          }
          if ((msg.stabilized && msg.sentence) || msgCount >= 45) {
            clearTimeout(timeout)
            ws.close()
            resolveWs({
              ...(firstPredAfter30 ?? {
                signToTextMs: Math.round((performance.now() - frame30SentAt) * 100) / 100,
                prediction: msg.prediction,
                confidence: msg.confidence,
              }),
              stabilizedMs:
                msg.stabilized && msg.sentence
                  ? Math.round((performance.now() - frame30SentAt) * 100) / 100
                  : null,
              finalSentence: msg.sentence,
              framesProcessed: msgCount,
            })
          }
        }

        ws.onerror = (err) => {
          clearTimeout(timeout)
          rejectWs(err)
        }
      })
    },
    { targetWsUrl: wsUrl, hands: { right: mediaPipeResult.right, left: mediaPipeResult.left } },
  )

  // 3. Measure Text/Speech -> Gloss -> Avatar render start latency in live UI
  const consoleLogs = []
  page.on('console', (m) => consoleLogs.push(`${m.type()}: ${m.text()}`))
  page.on('requestfailed', (req) => consoleLogs.push(`REQFAIL: ${req.url()} ${req.failure()?.errorText}`))
  await page.getByRole('button', { name: /Go straight to conversation/i }).click()
  await page.getByPlaceholder('Type a message...').fill('Hello please wait')
  let glossMode = null
  let glossApiMs = null
  let glossStartMs = 0
  page.on('response', async (res) => {
    if (res.url().includes('/api/gloss')) {
      glossApiMs = Math.round(((await page.evaluate(() => performance.now())) - glossStartMs) * 100) / 100
      const body = await res.json().catch(() => null)
      glossMode = body?.mode ?? null
    }
  })
  glossStartMs = await page.evaluate(() => performance.now())
  const startMs = glossStartMs
  await page.getByRole('button', { name: /Sign it/i }).click()
  await page.locator('[aria-label="Sign gloss tokens"]').getByText(/\[HELLO\]/).waitFor({ timeout: 10000 })
  await page.locator('section[aria-label="Speaker side"] canvas').waitFor({ timeout: 10000 })
  const endMs = await page.evaluate(() => performance.now())

  // Warm 2nd utterance measurement
  await page.getByPlaceholder('Type a message...').fill('Where do you live')
  const warmStartMs = await page.evaluate(() => performance.now())
  glossStartMs = warmStartMs
  await page.getByRole('button', { name: /Sign it/i }).click()
  await page.locator('[aria-label="Sign gloss tokens"]').getByText(/\[LIVE\]/).waitFor({ timeout: 10000 })
  const warmEndMs = await page.evaluate(() => performance.now())

  console.log(
    JSON.stringify({
      browserHandedness: mediaPipeResult.handedness,
      hasRight: Boolean(mediaPipeResult.right),
      hasLeft: Boolean(mediaPipeResult.left),
      rightCoords: mediaPipeResult.right,
      leftCoords: mediaPipeResult.left,
      wsTiming,
      glossApiMs,
      glossMode,
      textToAvatarMs: Math.round((endMs - startMs) * 100) / 100,
      warmTextToAvatarMs: Math.round((warmEndMs - warmStartMs) * 100) / 100,
      consoleLogs,
    }),
  )
} finally {
  await browser.close()
}
