import { billForDate, billForDueDate } from './shopeeBill.js'

// All calculations here read already-fetched data (from the DB views / tables)
// and never touch the database themselves — keeps the money-math testable
// and in one place, per the "single source of truth" rule.

// Types that count as real expense (spending), matching the design doc.
// bnpl_charge = mua bằng Shopee trả sau: tính là chi tiêu ngay lúc mua (giống credit_card_charge).
// bnpl_payment (trả nợ/kỳ góp) KHÔNG tính vì chỉ là chuyển tiền để trả khoản đã ghi nhận.
const EXPENSE_TYPES = new Set(['expense', 'credit_card_charge', 'bnpl_charge'])
const INCOME_TYPES = new Set(['income'])

export function computeAssetTotals(accountBalances) {
  const totals = { bank: 0, ewallet: 0, cash: 0, savings: 0 }
  for (const a of accountBalances) {
    totals[a.type] = (totals[a.type] || 0) + Number(a.current_balance)
  }
  const liquidTotal = totals.bank + totals.ewallet + totals.cash
  const realAssetsTotal = liquidTotal + totals.savings // "tài sản thực tế" — không gồm khoản người khác nợ
  return { ...totals, liquidTotal, realAssetsTotal }
}

export function computeLiabilityTotals(debtBalances, creditCardBalances, bnplBalances = []) {
  let debtIOwe = 0
  let debtOwedToMe = 0
  for (const d of debtBalances) {
    if (d.direction === 'i_owe') debtIOwe += Number(d.remaining_amount)
    else debtOwedToMe += Number(d.remaining_amount)
  }
  const creditCardDebt = creditCardBalances.reduce((sum, c) => sum + Number(c.used_balance), 0)
  const bnplDebt = bnplBalances.reduce((sum, b) => sum + Number(b.used_balance), 0)
  const totalLiabilities = debtIOwe + creditCardDebt + bnplDebt
  return { debtIOwe, debtOwedToMe, creditCardDebt, bnplDebt, totalLiabilities }
}

// Net Worth = (real assets + money owed to me) - (money I owe + credit card debt)
// This matches the worked example in the spec, and deliberately differs from
// "real assets" (the liquid total), which is shown as a separate headline number.
export function computeNetWorth(realAssetsTotal, debtOwedToMe, totalLiabilities) {
  return realAssetsTotal + debtOwedToMe - totalLiabilities
}

export function sumByTypeInRange(transactions, types, start, end) {
  return transactions
    .filter((t) => {
      const d = new Date(t.occurred_at)
      return types.has(t.type) && (!start || d >= start) && (!end || d <= end)
    })
    .reduce((sum, t) => sum + Number(t.amount), 0)
}

export function totalIncome(transactions, start, end) {
  return sumByTypeInRange(transactions, INCOME_TYPES, start, end)
}

export function totalExpense(transactions, start, end) {
  return sumByTypeInRange(transactions, EXPENSE_TYPES, start, end)
}

export function expenseByCategory(transactions, start, end) {
  const map = {}
  for (const t of transactions) {
    if (!EXPENSE_TYPES.has(t.type)) continue
    const d = new Date(t.occurred_at)
    if (start && d < start) continue
    if (end && d > end) continue
    const name = t.category?.name || 'Khác'
    map[name] = (map[name] || 0) + Number(t.amount)
  }
  return Object.entries(map).map(([name, value]) => ({ name, value }))
}

export function startOfWeek(date = new Date()) {
  const d = new Date(date)
  const day = d.getDay() === 0 ? 7 : d.getDay() // Monday-start week
  d.setDate(d.getDate() - day + 1)
  d.setHours(0, 0, 0, 0)
  return d
}

export function startOfMonth(date = new Date()) {
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

export function startOfYear(date = new Date()) {
  return new Date(date.getFullYear(), 0, 1)
}

// -----------------------------------------------------------------------
// Forecast: projects net liquid balance forward without assuming a fixed
// salary. Only uses: current balance, recurring payments due in the window,
// and debts (i_owe) due in the window. Planned/expected income can optionally
// be passed in — it is NEVER assumed automatically.
// -----------------------------------------------------------------------
export function forecastRecurringOutflow(recurringPayments, monthsAhead) {
  const end = new Date()
  end.setMonth(end.getMonth() + monthsAhead)
  let total = 0
  for (const rp of recurringPayments) {
    if (rp.status !== 'active') continue
    let due = new Date(rp.next_due_date)
    while (due <= end) {
      total += Number(rp.amount)
      due = new Date(nextDate(due, rp.frequency, rp.interval_days))
    }
  }
  return total
}

function nextDate(date, frequency, intervalDays) {
  const d = new Date(date)
  switch (frequency) {
    case 'daily': d.setDate(d.getDate() + 1); break
    case 'weekly': d.setDate(d.getDate() + 7); break
    case 'monthly': d.setMonth(d.getMonth() + 1); break
    case 'yearly': d.setFullYear(d.getFullYear() + 1); break
    default: d.setDate(d.getDate() + (intervalDays || 30))
  }
  return d
}

export function forecastDebtOutflow(debtBalances, monthsAhead) {
  const end = new Date()
  end.setMonth(end.getMonth() + monthsAhead)
  return debtBalances
    .filter((d) => d.direction === 'i_owe' && d.due_date && new Date(d.due_date) <= end)
    .reduce((sum, d) => sum + Number(d.remaining_amount), 0)
}

export function buildForecast({ currentLiquid, recurringPayments, debtBalances, installments = [], plannedIncomeByMonths = {} }) {
  return [3, 6, 12].map((months) => {
    const recurringOut = forecastRecurringOutflow(recurringPayments, months)
    const debtOut = forecastDebtOutflow(debtBalances, months)
    const installmentOut = forecastInstallmentOutflow(installments, months)
    const plannedIncome = plannedIncomeByMonths[months] || 0
    const projected = currentLiquid + plannedIncome - recurringOut - debtOut - installmentOut
    return { months, plannedIncome, recurringOut, debtOut, installmentOut, projected }
  })
}

// -----------------------------------------------------------------------
// Shopee trả sau (BNPL) & trả góp
// -----------------------------------------------------------------------
// "YYYY-MM-DD" theo giờ LOCAL (toISOString() sẽ ra giờ UTC, có thể lệch ngày).
export function localISO(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function computeBnplTotals(bnplBalances) {
  let totalLimit = 0
  let used = 0
  for (const b of bnplBalances) {
    totalLimit += Number(b.credit_limit)
    used += Number(b.used_balance)
  }
  const pct = totalLimit > 0 ? Math.min(100, (used / totalLimit) * 100) : 0
  return { totalLimit, used, available: totalLimit - used, pct }
}

// 'paid' | 'overdue' | 'soon' (trong 7 ngày tới) | 'upcoming'
export function installmentStatus(payment, today = localISO()) {
  if (payment.paid_at) return 'paid'
  if (payment.due_date < today) return 'overdue'
  const soon = new Date()
  soon.setDate(soon.getDate() + 7)
  if (payment.due_date <= localISO(soon)) return 'soon'
  return 'upcoming'
}

// `unpaid` = các kỳ chưa trả (paid_at is null).
export function installmentsDueInMonth(unpaid, date = new Date()) {
  const prefix = localISO(date).slice(0, 7)
  return unpaid
    .filter((p) => p.due_date.startsWith(prefix))
    .reduce((sum, p) => sum + Number(p.amount), 0)
}

// Gồm cả kỳ đã quá hạn nhưng chưa trả (vẫn là tiền phải ra).
export function forecastInstallmentOutflow(unpaid, monthsAhead) {
  const end = new Date()
  end.setMonth(end.getMonth() + monthsAhead)
  const endStr = localISO(end)
  return unpaid
    .filter((p) => !p.paid_at && p.due_date <= endStr)
    .reduce((sum, p) => sum + Number(p.amount), 0)
}

// Số tiền trả góp theo từng tháng (tháng đầu gồm cả kỳ quá hạn chưa trả).
export function installmentsByMonth(unpaid, monthsAhead = 6, now = new Date()) {
  const out = []
  for (let i = 0; i < monthsAhead; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1)
    const prefix = localISO(d).slice(0, 7)
    const value = unpaid
      .filter((p) => (i === 0 ? p.due_date.slice(0, 7) <= prefix : p.due_date.startsWith(prefix)))
      .reduce((sum, p) => sum + Number(p.amount), 0)
    out.push({ month: `${d.getMonth() + 1}/${d.getFullYear()}`, 'Phải trả': value })
  }
  return out
}

// -----------------------------------------------------------------------
// Hóa đơn theo kỳ của Shopee trả sau (chốt ngày 24, hạn 10 tháng sau, trả cả hóa đơn)
// -----------------------------------------------------------------------
// charges: giao dịch bnpl_charge của hạn mức. Mua trả góp (có installment_plan_id) KHÔNG
//          vào hóa đơn theo số tiền mua, mà theo từng kỳ ở installmentPayments.
// installmentPayments: các kỳ trả góp của hạn mức (kèm plan:{name,months}).
// billRows: các dòng bnpl_bills đã thanh toán.
// Trả về cả hóa đơn các tháng sắp tới (chỉ gồm các kỳ trả góp), gắn cờ upcoming = true
// khi tháng chốt sau kỳ hiện tại. Hóa đơn upcoming chưa chốt nên chưa thanh toán được.
// `account` giữ trong chữ ký cho tương thích, không còn dùng (ngày chốt/hạn là hằng số).
export function buildBnplBills({ charges = [], installmentPayments = [], billRows = [], today = localISO() }) {
  const rowByKey = new Map(billRows.map((r) => [r.bill_key, r]))
  const map = new Map()
  const ensure = (b) => {
    if (!map.has(b.key)) map.set(b.key, { ...b, items: [] })
    return map.get(b.key)
  }

  for (const t of charges) {
    if (t.installment_plan_id) continue
    const amount = Number(t.amount)
    ensure(billForDate(localISO(new Date(t.occurred_at)))).items.push({
      id: `tx-${t.id}`, kind: 'charge', refId: t.id,
      label: t.description || 'Mua trả sau',
      amount, principal: amount, fee: 0, paid: false, paidAt: null,
    })
  }

  for (const p of installmentPayments) {
    const principal = Number(p.principal_amount || 0)
    const fee = Number(p.fee_amount || 0)
    ensure(billForDueDate(p.due_date)).items.push({
      id: `ip-${p.id}`, kind: 'installment', refId: p.id,
      label: `${p.plan?.name || 'Trả góp'} (kỳ ${p.period_no}/${p.plan?.months ?? '?'})`,
      amount: Number(p.amount ?? principal + fee), principal, fee,
      paid: !!p.paid_at, paidAt: p.paid_at || null,
    })
  }

  const currentKey = billForDate(today).key
  return [...map.values()]
    .map((b) => {
      const row = rowByKey.get(b.key)
      const paid = !!row || (b.items.length > 0 && b.items.every((i) => i.paid))
      const items = b.items.map((i) => ({ ...i, paid: paid || i.paid }))
      const total = items.reduce((s, i) => s + i.amount, 0)
      // Kỳ trả góp đã trả lẻ từ trước (mô hình cũ) không tính lại vào số phải trả.
      const payable = paid ? 0 : b.items.filter((i) => !i.paid).reduce((s, i) => s + i.amount, 0)
      const lastItemPaid = items.map((i) => i.paidAt).filter(Boolean).sort().pop() || null
      return { ...b, items, total, payable, paid, paidAt: row?.paid_at || lastItemPaid, upcoming: b.key > currentKey }
    })
}

// Groups debts that share the same direction and normalized person_name (case/whitespace-insensitive).
// Returns only groups with 2+ records so callers can merge them.
export function findDuplicateDebtGroups(debts = []) {
  const groups = new Map()
  for (const d of debts) {
    const key = `${d.direction}::${(d.person_name || '').trim().toLowerCase()}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(d)
  }
  return [...groups.values()].filter((list) => list.length > 1)
}

// ---------------------------------------------------------------------------
// Ngân sách theo tháng
// ---------------------------------------------------------------------------
// budgets: các dòng bảng `budgets` (period = 'month'). category_id = null nghĩa là
// ngân sách TỔNG cho mọi khoản chi. Một ngân sách áp dụng cho mọi tháng kể từ
// period_start; nếu cùng danh mục có nhiều dòng thì lấy dòng mới nhất còn hiệu lực.
// transactions: giao dịch trong tháng đang xem. Chỉ tính các loại chi tiêu thật
// (EXPENSE_TYPES) — không tính chuyển tiền, trả thẻ, trả nợ.
export function computeBudgetProgress(budgets = [], transactions = [], monthDate = new Date()) {
  const monthStart = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1)
  const monthEnd = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0, 23, 59, 59, 999)
  const monthKey = localISO(monthStart)

  const spentByCategory = {}
  let totalSpent = 0
  for (const t of transactions) {
    if (!EXPENSE_TYPES.has(t.type)) continue
    const d = new Date(t.occurred_at)
    if (d < monthStart || d > monthEnd) continue
    const amount = Number(t.amount) || 0
    const key = t.category_id || '__none__'
    spentByCategory[key] = (spentByCategory[key] || 0) + amount
    totalSpent += amount
  }

  // Chọn ngân sách đang hiệu lực cho từng danh mục trong tháng này.
  const active = {}
  for (const b of budgets) {
    if (b.period && b.period !== 'month') continue
    if (b.period_start && b.period_start.slice(0, 10) > monthKey) continue
    const key = b.category_id || '__total__'
    if (!active[key] || (b.period_start || '') > (active[key].period_start || '')) active[key] = b
  }

  const items = Object.values(active).map((b) => {
    const limit = Number(b.amount) || 0
    const spent = b.category_id ? (spentByCategory[b.category_id] || 0) : totalSpent
    const pct = limit > 0 ? (spent / limit) * 100 : 0
    const status = pct > 100 ? 'over' : pct >= 80 ? 'warning' : 'ok'
    return { budget: b, categoryId: b.category_id || null, limit, spent, remaining: limit - spent, pct, status }
  })
  // Ngân sách tổng lên đầu, còn lại xếp theo % đã dùng giảm dần.
  items.sort((a, b) => (a.categoryId === null ? -1 : b.categoryId === null ? 1 : b.pct - a.pct))

  const budgetedIds = new Set(items.filter((i) => i.categoryId).map((i) => i.categoryId))
  const unbudgetedSpent = Object.entries(spentByCategory)
    .filter(([id]) => !budgetedIds.has(id))
    .reduce((s, [, v]) => s + v, 0)

  return { items, totalSpent, unbudgetedSpent }
}

// ---------------------------------------------------------------------------
// Nhắc hạn thanh toán
// ---------------------------------------------------------------------------
// Số ngày từ hôm nay (theo giờ máy) tới một ngày ISO 'YYYY-MM-DD'. Âm = đã quá hạn.
export function daysUntil(isoDate, today = localISO()) {
  if (!isoDate) return null
  const [y1, m1, d1] = isoDate.slice(0, 10).split('-').map(Number)
  const [y2, m2, d2] = today.slice(0, 10).split('-').map(Number)
  return Math.round((Date.UTC(y1, m1 - 1, d1) - Date.UTC(y2, m2 - 1, d2)) / 86_400_000)
}

// 'overdue' | 'today' | 'soon' | 'upcoming'
export function dueUrgency(days, soonDays = 3) {
  if (days == null) return 'upcoming'
  if (days < 0) return 'overdue'
  if (days === 0) return 'today'
  if (days <= soonDays) return 'soon'
  return 'upcoming'
}

export function describeDue(days) {
  if (days == null) return ''
  if (days < 0) return `Quá hạn ${-days} ngày`
  if (days === 0) return 'Đến hạn hôm nay'
  if (days === 1) return 'Còn 1 ngày'
  return `Còn ${days} ngày`
}

// Ngày `day` gần nhất tính từ hôm nay (kể cả hôm nay); tháng ngắn thì lấy ngày cuối tháng.
export function nextMonthlyDate(day, today = localISO()) {
  const [y, m, d] = today.slice(0, 10).split('-').map(Number)
  const pick = (year, month) => {
    const last = new Date(year, month + 1, 0).getDate()
    return localISO(new Date(year, month, Math.min(day, last)))
  }
  const thisMonth = pick(y, m - 1)
  return thisMonth.slice(8, 10) >= String(d).padStart(2, '0') ? thisMonth : pick(y, m)
}

// Ngày chốt sao kê và hạn thanh toán sắp tới của thẻ tín dụng.
export function creditCardDueInfo(card, today = localISO()) {
  if (!card?.due_day) return null
  const dueDate = nextMonthlyDate(card.due_day, today)
  const statementDate = card.statement_day ? nextMonthlyDate(card.statement_day, today) : null
  const days = daysUntil(dueDate, today)
  const hasBalance = Number(card.used_balance) > 0
  return { dueDate, statementDate, days, urgency: hasBalance ? dueUrgency(days, 5) : 'upcoming', hasBalance }
}

// ---------------------------------------------------------------------------
// Tìm theo số tiền: "50000", "50.000", "50,000", "50k", "1tr", "1.5tr", "2 triệu"
// ---------------------------------------------------------------------------
export function parseAmountSearch(text) {
  if (!text) return null
  const s = String(text).trim().toLowerCase().replace(/\s+/g, '').replace(/₫|đ|vnd$/g, '')
  const m = s.match(/^(\d+(?:[.,]\d+)*)(k|nghìn|ngàn|tr|triệu|m)?$/)
  if (!m) return null
  let [, num, unit] = m
  let value
  if (unit) {
    value = Number(num.replace(',', '.')) // "1.5tr" / "1,5tr"
    if (!Number.isFinite(value)) return null
    value *= unit === 'k' || unit === 'nghìn' || unit === 'ngàn' ? 1_000 : 1_000_000
  } else {
    value = Number(num.replace(/[.,]/g, '')) // "50.000" -> 50000
  }
  return Number.isFinite(value) && value > 0 ? Math.round(value) : null
}

// ---------------------------------------------------------------------------
// Tiến độ mục tiêu tiết kiệm
// ---------------------------------------------------------------------------
// current = số dư hiện tại của tài khoản tiết kiệm liên kết (null nếu không liên kết).
// Trả về % đạt, còn thiếu, số tháng còn lại tới hạn và số tiền cần để dành mỗi tháng.
export function savingsGoalProgress(goal, current, today = localISO()) {
  const target = Number(goal?.target_amount) || 0
  if (!target || current == null) return null
  const saved = Math.max(0, Number(current) || 0)
  const remaining = Math.max(0, target - saved)
  const pct = Math.min(100, (saved / target) * 100)
  let monthsLeft = null
  let monthlyNeeded = null
  let overdue = false
  if (goal.target_date) {
    const days = daysUntil(goal.target_date, today)
    if (days < 0) overdue = remaining > 0
    else {
      // Tính cả tháng hiện tại; tối thiểu 1 tháng để tránh chia cho 0.
      const [ty, tm] = goal.target_date.split('-').map(Number)
      const [cy, cm] = today.split('-').map(Number)
      monthsLeft = Math.max(1, (ty - cy) * 12 + (tm - cm) + 1)
      monthlyNeeded = remaining > 0 ? Math.ceil(remaining / monthsLeft) : 0
    }
  }
  return { target, saved, remaining, pct, reached: remaining === 0, monthsLeft, monthlyNeeded, overdue }
}

// ---------------------------------------------------------------------------
// So sánh chi tiêu theo danh mục: tháng đang xem vs tháng trước
// ---------------------------------------------------------------------------
// Nếu đang xem tháng hiện tại (chưa hết tháng) thì so với CÙNG KỲ tháng trước
// (từ ngày 1 tới cùng ngày), để không so nửa tháng với cả tháng.
// budgets (tùy chọn) để kèm cột ngân sách vs thực chi.
export function compareMonthlySpending(transactions = [], monthDate = new Date(), now = new Date(), budgets = []) {
  const y = monthDate.getFullYear()
  const m = monthDate.getMonth()
  const isCurrent = y === now.getFullYear() && m === now.getMonth()
  const curStart = new Date(y, m, 1)
  const curEnd = isCurrent ? new Date(y, m, now.getDate(), 23, 59, 59, 999) : new Date(y, m + 1, 0, 23, 59, 59, 999)
  const prevLastDay = new Date(y, m, 0).getDate()
  const prevStart = new Date(y, m - 1, 1)
  const prevEndDay = isCurrent ? Math.min(now.getDate(), prevLastDay) : prevLastDay
  const prevEnd = new Date(y, m - 1, prevEndDay, 23, 59, 59, 999)

  const rows = {}
  const add = (t, field) => {
    const key = t.category_id || '__none__'
    if (!rows[key]) rows[key] = { key, categoryId: t.category_id || null, name: t.category?.name || 'Khác', current: 0, previous: 0 }
    rows[key][field] += Number(t.amount) || 0
  }
  for (const t of transactions) {
    if (!EXPENSE_TYPES.has(t.type)) continue
    const d = new Date(t.occurred_at)
    if (d >= curStart && d <= curEnd) add(t, 'current')
    else if (d >= prevStart && d <= prevEnd) add(t, 'previous')
  }

  const { items } = computeBudgetProgress(budgets, [], new Date(y, m, 15))
  const budgetBy = Object.fromEntries(items.filter((i) => i.categoryId).map((i) => [i.categoryId, i.limit]))
  const totalBudget = items.find((i) => i.categoryId === null)?.limit ?? null

  const list = Object.values(rows).map((r) => ({
    ...r,
    diff: r.current - r.previous,
    pct: r.previous > 0 ? ((r.current - r.previous) / r.previous) * 100 : null,
    budget: r.categoryId ? budgetBy[r.categoryId] ?? null : null,
  })).sort((a, b) => b.current - a.current || b.previous - a.previous)

  const current = list.reduce((s, r) => s + r.current, 0)
  const previous = list.reduce((s, r) => s + r.previous, 0)
  return {
    rows: list,
    total: { current, previous, diff: current - previous, pct: previous > 0 ? ((current - previous) / previous) * 100 : null, budget: totalBudget },
    isCurrent,
    prevRange: { start: localISO(prevStart), end: localISO(prevEnd) },
  }
}

// ---------------------------------------------------------------------------
// Mẫu giao dịch hay dùng
// ---------------------------------------------------------------------------
// Chỉ các loại đơn giản (không gồm nợ, điều chỉnh, trả góp, trả nợ trả sau).
export const TEMPLATE_TYPES = ['expense', 'income', 'transfer', 'credit_card_charge', 'credit_card_payment', 'bnpl_charge']

// Trường bắt buộc để thêm ngay bằng một chạm, theo loại giao dịch.
const TEMPLATE_REQUIRED = {
  expense: ['from_account_id'],
  income: ['to_account_id'],
  transfer: ['from_account_id', 'to_account_id'],
  credit_card_charge: ['credit_card_id'],
  credit_card_payment: ['from_account_id', 'credit_card_id'],
  bnpl_charge: ['bnpl_account_id'],
}

const TEMPLATE_FIELDS = ['from_account_id', 'to_account_id', 'category_id', 'credit_card_id', 'bnpl_account_id']

// Payload giao dịch (từ form) -> dòng mẫu để lưu.
export function templateFromPayload(payload, name, userId) {
  const row = {
    user_id: userId, name: (name || payload.description || 'Mẫu').trim(), type: payload.type,
    amount: Number(payload.amount) > 0 ? Number(payload.amount) : null,
    description: payload.description || null, note: payload.note || null,
  }
  for (const f of TEMPLATE_FIELDS) row[f] = payload[f] || null
  return row
}

// Mẫu -> payload giao dịch tạo ngay lúc này. Trả về null nếu mẫu thiếu số tiền
// hoặc thiếu tài khoản bắt buộc (khi đó mở form điền sẵn để người dùng bổ sung).
export function templateToTransaction(tpl, userId, occurredAt = new Date().toISOString()) {
  if (!tpl || !TEMPLATE_TYPES.includes(tpl.type)) return null
  if (!(Number(tpl.amount) > 0)) return null
  if ((TEMPLATE_REQUIRED[tpl.type] || []).some((f) => !tpl[f])) return null
  const tx = {
    user_id: userId, type: tpl.type, amount: Number(tpl.amount), occurred_at: occurredAt,
    description: tpl.description || tpl.name || null, note: tpl.note || null, affects_balance: true,
    from_account_id: null, to_account_id: null, category_id: null, credit_card_id: null, debt_id: null, bnpl_account_id: null,
  }
  for (const f of TEMPLATE_FIELDS) tx[f] = tpl[f] || null
  return tx
}
