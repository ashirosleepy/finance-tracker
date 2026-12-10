// Quét ảnh hóa đơn: chuẩn bị ảnh trong trình duyệt + đổi kết quả AI thành dữ liệu điền sẵn cho form.
// Phần đổi kết quả (scanResultToPrefill) là hàm thuần, có test trong tests/receiptScan.test.mjs.

const LOCAL_DT_RE = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/

// Nhận "YYYY-MM-DDTHH:mm" (có thể kèm giây, bị bỏ đi) hợp lệ, không ở tương lai quá 1 ngày và không cũ hơn ~2 năm.
// Sai thì trả null để form dùng giờ hiện tại.
export function sanitizeLocalDateTime(value, now = new Date()) {
  if (typeof value !== 'string') return null
  const m = LOCAL_DT_RE.exec(value.trim())
  if (!m) return null
  const [, y, mo, d, h, mi] = m.map(Number)
  const [, ys, mos, ds, hs, mis] = m
  const date = new Date(y, mo - 1, d, h, mi)
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d || h > 23 || mi > 59) return null
  const diff = date.getTime() - now.getTime()
  if (diff > 86_400_000 || diff < -730 * 86_400_000) return null
  return `${ys}-${mos}-${ds}T${hs}:${mis}`
}

// Kết quả từ hàm scan-receipt -> object `prefill` mà TransactionForm hiểu (giống một mẫu giao dịch).
// Không tin id do AI trả về: chỉ giữ id có thật trong danh sách và đúng loại.
export function scanResultToPrefill(result, { accounts = [], categories = [] } = {}, now = new Date()) {
  if (!result || result.is_transaction === false) return null
  const type = result.type === 'income' ? 'income' : 'expense'
  const amount = Math.round(Math.abs(Number(result.amount) || 0))

  const category = categories.find((c) => c.id === result.category_id)
  const categoryId = category && (!category.kind || category.kind === type) ? category.id : ''
  const account = accounts.find((a) => a.id === result.account_id && a.is_active !== false)
  const accountId = account ? account.id : ''

  const description = [result.description, result.counterparty]
    .find((s) => typeof s === 'string' && s.trim())?.trim().slice(0, 200) || ''

  return {
    type,
    amount: amount > 0 ? amount : null,
    occurred_at: sanitizeLocalDateTime(result.occurred_at, now),
    from_account_id: type === 'expense' ? accountId : '',
    to_account_id: type === 'income' ? accountId : '',
    category_id: categoryId,
    description,
    note: '',
    confidence: ['high', 'medium', 'low'].includes(result.confidence) ? result.confidence : 'low',
    source: 'scan',
  }
}

// Thu nhỏ ảnh trước khi gửi (ảnh điện thoại 3-10MB -> vài trăm KB), đủ nét để đọc chữ.
// Trả về { base64, mimeType } với base64 không kèm tiền tố "data:".
export async function prepareImage(file, maxSide = 1600, quality = 0.85) {
  if (!file || !file.type?.startsWith('image/')) throw new Error('Hãy chọn một file ảnh')
  let source
  try {
    source = await createImageBitmap(file)
  } catch {
    source = await loadImageElement(file) // một số trình duyệt không decode được qua createImageBitmap
  }
  const w = source.width, h = source.height
  const scale = Math.min(1, maxSide / Math.max(w, h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff' // ảnh PNG trong suốt -> nền trắng cho dễ đọc
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  source.close?.()
  const dataUrl = canvas.toDataURL('image/jpeg', quality)
  return { base64: dataUrl.slice(dataUrl.indexOf(',') + 1), mimeType: 'image/jpeg' }
}

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => { URL.revokeObjectURL(url); resolve(img) }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Trình duyệt không mở được ảnh này (thử chụp màn hình rồi chọn lại)')) }
    img.src = url
  })
}
