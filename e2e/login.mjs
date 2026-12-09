// Mở trình duyệt để BẠN đăng nhập một lần; lưu phiên cho các test e2e.
// Chạy: npm run e2e:login   (mật khẩu do bạn tự gõ, script không đọc hay lưu mật khẩu)
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { chromium } from '@playwright/test'

const PORT = 4173
const BASE = `http://localhost:${PORT}/finance-tracker/`
const STATE = 'e2e/.auth/state.json'

async function waitFor(url, ms = 120_000) {
  const until = Date.now() + ms
  while (Date.now() < until) {
    try { if ((await fetch(url)).ok) return } catch { /* chưa sẵn sàng */ }
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error('Không mở được ' + url)
}

// Tắt cả cây tiến trình (trên Windows, kill() chỉ tắt shell, vite preview con vẫn chạy và giữ cổng).
function stop(child) {
  if (!child) return
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
  else child.kill('SIGTERM')
}

console.log('Đang build và chạy bản xem trước...')
const server = spawn('npm run build && npx vite preview --port ' + PORT + ' --strictPort', { shell: true, stdio: 'ignore' })
await waitFor(BASE)

const browser = await chromium.launch({ channel: 'msedge', headless: false })
const context = await browser.newContext()
const page = await context.newPage()
await page.goto(BASE + 'login')
console.log('Hãy đăng nhập trong cửa sổ trình duyệt vừa mở (tối đa 5 phút)...')
await page.waitForURL((u) => !u.pathname.endsWith('/login'), { timeout: 300_000 })
await page.waitForLoadState('networkidle')
mkdirSync('e2e/.auth', { recursive: true })
await context.storageState({ path: STATE })
console.log('Đã lưu phiên đăng nhập vào ' + STATE)
await browser.close()
stop(server)
process.exit(0)
