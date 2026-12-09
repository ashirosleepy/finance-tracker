import { defineConfig, devices } from '@playwright/test'

// Test luồng thao tác chạy trên MÁY BẠN, với bản build hiện tại (vite preview) và
// database Supabase thật. Đăng nhập một lần bằng `npm run e2e:login` (bạn tự gõ mật khẩu
// trong cửa sổ trình duyệt); phiên được lưu ở e2e/.auth/state.json (đã gitignore).
//
// Các test chỉ đọc dữ liệu, trừ test thêm/xóa giao dịch: giao dịch thử được đánh dấu
// "[E2E]", không ảnh hưởng số dư, và bị xóa ngay trong test.

const PORT = 4173
export const BASE_URL = `http://localhost:${PORT}/finance-tracker/`

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    storageState: 'e2e/.auth/state.json',
    channel: 'msedge',
    serviceWorkers: 'block', // không để service worker (PWA) trả file từ cache làm sai test
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'laptop', use: { ...devices['Desktop Edge'], viewport: { width: 1366, height: 800 } } },
    { name: 'phone', use: { ...devices['iPhone 15'], defaultBrowserType: 'chromium', channel: 'msedge' }, grep: /@phone/ },
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: BASE_URL,
    reuseExistingServer: false, // luôn build lại để test đúng code hiện tại
    timeout: 120_000,
  },
})
