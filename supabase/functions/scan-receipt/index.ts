// Supabase Edge Function: đọc ảnh hóa đơn / ảnh chụp màn hình chuyển khoản bằng Gemini
// rồi trả về thông tin giao dịch (CHƯA lưu gì cả: người dùng xem lại trong form rồi mới lưu).
//
// - API key Gemini nằm ở Secrets của Supabase (GEMINI_API_KEY), không bao giờ xuống trình duyệt.
// - Chỉ người dùng đã đăng nhập mới gọi được (kiểm tra JWT với Supabase Auth, anon key không đủ).
// - Bắt buộc secret ALLOWED_USER_IDS (danh sách user id, phân cách dấu phẩy): chỉ những người này dùng được.
// - Ảnh chỉ đi qua bộ nhớ của hàm, không lưu vào đâu.
//
// Triển khai: xem mục "Quét ảnh hóa đơn" trong README.md.

const GEMINI_API_KEY = Deno.env.get('GEMINI_API_KEY') ?? ''
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? ''
// Thử lần lượt: model sau là dự phòng khi model trước hết lượt / quá tải (503).
// Flash-Lite đứng đầu vì nhanh, đọc hóa đơn tốt và gói miễn phí ít bị quá tải hơn.
const MODELS = (Deno.env.get('GEMINI_MODELS') ?? 'gemini-3.5-flash-lite,gemini-3.8-flash')
  .split(',').map((m) => m.trim()).filter(Boolean)
const ALLOWED_USER_IDS = (Deno.env.get('ALLOWED_USER_IDS') ?? '')
  .split(',').map((s) => s.trim()).filter(Boolean)

const MAX_IMAGE_BASE64 = 7_000_000 // ~5MB ảnh gốc; trình duyệt đã thu nhỏ trước nên thường < 600KB
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
}

type Item = { id: string; name: string; type?: string; kind?: string }

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    is_transaction: { type: 'boolean', description: 'false nếu ảnh không phải hóa đơn / biên lai / giao dịch' },
    type: { type: 'string', enum: ['expense', 'income'] },
    amount: { type: 'integer', description: 'Số tiền giao dịch tính bằng VND, số nguyên dương' },
    occurred_at: { type: ['string', 'null'], description: 'Giờ địa phương Việt Nam, dạng YYYY-MM-DDTHH:mm; null nếu ảnh không có ngày' },
    description: { type: 'string', description: 'Mô tả ngắn bằng tiếng Việt' },
    counterparty: { type: ['string', 'null'], description: 'Cửa hàng / người nhận / người gửi' },
    category_id: { type: ['string', 'null'] },
    account_id: { type: ['string', 'null'], description: 'Tài khoản của người dùng bị trừ tiền (chi) hoặc nhận tiền (thu)' },
    confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
  },
  required: ['is_transaction', 'type', 'amount', 'occurred_at', 'description', 'counterparty', 'category_id', 'account_id', 'confidence'],
}

function buildPrompt(accounts: Item[], categories: Item[], today: string) {
  const acc = accounts.map((a) => `- ${a.id} | ${a.name} | ${a.type ?? ''}`).join('\n') || '(không có)'
  const cat = categories.map((c) => `- ${c.id} | ${c.name} | ${c.kind ?? ''}`).join('\n') || '(không có)'
  return `Bạn là trợ lý nhập liệu cho app quản lý chi tiêu cá nhân ở Việt Nam.
Ảnh đính kèm là hóa đơn, biên lai, hoặc ảnh chụp màn hình giao dịch từ app ngân hàng / ví điện tử (MoMo, ZaloPay, ShopeePay...).
Hôm nay là ${today} (giờ Việt Nam).

Hãy trích xuất MỘT giao dịch:
- amount: số tiền thực trả / thực nhận, đơn vị VND. Ở Việt Nam dấu chấm hoặc phẩy thường là phân cách hàng nghìn ("1.250.000" = 1250000, "50,000đ" = 50000). Với hóa đơn lấy dòng tổng cuối cùng (Tổng cộng / Thanh toán / Tổng tiền) sau giảm giá. KHÔNG lấy "Số dư", số tài khoản, mã giao dịch, số điện thoại.
- type: "expense" nếu tiền đi ra (dấu trừ, "Chuyển tiền", "Thanh toán", hóa đơn mua hàng); "income" nếu tiền vào (dấu cộng, "Nhận tiền", "+50.000").
- occurred_at: ngày giờ in trên ảnh (dd/mm/yyyy là kiểu Việt Nam), đổi sang YYYY-MM-DDTHH:mm. Thiếu giờ thì dùng 12:00. Không có ngày thì null.
- description: ngắn gọn bằng tiếng Việt, ví dụ "Highlands Coffee", "Chuyển tiền cho Nguyễn Văn A", "Nhận lương". Nếu có "Nội dung" / "Lời nhắn" chuyển khoản có nghĩa thì dùng nó.
- category_id: chọn id phù hợp nhất trong danh sách DANH MỤC dưới đây, cùng loại (kind) với type. Không chắc thì null.
- account_id: đoán tài khoản của người dùng từ giao diện app / logo / tên ngân hàng / 4 số cuối thẻ, chọn trong danh sách TÀI KHOẢN. Ví dụ ảnh app MoMo -> tài khoản tên MoMo; hóa đơn tiền mặt -> tài khoản tiền mặt. Không chắc thì null.
- Chỉ dùng id có trong danh sách, không tự bịa id.
- Nếu ảnh không phải giao dịch: is_transaction = false, amount = 0.

TÀI KHOẢN (id | tên | loại):
${acc}

DANH MỤC (id | tên | kind):
${cat}`
}

async function getUserId(authHeader: string): Promise<string | null> {
  if (!authHeader.startsWith('Bearer ')) return null
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { Authorization: authHeader, apikey: SUPABASE_ANON_KEY },
  })
  if (!res.ok) return null
  const user = await res.json()
  return typeof user?.id === 'string' ? user.id : null
}

function cleanList(list: unknown, max = 200): Item[] {
  if (!Array.isArray(list)) return []
  return list.slice(0, max)
    .filter((x) => x && typeof x.id === 'string' && typeof x.name === 'string')
    .map((x) => ({
      id: String(x.id).slice(0, 64),
      name: String(x.name).replace(/[\n|]/g, ' ').slice(0, 80),
      type: typeof x.type === 'string' ? x.type.slice(0, 20) : undefined,
      kind: typeof x.kind === 'string' ? x.kind.slice(0, 20) : undefined,
    }))
}

async function callGemini(model: string, prompt: string, image: string, mimeType: string) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_API_KEY },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ inline_data: { mime_type: mimeType, data: image } }, { text: prompt }] }],
      generationConfig: {
        temperature: 0,
        responseMimeType: 'application/json',
        responseJsonSchema: RESPONSE_SCHEMA,
        // Đọc hóa đơn không cần "suy nghĩ" lâu: mức low trả kết quả nhanh hơn mà vẫn đúng.
        thinkingConfig: { thinkingLevel: 'low' },
      },
    }),
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    return { ok: false as const, status: res.status, detail: detail.slice(0, 500) }
  }
  const data = await res.json()
  const text = (data?.candidates?.[0]?.content?.parts ?? [])
    .filter((p: { text?: string; thought?: boolean }) => typeof p.text === 'string' && !p.thought)
    .map((p: { text: string }) => p.text).join('')
  try {
    return { ok: true as const, result: JSON.parse(text) }
  } catch {
    return { ok: false as const, status: 502, detail: 'Gemini trả về không phải JSON' }
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'Chỉ hỗ trợ POST' }, 405)
  if (!GEMINI_API_KEY) return json({ error: 'Chưa cài GEMINI_API_KEY trong Secrets của Supabase' }, 500)

  const t0 = Date.now()
  // Kiểm tra đăng nhập và đọc ảnh gửi lên cùng lúc cho đỡ chờ (Gemini chỉ được gọi sau khi qua kiểm tra).
  const [userId, body] = await Promise.all([
    getUserId(req.headers.get('Authorization') ?? ''),
    req.json().catch(() => null) as Promise<Record<string, unknown> | null>,
  ])
  const tAuth = Date.now() - t0
  if (!userId) return json({ error: 'Cần đăng nhập' }, 401)
  // Bắt buộc có danh sách cho phép: nếu không, ai tự đăng ký được tài khoản cũng xài ké hạn mức Gemini.
  if (!ALLOWED_USER_IDS.length) return json({ error: 'Chưa cài ALLOWED_USER_IDS trong Secrets của Supabase' }, 500)
  if (!ALLOWED_USER_IDS.includes(userId)) return json({ error: 'Tài khoản này không được dùng tính năng quét ảnh' }, 403)

  if (!body) return json({ error: 'Dữ liệu gửi lên không hợp lệ' }, 400)

  const image = typeof body.image === 'string' ? body.image : ''
  const mimeType = typeof body.mimeType === 'string' ? body.mimeType : 'image/jpeg'
  if (!image) return json({ error: 'Thiếu ảnh' }, 400)
  if (image.length > MAX_IMAGE_BASE64) return json({ error: 'Ảnh quá lớn' }, 413)
  if (!ALLOWED_MIME.includes(mimeType)) return json({ error: 'Định dạng ảnh không hỗ trợ' }, 415)

  const accounts = cleanList(body.accounts)
  const categories = cleanList(body.categories)
  const today = typeof body.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.today)
    ? body.today
    : new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10)
  const prompt = buildPrompt(accounts, categories, today)

  let last: { status: number; detail: string } | null = null
  for (const model of MODELS) {
    const t1 = Date.now()
    const r = await callGemini(model, prompt, image, mimeType)
    console.log(`[scan-receipt] auth+body ${tAuth}ms, ${model} ${Date.now() - t1}ms -> ${r.ok ? 'ok' : r.status}`)
    if (r.ok) return json({ result: r.result, model })
    last = { status: r.status, detail: r.detail }
    console.error(`[scan-receipt] ${model} -> ${r.status}: ${r.detail}`)
    // Lỗi do ảnh / yêu cầu (400) thì đổi model cũng vô ích.
    if (r.status === 400) break
  }
  const quota = last?.status === 429
  return json({
    error: quota
      ? 'Đã hết lượt quét miễn phí của Gemini, thử lại sau ít phút (hoặc mai) nhé'
      : 'Không đọc được ảnh, thử lại hoặc nhập tay nhé',
  }, quota ? 429 : 502)
})
