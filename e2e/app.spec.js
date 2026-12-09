import { test, expect } from '@playwright/test'

const PAGES = [
  ['dashboard', 'Tổng quan'], ['transactions', 'Giao dịch'], ['accounts', 'Tài khoản'], ['debts', 'Nợ'],
  ['credit-cards', 'Thẻ tín dụng'], ['bnpl', 'Trả sau'], ['installments', 'Trả góp'],
  ['recurring', 'Khoản phải trả'], ['savings', 'Tiết kiệm'], ['budgets', 'Ngân sách'],
  ['reports', 'Báo cáo'], ['settings', 'Cài đặt'],
]

// Lỗi console của trang (bỏ qua cảnh báo không đáng kể).
function trackConsoleErrors(page) {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  return errors
}

test.describe('Mọi trang mở được, không lỗi @phone', () => {
  for (const [path, title] of PAGES) {
    test(`${path}`, async ({ page }) => {
      const errors = trackConsoleErrors(page)
      await page.goto(path)
      await expect(page).not.toHaveURL(/\/login$/, { timeout: 15_000 })
      await expect(page.locator('h1.page-title').first()).toContainText(title)
      await expect(page.getByText('Không tải được dữ liệu')).toHaveCount(0)
      await expect(page.getByText('Trang này gặp lỗi')).toHaveCount(0)
      // Trên điện thoại không được tràn ngang.
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow).toBeLessThanOrEqual(1)
      expect(errors, errors.join('\n')).toEqual([])
    })
  }
})

test('Thêm rồi xóa một giao dịch thử (không ảnh hưởng số dư)', async ({ page }) => {
  const label = `[E2E] thử ${Date.now()}`
  await page.goto('transactions')
  await page.getByRole('button', { name: '+ Thêm giao dịch' }).click()

  const form = page.locator('form').filter({ hasText: 'Loại giao dịch' })
  await form.locator('label:has-text("Loại giao dịch") + select').selectOption('expense')
  await form.locator('label:has-text("Số tiền") + input').fill('1234')
  await form.locator('#affects_balance').check() // chỉ thống kê, không cộng/trừ số dư
  const account = form.locator('label:has-text("Tài khoản nguồn") + select')
  await account.selectOption({ index: 1 })
  await form.locator('label:has-text("Mô tả") + input').fill(label)
  await form.getByRole('button', { name: 'Lưu giao dịch' }).click()

  const row = page.locator('tr').filter({ hasText: label }).filter({ visible: true })
  await expect(row).toHaveCount(1)
  await expect(row).toContainText('Không tính vào số dư')
  // Đợi Supabase lưu xong (dòng hết "Đang lưu..." và có nút Xóa).
  const del = row.getByRole('button', { name: 'Xóa' })
  await expect(del).toBeVisible()

  page.once('dialog', (d) => d.accept())
  const deleted = page.waitForResponse((r) => r.url().includes('/rest/v1/transactions') && r.request().method() === 'DELETE')
  await del.click()
  expect((await deleted).ok()).toBe(true)
  await expect(page.getByText(label)).toHaveCount(0)

  // Tải lại và đợi danh sách tải xong hẳn, để chắc chắn đã xóa trên database.
  const listed = page.waitForResponse((r) => r.url().includes('/rest/v1/transactions') && r.request().method() === 'GET')
  await page.reload()
  await listed
  await expect(page.locator('tr').filter({ visible: true }).nth(2)).toBeVisible()
  await expect(page.getByText(label)).toHaveCount(0)
})

test('Mất kết nối khi tải giao dịch thì hiện lỗi + nút Thử lại', async ({ page }) => {
  await page.route('**/rest/v1/transactions*', (route) => route.abort('internetdisconnected'))
  await page.goto('transactions')
  const box = page.getByRole('alert').filter({ hasText: 'Không tải được dữ liệu' })
  await expect(box).toBeVisible()
  await page.unroute('**/rest/v1/transactions*')
  await box.getByRole('button', { name: 'Thử lại' }).click()
  await expect(page.getByText('Không tải được dữ liệu')).toHaveCount(0)
})

test('Lỗi tải mã của một trang (vừa deploy bản mới) không làm trắng trang', async ({ page }) => {
  await page.goto('dashboard')
  await expect(page.locator('h1.page-title')).toContainText('Tổng quan')
  // Chặn file JS của trang Báo cáo -> phải hiện màn hình báo lỗi có nút tải lại, menu vẫn còn.
  await page.route(/assets\/Reports-.*\.js$/, (route) => route.abort())
  await page.getByRole('link', { name: 'Báo cáo' }).click()
  await expect(page.getByText('Không tải được trang')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('button', { name: 'Tải lại trang' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Giao dịch' })).toBeVisible()
})

test('Chuông thông báo mở/đóng được và nằm trong màn hình @phone', async ({ page }) => {
  await page.goto('dashboard')
  await page.getByRole('button', { name: /Thông báo/ }).click()
  const panel = page.locator('.notif-panel')
  await expect(panel).toBeVisible()
  const box = await panel.boundingBox()
  const vw = page.viewportSize().width
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(vw)
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
})
