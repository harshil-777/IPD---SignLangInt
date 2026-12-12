import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const webRoot = resolve(__dirname, '..')
const repoRoot = resolve(webRoot, '..')

const targetDir = join(webRoot, 'public', 'mediapipe')
const targetWasmDir = join(targetDir, 'wasm')
mkdirSync(targetWasmDir, { recursive: true })

const wasmSrcDir = join(webRoot, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm')
if (existsSync(wasmSrcDir)) {
  for (const name of readdirSync(wasmSrcDir)) {
    copyFileSync(join(wasmSrcDir, name), join(targetWasmDir, name))
  }
}

const taskSrc = join(repoRoot, 'hand_landmarker.task')
if (existsSync(taskSrc)) {
  copyFileSync(taskSrc, join(targetDir, 'hand_landmarker.task'))
}
