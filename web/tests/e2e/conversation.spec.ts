import { expect, test, type Page } from '@playwright/test'

async function installApiMocks(page: Page) {
  const wsCommands: string[] = []
  let activeWs: { send: (data: string) => void } | null = null

  await page.route('**/api/vocabulary', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        recognisable_signs: ['HELLO', 'PLEASE', 'A', '5'],
        signable_tokens: ['HELLO', 'PLEASE', 'WAIT', 'DOCTOR', 'WHERE', 'I', 'LOVE', 'YOU'],
      }),
    })
  })

  await page.route('**/api/gloss', async (route) => {
    const body = route.request().postDataJSON() as { text?: string; language?: string } | null
    const text = (body?.text ?? '').trim()
    const lower = text.toLowerCase()
    let tokens = ['HELLO']
    if (lower.includes('doctor')) tokens = ['DOCTOR', 'WHERE']
    else if (lower.includes('wait')) tokens = ['HELLO', 'PLEASE', 'WAIT']

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        tokens,
        unsupported_words: [],
        mode: 'online',
        english_text: lower.includes('डॉक्टर') ? 'Where is the doctor?' : text,
      }),
    })
  })

  await page.routeWebSocket('**/api/session', (ws) => {
    activeWs = ws
    ws.onClose(() => {
      if (activeWs === ws) activeWs = null
    })
    ws.onMessage((raw) => {
      try {
        const parsed = JSON.parse(String(raw)) as { type?: string; command?: string }
        if (parsed.type === 'command' && parsed.command) {
          wsCommands.push(parsed.command)
          if (parsed.command === 'delete_last') {
            ws.send(
              JSON.stringify({
                type: 'state',
                prediction: 'HELLO',
                confidence: 0.92,
                stabilized: '',
                sentence: 'HELLO',
                words: ['HELLO'],
                buffer_len: 30,
                status: 'ok',
              }),
            )
          } else if (parsed.command === 'clear' || parsed.command === 'send' || parsed.command === 'reset') {
            ws.send(
              JSON.stringify({
                type: 'state',
                prediction: '...',
                confidence: 0,
                stabilized: '',
                sentence: '',
                words: [],
                buffer_len: 0,
                status: 'ok',
              }),
            )
          }
        }
      } catch {
        // Ignore non-JSON frames
      }
    })
  })

  return {
    wsCommands,
    resetActiveWs: () => {
      activeWs = null
    },
    pushSessionState: (payload: {
      prediction: string
      confidence: number
      stabilized: string
      sentence: string
      words: string[]
      buffer_len?: number
    }) => {
      if (!activeWs) throw new Error('WebSocket /api/session is not open yet')
      activeWs.send(
        JSON.stringify({
          type: 'state',
          buffer_len: payload.buffer_len ?? 30,
          status: 'ok',
          ...payload,
        }),
      )
    },
  }
}

test.describe('Two-way ISL conversation E2E (no real camera/mic/API key)', () => {
  test('Start -> Setup Check (fake camera + avatar) -> Speaker & Signer turns -> History & Review', async ({
    page,
  }) => {
    const mocks = await installApiMocks(page)

    await page.goto('/')
    await expect(page.getByText(/Two-way Indian Sign Language conversation/i)).toBeVisible()

    // Select Hindi language on Start screen
    const hindiRadio = page.getByRole('radio', { name: /Hindi/i })
    await hindiRadio.click()
    await expect(hindiRadio).toBeChecked()

    // Go through Setup Check with fake Chromium camera stream
    await page.getByRole('button', { name: /Continue to setup check/i }).click()
    await expect(page.getByRole('heading', { name: /Setup check/i })).toBeVisible()
    await expect(
      page.getByRole('img', { name: /Mirrored camera view for sign detection/i }).or(
        page.locator('canvas[aria-label="Mirrored camera view for sign detection"]'),
      ),
    ).toBeVisible()

    // Trigger practice avatar playback
    await page.getByRole('button', { name: /Play practice sign/i }).click()
    await expect(page.getByRole('button', { name: /Play again/i })).toBeVisible()

    // Start conversation
    await page.getByRole('button', { name: /Start conversation/i }).click()
    await expect(page.getByText(/Speaker's turn/i)).toBeVisible()

    // Speaker submits text -> gloss & avatar update
    await page.getByPlaceholder('Type a message...').fill('Where is the doctor?')
    await page.getByRole('button', { name: /Sign it/i }).click()
    await expect(page.locator('[aria-label="Sign gloss tokens"]').getByText(/\[DOCTOR\]/)).toBeVisible()
    await expect(page.locator('[aria-label="Sign gloss tokens"]').getByText(/\[WHERE\]/)).toBeVisible()
    await expect(page.getByText('AI gloss')).toBeVisible()

    const caption = page.getByRole('complementary', { name: 'Latest message' })
    await expect(caption).toContainText('Where is the doctor?')

    await page.getByRole('button', { name: 'Enlarge latest message' }).click()
    await expect(page.getByRole('dialog')).toContainText('Where is the doctor?')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)

    // Switch to Signer turn -> live camera + WS session sentence build + Delete last + Send
    mocks.resetActiveWs()
    await page.getByRole('button', { name: /Switch to signer/i }).click()
    await expect(page.getByText(/Signer's turn/i)).toBeVisible()
    await expect(page.locator('canvas[aria-label="Mirrored camera view for sign detection"]')).toBeVisible()

    await expect.poll(() => {
      try {
        mocks.pushSessionState({
          prediction: 'HELLO',
          confidence: 0.94,
          stabilized: 'HELLO',
          sentence: 'HELLO',
          words: ['HELLO'],
        })
        return true
      } catch {
        return false
      }
    }).toBe(true)

    await expect(page.getByText('Sign: HELLO')).toBeVisible()
    await expect(page.locator('section[aria-label="Signer side"]').getByText('HELLO', { exact: true })).toBeVisible()

    // Add second recognized word, delete last via WS command, then send back to Speaker turn
    mocks.pushSessionState({
      prediction: 'PLEASE',
      confidence: 0.9,
      stabilized: 'PLEASE',
      sentence: 'HELLO PLEASE',
      words: ['HELLO', 'PLEASE'],
    })
    await expect(page.getByRole('region', { name: 'Signer side' }).getByText('HELLO PLEASE')).toBeVisible()
    await expect(caption).toContainText('Signer · draft')
    await expect(caption).toContainText('HELLO PLEASE')

    await page.getByRole('button', { name: /Delete last/i }).click()
    await expect.poll(() => mocks.wsCommands.includes('delete_last')).toBe(true)
    await expect(page.locator('section[aria-label="Signer side"]').getByText('HELLO', { exact: true })).toBeVisible()

    await page.getByRole('button', { name: /^Send$/i }).click()
    await expect.poll(() => mocks.wsCommands.includes('send')).toBe(true)
    await expect(page.getByText(/Speaker's turn/i)).toBeVisible()

    await expect(caption).toContainText('Signer')
    await expect(caption).toContainText('HELLO')

    // Verify History recorded both Speaker and Signer turns
    await page.getByRole('button', { name: /History/i }).click()
    await expect(page.getByText(/Conversation history/i)).toBeVisible()
    await expect(page.getByText('Where is the doctor?')).toBeVisible()
    await expect(page.getByText('HELLO')).toBeVisible()
    await page.getByRole('button', { name: /Back to conversation/i }).click()

    // Verify Sign Review tool works
    await page.getByRole('button', { name: /Sign review/i }).click()
    await expect(page.getByText(/Sign review \(Deaf reviewer tool\)/i)).toBeVisible()
  })
})
