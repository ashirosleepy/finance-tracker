import { supabase } from '../supabaseClient'
import { localISO, parseAmountSearch } from './calculations'
import { billForDate, billForDueDate, addBillMonths } from './shopeeBill'

// ---------------------------------------------------------------------------
// Cache ngắn hạn cho các truy vấn đọc: chuyển qua lại giữa các trang (và chuông thông
// báo tải lại khi đổi trang) không phải hỏi lại Supabase liên tục. Mọi hàm ghi dữ liệu
// (create/update/delete/...) gọi invalidateCache() nên vừa sửa xong là thấy ngay.
// ---------------------------------------------------------------------------
const CACHE_TTL_MS = 20_000
const cache = new Map()

function cached(name, args, fn) {
  const key = name + ':' + JSON.stringify(args)
  const hit = cache.get(key)
  let promise
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    promise = hit.promise
  } else {
    promise = fn()
    cache.set(key, { at: Date.now(), promise })
    promise.catch(() => { if (cache.get(key)?.promise === promise) cache.delete(key) }) // lỗi thì không giữ
  }
  // Trả bản sao nông để trang nào lỡ sửa mảng cũng không làm hỏng dữ liệu trong cache.
  return promise.then((d) => (Array.isArray(d) ? [...d] : d))
}

export function invalidateCache() {
  cache.clear()
}

// Hàm ghi: xóa cache trước VÀ sau khi ghi, để lần đọc nào chen vào giữa cũng không giữ dữ liệu cũ.
function mutation(fn) {
  return async (...args) => {
    invalidateCache()
    try { return await fn(...args) } finally { invalidateCache() }
  }
}

// Đổi tài khoản / đăng xuất -> bỏ hết dữ liệu cũ. Chỉ xóa khi người dùng THỰC SỰ đổi:
// Supabase còn phát INITIAL_SESSION lúc mở trang và TOKEN_REFRESHED định kỳ, nếu xóa cache
// ở những lúc đó thì các trang sẽ tải trùng dữ liệu.
let cacheUserId
supabase.auth.onAuthStateChange((_event, session) => {
  const uid = session?.user?.id ?? null
  if (cacheUserId !== undefined && uid !== cacheUserId) invalidateCache()
  cacheUserId = uid
})


// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------
async function getAccountsUncached() {
  const { data, error } = await supabase.from('accounts').select('*').order('created_at')
  if (error) throw error
  return data
}

// Balances come from the `account_balances` view (computed from transactions),
// never from a stored column. The view doesn't carry every column on
// `accounts` (e.g. account_number, note), so merge those in from the base
// table — otherwise the edit form for an account loses them on save.
async function getAccountBalancesUncached() {
  const [{ data: balances, error: balErr }, { data: accounts, error: accErr }] = await Promise.all([
    supabase.from('account_balances').select('*'),
    supabase.from('accounts').select('id, account_number, note'),
  ])
  if (balErr) throw balErr
  if (accErr) throw accErr

  const extrasById = new Map(accounts.map((a) => [a.id, a]))
  return balances.map((b) => {
    const extra = extrasById.get(b.account_id)
    return extra
      ? { ...b, account_number: extra.account_number, note: extra.note }
      : b
  })
}

async function createAccountUncached(account) {
  const { data, error } = await supabase.from('accounts').insert(account).select().single()
  if (error) throw error
  return data
}

async function updateAccountUncached(id, patch) {
  const { data, error } = await supabase.from('accounts').update(patch).eq('id', id).select().single()
  if (error) throw error
  return data
}

async function deleteAccountUncached(id) {
  const { error } = await supabase.from('accounts').delete().eq('id', id)
  if (error) throw error
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------
const DEFAULT_CATEGORIES = [
  ['Ăn uống', 'expense'], ['Đi lại', 'expense'], ['Nhà ở', 'expense'],
  ['Điện nước', 'expense'], ['Internet', 'expense'], ['Điện thoại', 'expense'],
  ['Mua sắm', 'expense'], ['Giải trí', 'expense'], ['Học tập', 'expense'],
  ['Game', 'expense'], ['Thiết bị', 'expense'], ['Phần mềm', 'expense'],
  ['Sức khỏe', 'expense'], ['Quà tặng', 'expense'], ['Khác', 'expense'],
  ['Freelance', 'income'], ['Content creator', 'income'], ['Tiền thưởng', 'income'],
  ['Bán đồ', 'income'], ['Hoàn tiền', 'income'], ['Gia đình gửi', 'income'],
  ['Thu nhập khác', 'income'],
]

async function getCategoriesUncached() {
  const { data, error } = await supabase.from('categories').select('*').order('name')
  if (error) throw error
  return data
}

// Call once after first login so the user has a starting set of categories.
async function ensureDefaultCategoriesUncached(userId) {
  const existing = await getCategories()
  if (existing.length > 0) return existing
  const rows = DEFAULT_CATEGORIES.map(([name, kind]) => ({
    user_id: userId, name, kind, is_default: true,
  }))
  const { data, error } = await supabase.from('categories').insert(rows).select()
  if (error) throw error
  return data
}

async function createCategoryUncached(category) {
  const { data, error } = await supabase.from('categories').insert(category).select().single()
  if (error) throw error
  return data
}

async function updateCategoryUncached(id, patch) {
  const { data, error } = await supabase.from('categories').update(patch).eq('id', id).select().single()
  if (error) throw error
  return data
}

async function deleteCategoryUncached(id) {
  const { error } = await supabase.from('categories').delete().eq('id', id)
  if (error) throw error
}

// ---------------------------------------------------------------------------
// Transactions
// ---------------------------------------------------------------------------
// filters: { fromDate, toDate, type, categoryId, accountId, debtId, creditCardId, bnplAccountId, search, limit, offset }
async function getTransactionsUncached(filters = {}) {
  let query = supabase
    .from('transactions')
    .select('*, category:categories(id,name,kind), from_account:accounts!transactions_from_account_id_fkey(id,name), to_account:accounts!transactions_to_account_id_fkey(id,name)')
    .order('occurred_at', { ascending: false })
    .order('id') // thứ tự ổn định khi phân trang

  if (filters.fromDate) {
    const start = filters.fromDate.length === 10 ? new Date(`${filters.fromDate}T00:00:00`).toISOString() : filters.fromDate
    query = query.gte('occurred_at', start)
  }
  if (filters.toDate) {
    const end = filters.toDate.length === 10 ? new Date(`${filters.toDate}T23:59:59.999`).toISOString() : filters.toDate
    query = query.lte('occurred_at', end)
  }
  if (filters.type) query = query.eq('type', filters.type)
  if (filters.categoryId) query = query.eq('category_id', filters.categoryId)
  if (filters.debtId) query = query.eq('debt_id', filters.debtId)
  if (filters.creditCardId) query = query.eq('credit_card_id', filters.creditCardId)
  if (filters.bnplAccountId) query = query.eq('bnpl_account_id', filters.bnplAccountId)
  if (filters.accountId) {
    query = query.or(`from_account_id.eq.${filters.accountId},to_account_id.eq.${filters.accountId}`)
  }
  if (filters.search) {
    // Tìm trong mô tả + ghi chú; nếu gõ số tiền ("50k", "1.5tr", "50.000") thì tìm cả số tiền khớp đúng.
    const raw = filters.search.trim()
    const quoted = `"%${raw.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}%"`
    const parts = [`description.ilike.${quoted}`, `note.ilike.${quoted}`]
    const amount = parseAmountSearch(raw)
    if (amount) parts.push(`amount.eq.${amount}`)
    query = query.or(parts.join(','))
  }
  if (filters.limit != null) {
    const from = filters.offset || 0
    query = query.range(from, from + filters.limit - 1)
  }

  const { data, error } = await query
  if (error) throw error
  return data
}

async function createTransactionUncached(tx) {
  const { data, error } = await supabase.from('transactions').insert(tx).select().single()
  if (error) throw error
  return data
}

// Lấy TẤT CẢ giao dịch khớp bộ lọc. Supabase/PostgREST mặc định chỉ trả tối đa 1000 dòng
// mỗi lần, nên phải phân trang — nếu không file sao lưu sẽ bị cắt cụt âm thầm.
const TX_PAGE_SIZE = 1000
async function getAllTransactionsUncached(filters = {}) {
  const all = []
  for (let offset = 0; ; offset += TX_PAGE_SIZE) {
    const page = await getTransactions({ ...filters, limit: TX_PAGE_SIZE, offset })
    all.push(...page)
    if (page.length < TX_PAGE_SIZE) break
  }
  return all
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Lấy các giao dịch hiện có theo danh sách id (dùng khi import để biết dòng nào đã tồn tại).
export async function getTransactionsByIds(ids) {
  const unique = [...new Set((ids || []).filter((id) => typeof id === 'string' && UUID_RE.test(id)))]
  const rows = []
  for (let i = 0; i < unique.length; i += 100) {
    const { data, error } = await supabase.from('transactions').select('*').in('id', unique.slice(i, i + 100))
    if (error) throw error
    rows.push(...data)
  }
  return rows
}

// Thêm nhiều giao dịch trong một lần gọi (import số lượng lớn).
async function createTransactionsUncached(rows) {
  if (!rows || rows.length === 0) return []
  const { data, error } = await supabase.from('transactions').insert(rows).select()
  if (error) throw error
  return data
}

async function updateTransactionUncached(id, patch) {
  const { data, error } = await supabase.from('transactions').update(patch).eq('id', id).select().single()
  if (error) throw error

  // Giao dịch mua trả góp: tên/ghi chú của kế hoạch là bản sao lúc tạo, nên đồng bộ khi sửa.
  // (Số tiền và ngày mua KHÔNG đồng bộ vì các kỳ góp đã được tạo sẵn — muốn đổi thì tạo lại kế hoạch.)
  if (data?.installment_plan_id && data.type === 'bnpl_charge' && ('description' in patch || 'note' in patch)) {
    const planPatch = {}
    if ('description' in patch) planPatch.name = data.description?.trim() || 'Mua trả góp'
    if ('note' in patch) planPatch.note = data.note ?? null
    const { error: planErr } = await supabase.from('installment_plans').update(planPatch).eq('id', data.installment_plan_id)
    if (planErr) throw planErr
  }
  return data
}

async function deleteTransactionUncached(id) {
  const { error } = await supabase.from('transactions').delete().eq('id', id)
  if (error) throw error
}

// ---------------------------------------------------------------------------
// Debts
// ---------------------------------------------------------------------------
async function getDebtBalancesUncached() {
  const { data, error } = await supabase.from('debt_balances').select('*').order('due_date')
  if (error) throw error
  return data
}

async function createDebtUncached(debt) {
  const { data, error } = await supabase.from('debts').insert(debt).select().single()
  if (error) throw error
  return data
}

async function updateDebtUncached(id, patch) {
  const { data, error } = await supabase.from('debts').update(patch).eq('id', id).select().single()
  if (error) throw error
  return data
}

async function deleteDebtUncached(id) {
  const { error } = await supabase.from('debts').delete().eq('id', id)
  if (error) throw error
}

export async function getDebtPayments(debtId) {
  const { data, error } = await supabase
    .from('debt_payments').select('*').eq('debt_id', debtId).order('paid_at', { ascending: false })
  if (error) throw error
  return data
}

// Records a repayment AND the matching cash-movement transaction together.
async function recordDebtPaymentUncached({ userId, debt, amount, accountId, note }) {
  const { error: payErr } = await supabase.from('debt_payments').insert({
    user_id: userId, debt_id: debt.debt_id, amount, note,
  })
  if (payErr) throw payErr

  const isCollect = debt.direction === 'owed_to_me'
  const tx = {
    user_id: userId,
    type: isCollect ? 'debt_collect' : 'debt_repay',
    amount,
    debt_id: debt.debt_id,
    description: isCollect ? `${debt.person_name} trả nợ` : `Trả nợ cho ${debt.person_name}`,
    note,
  }
  if (isCollect) tx.to_account_id = accountId
  else tx.from_account_id = accountId

  const { error: txErr } = await supabase.from('transactions').insert(tx)
  if (txErr) throw txErr
}

// Adds principal to an existing debt ("nợ thêm" / "cho mượn thêm") and optionally
// records the matching cash-movement transaction. Rolls back principal if tx fails.
async function addDebtPrincipalUncached({ userId, debt, amount, accountId, note }) {
  const prevPrincipal = Number(debt.principal_amount)
  const nextPrincipal = prevPrincipal + Number(amount)
  const { error: updErr } = await supabase
    .from('debts')
    .update({ principal_amount: nextPrincipal })
    .eq('id', debt.debt_id)
  if (updErr) throw updErr

  if (accountId) {
    const isLend = debt.direction === 'owed_to_me'
    const tx = {
      user_id: userId,
      type: isLend ? 'debt_lend' : 'debt_borrow',
      amount: Number(amount),
      debt_id: debt.debt_id,
      description: isLend ? `Cho ${debt.person_name} mượn thêm` : `Vay thêm từ ${debt.person_name}`,
      note: note || null,
    }
    if (isLend) tx.from_account_id = accountId
    else tx.to_account_id = accountId

    const { error: txErr } = await supabase.from('transactions').insert(tx)
    if (txErr) {
      await supabase.from('debts').update({ principal_amount: prevPrincipal }).eq('id', debt.debt_id)
      throw txErr
    }
  }
}

// Merges 2+ debt records for the same person & direction into the first record:
// moves all debt_payments and transactions to the target debt, sums principal_amount,
// then deletes the redundant debt rows.
async function mergeDuplicateDebtsUncached(group) {
  if (!group || group.length < 2) return
  const [target, ...others] = group
  const otherIds = others.map((d) => d.debt_id)
  const totalPrincipal = group.reduce((sum, d) => sum + Number(d.principal_amount), 0)

  const { error: payErr } = await supabase
    .from('debt_payments')
    .update({ debt_id: target.debt_id })
    .in('debt_id', otherIds)
  if (payErr) throw payErr

  const { error: txErr } = await supabase
    .from('transactions')
    .update({ debt_id: target.debt_id })
    .in('debt_id', otherIds)
  if (txErr) throw txErr

  const { error: updErr } = await supabase
    .from('debts')
    .update({ principal_amount: totalPrincipal })
    .eq('id', target.debt_id)
  if (updErr) throw updErr

  const { error: delErr } = await supabase
    .from('debts')
    .delete()
    .in('id', otherIds)
  if (delErr) throw delErr
}

// ---------------------------------------------------------------------------
// Credit cards
// ---------------------------------------------------------------------------
// Bảng gốc (có statement_day, due_day, note) — view credit_card_balances không có các cột này.
async function getCreditCardsUncached() {
  const { data, error } = await supabase.from('credit_cards').select('*')
  if (error) throw error
  return data
}

async function getCreditCardBalancesUncached() {
  const { data, error } = await supabase.from('credit_card_balances').select('*')
  if (error) throw error
  return data
}

async function createCreditCardUncached(card) {
  const { data, error } = await supabase.from('credit_cards').insert(card).select().single()
  if (error) throw error
  return data
}

async function updateCreditCardUncached(id, patch) {
  const { data, error } = await supabase.from('credit_cards').update(patch).eq('id', id).select().single()
  if (error) throw error
  return data
}

async function deleteCreditCardUncached(id) {
  const { error } = await supabase.from('credit_cards').delete().eq('id', id)
  if (error) throw error
}

// ---------------------------------------------------------------------------
// Recurring payments
// ---------------------------------------------------------------------------
async function getRecurringPaymentsUncached() {
  const { data, error } = await supabase
    .from('recurring_payments').select('*, account:accounts(name), category:categories(name)')
    .order('next_due_date')
  if (error) throw error
  return data
}

async function createRecurringPaymentUncached(rp) {
  const { data, error } = await supabase.from('recurring_payments').insert(rp).select().single()
  if (error) throw error
  return data
}

async function updateRecurringPaymentUncached(id, patch) {
  const { data, error } = await supabase.from('recurring_payments').update(patch).eq('id', id).select().single()
  if (error) throw error
  return data
}

async function deleteRecurringPaymentUncached(id) {
  const { error } = await supabase.from('recurring_payments').delete().eq('id', id)
  if (error) throw error
}

export function computeNextDueDate(currentDue, frequency, intervalDays) {
  const d = new Date(currentDue)
  switch (frequency) {
    case 'daily': d.setDate(d.getDate() + 1); break
    case 'weekly': d.setDate(d.getDate() + 7); break
    case 'monthly': d.setMonth(d.getMonth() + 1); break
    case 'yearly': d.setFullYear(d.getFullYear() + 1); break
    case 'custom': d.setDate(d.getDate() + (intervalDays || 30)); break
    default: d.setMonth(d.getMonth() + 1)
  }
  return d.toISOString().slice(0, 10)
}

// Marks a recurring payment as paid today: creates the expense transaction
// and advances next_due_date, in one call.
async function markRecurringPaymentPaidUncached(userId, rp) {
  const { error: txErr } = await supabase.from('transactions').insert({
    user_id: userId,
    type: 'expense',
    amount: rp.amount,
    from_account_id: rp.account_id,
    category_id: rp.category_id,
    description: rp.name,
    recurring_payment_id: rp.id,
  })
  if (txErr) throw txErr

  const nextDue = computeNextDueDate(rp.next_due_date, rp.frequency, rp.interval_days)
  return updateRecurringPayment(rp.id, { next_due_date: nextDue })
}

// ---------------------------------------------------------------------------
// Savings goals
// ---------------------------------------------------------------------------
async function getSavingsGoalsUncached() {
  const { data, error } = await supabase.from('savings_goals').select('*, account:accounts(name, opening_balance)')
  if (error) throw error
  return data
}

async function createSavingsGoalUncached(goal) {
  const { data, error } = await supabase.from('savings_goals').insert(goal).select().single()
  if (error) throw error
  return data
}

async function updateSavingsGoalUncached(id, patch) {
  const { data, error } = await supabase.from('savings_goals').update(patch).eq('id', id).select().single()
  if (error) throw error
  return data
}

async function deleteSavingsGoalUncached(id) {
  const { error } = await supabase.from('savings_goals').delete().eq('id', id)
  if (error) throw error
}

// ---------------------------------------------------------------------------
// Budgets (ngân sách theo tháng)
// ---------------------------------------------------------------------------
async function getBudgetsUncached() {
  const { data, error } = await supabase
    .from('budgets')
    .select('*, category:categories(id,name,kind)')
    .eq('period', 'month')
    .order('period_start', { ascending: false })
  if (error) throw error
  return data
}

async function createBudgetUncached(budget) {
  const { data, error } = await supabase.from('budgets').insert({ period: 'month', ...budget }).select().single()
  if (error) throw error
  return data
}

async function updateBudgetUncached(id, patch) {
  const { data, error } = await supabase
    .from('budgets')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id).select().single()
  if (error) throw error
  return data
}

async function deleteBudgetUncached(id) {
  const { error } = await supabase.from('budgets').delete().eq('id', id)
  if (error) throw error
}

// ---------------------------------------------------------------------------
// Net worth summary (view)
// ---------------------------------------------------------------------------
export async function getNetWorthSummary() {
  const { data, error } = await supabase.from('net_worth_summary').select('*').maybeSingle()
  if (error) throw error
  return data
}

// ---------------------------------------------------------------------------
// Shopee trả sau (BNPL) — hạn mức
// ---------------------------------------------------------------------------
async function getBnplBalancesUncached() {
  const { data, error } = await supabase.from('bnpl_balances').select('*').order('name')
  if (error) throw error
  return data
}

async function createBnplAccountUncached(account) {
  const { data, error } = await supabase.from('bnpl_accounts').insert(account).select().single()
  if (error) throw error
  return data
}

async function updateBnplAccountUncached(id, patch) {
  const { data, error } = await supabase.from('bnpl_accounts').update(patch).eq('id', id).select().single()
  if (error) throw error
  return data
}

async function deleteBnplAccountUncached(id) {
  const { error } = await supabase.from('bnpl_accounts').delete().eq('id', id)
  if (error) throw error
}

// ---------------------------------------------------------------------------
// Trả góp
// ---------------------------------------------------------------------------
// Cộng n tháng vào "YYYY-MM-DD", kẹp ngày cuối tháng (31/1 + 1 tháng = 28/2).
export function addMonthsISO(iso, n) {
  const [y, m, d] = iso.split('-').map(Number)
  const target = new Date(y, m - 1 + n, 1)
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
  target.setDate(Math.min(d, lastDay))
  return localISO(target)
}

async function getInstallmentPlansUncached() {
  const { data, error } = await supabase
    .from('installment_plan_summary').select('*')
    .order('next_due_date', { ascending: true, nullsFirst: false })
  if (error) throw error
  return data
}

// opts: { planId, unpaidOnly }
async function getInstallmentPaymentsUncached({ planId, unpaidOnly } = {}) {
  let query = supabase
    .from('installment_payments')
    .select('*, plan:installment_plans(id,name,months,bnpl_account_id)')
    .order('due_date')
  if (planId) query = query.eq('plan_id', planId)
  if (unpaidOnly) query = query.is('paid_at', null)
  const { data, error } = await query
  if (error) throw error
  return data
}

// Tạo kế hoạch + các kỳ + giao dịch "mua bằng trả sau" (ghi nhận chi tiêu, chưa trừ tiền thật).
// Kỳ 1 nằm trong hóa đơn chứa ngày mua (hạn trả ngày 10 tháng sau ngày chốt), các kỳ sau mỗi
// tháng một hóa đơn. firstDueDate (nếu có) được đưa về ngày 10 gần nhất phía sau.
// Phần dư do làm tròn dồn vào kỳ cuối.
async function createInstallmentPlanUncached({
  userId, bnplAccountId, name, totalAmount, months, feeTotal = 0,
  firstDueDate, occurredAt, categoryId = null, note = null,
}) {
  const purchaseDate = occurredAt ? new Date(occurredAt) : new Date()
  const firstBill = firstDueDate ? billForDueDate(firstDueDate) : billForDate(localISO(purchaseDate))
  const first = firstBill.dueDate
  const total = Number(totalAmount)
  const fee = Number(feeTotal) || 0

  const { data: plan, error: planErr } = await supabase.from('installment_plans').insert({
    user_id: userId, bnpl_account_id: bnplAccountId, name,
    total_amount: total, months, fee_total: fee,
    monthly_amount: Math.round((total + fee) / months),
    first_due_date: first, purchased_at: purchaseDate.toISOString(), note,
  }).select().single()
  if (planErr) throw planErr

  const principalBase = Math.floor(total / months)
  const feeBase = Math.floor(fee / months)
  const rows = Array.from({ length: months }, (_, i) => {
    const last = i === months - 1
    return {
      user_id: userId, plan_id: plan.id, period_no: i + 1,
      due_date: addBillMonths(firstBill, i).dueDate,
      principal_amount: last ? total - principalBase * (months - 1) : principalBase,
      fee_amount: last ? fee - feeBase * (months - 1) : feeBase,
    }
  })

  const { error: payErr } = await supabase.from('installment_payments').insert(rows)
  if (payErr) {
    await supabase.from('installment_plans').delete().eq('id', plan.id)
    throw payErr
  }

  const { error: txErr } = await supabase.from('transactions').insert({
    user_id: userId, type: 'bnpl_charge', amount: total,
    occurred_at: purchaseDate.toISOString(),
    bnpl_account_id: bnplAccountId, installment_plan_id: plan.id,
    category_id: categoryId, description: name, note,
  })
  if (txErr) {
    await supabase.from('installment_plans').delete().eq('id', plan.id) // cascade xoá các kỳ
    throw txErr
  }
  return plan
}

// ---------------------------------------------------------------------------
// Hóa đơn theo kỳ (chốt ngày 24, hạn 10 tháng sau, trả cả hóa đơn một lần)
// ---------------------------------------------------------------------------
// Các hóa đơn ĐÃ thanh toán của một hạn mức (mỗi dòng bnpl_bills = một hóa đơn đã trả).
export async function getBnplBills(bnplAccountId) {
  const { data, error } = await supabase.from('bnpl_bills').select('*').eq('bnpl_account_id', bnplAccountId)
  if (error) throw error
  return data
}

// Thanh toán cả hóa đơn: 1 giao dịch bnpl_payment trừ tiền tài khoản thật,
// 1 dòng bnpl_bills đánh dấu đã trả, và đánh dấu các kỳ trả góp trong hóa đơn là đã trả.
// bill = một phần tử của buildBnplBills(). Lỗi ở bước nào thì hoàn tác các bước trước.
async function payBillUncached({ userId, account, bill, accountId }) {
  if (bill.paid || bill.payable <= 0) throw new Error('Hóa đơn này không còn khoản nào cần thanh toán.')
  const installmentIds = bill.items.filter((i) => i.kind === 'installment' && !i.paid).map((i) => i.refId)
  const paidAt = new Date().toISOString()

  const { data: tx, error: txErr } = await supabase.from('transactions').insert({
    user_id: userId, type: 'bnpl_payment', amount: bill.payable,
    from_account_id: accountId, bnpl_account_id: account.bnpl_id,
    description: `Thanh toán hóa đơn trả sau tháng ${bill.month}/${bill.year}`,
  }).select().single()
  if (txErr) throw txErr

  const { data: billRow, error: billErr } = await supabase.from('bnpl_bills').insert({
    user_id: userId, bnpl_account_id: account.bnpl_id, bill_key: bill.key,
    paid_at: paidAt, paid_amount: bill.payable, transaction_id: tx.id,
  }).select().single()
  if (billErr) {
    await supabase.from('transactions').delete().eq('id', tx.id)
    throw billErr
  }

  if (installmentIds.length > 0) {
    const { error: upErr } = await supabase.from('installment_payments')
      .update({ paid_at: paidAt, transaction_id: tx.id })
      .in('id', installmentIds)
    if (upErr) {
      await supabase.from('bnpl_bills').delete().eq('id', billRow.id)
      await supabase.from('transactions').delete().eq('id', tx.id)
      throw upErr
    }
  }
  return tx
}

// Xoá kế hoạch kèm mọi giao dịch liên quan (mua + các kỳ đã trả) để số dư/hạn mức về đúng.
async function deleteInstallmentPlanUncached(planId) {
  const { error: txErr } = await supabase.from('transactions').delete().eq('installment_plan_id', planId)
  if (txErr) throw txErr
  const { error } = await supabase.from('installment_plans').delete().eq('id', planId)
  if (error) throw error
}

// ---------------------------------------------------------------------------
// Notifications (lưu trạng thái đã đọc của cảnh báo; nội dung cảnh báo tính ở lib/alerts.js)
// ---------------------------------------------------------------------------
export async function getNotifications() {
  const since = new Date(); since.setDate(since.getDate() - 90)
  const { data, error } = await supabase
    .from('notifications').select('*')
    .gte('created_at', since.toISOString())
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

// Thêm các cảnh báo mới chưa có trong bảng (khớp theo cột `type` = key của cảnh báo).
export async function syncNotifications(userId, alerts, existing) {
  const known = new Set(existing.map((n) => n.type))
  const rows = alerts.filter((a) => !known.has(a.key)).map((a) => ({
    user_id: userId, type: a.key, title: a.title, message: a.message,
    related_table: a.relatedTable || null, related_id: a.relatedId || null,
  }))
  if (rows.length === 0) return []
  const { data, error } = await supabase.from('notifications').insert(rows).select()
  if (error) throw error
  return data
}

export async function markNotificationsRead(ids) {
  if (!ids.length) return
  const { error } = await supabase.from('notifications').update({ is_read: true }).in('id', ids)
  if (error) throw error
}

// Dọn thông báo cũ hơn 90 ngày.
export async function pruneNotifications() {
  const before = new Date(); before.setDate(before.getDate() - 90)
  await supabase.from('notifications').delete().lt('created_at', before.toISOString())
}

// ---------------------------------------------------------------------------
// Transaction templates (mẫu giao dịch hay dùng) — cần chạy migration 0006
// ---------------------------------------------------------------------------
async function getTransactionTemplatesUncached() {
  const { data, error } = await supabase
    .from('transaction_templates').select('*')
    .order('sort_order').order('created_at')
  if (error) throw error
  return data
}

async function createTransactionTemplateUncached(row) {
  const { data, error } = await supabase.from('transaction_templates').insert(row).select().single()
  if (error) throw error
  return data
}

async function deleteTransactionTemplateUncached(id) {
  const { error } = await supabase.from('transaction_templates').delete().eq('id', id)
  if (error) throw error
}

// Các hàm ghi (xóa cache trước và sau khi ghi).
export const createAccount = mutation(createAccountUncached)
export const updateAccount = mutation(updateAccountUncached)
export const deleteAccount = mutation(deleteAccountUncached)
export const ensureDefaultCategories = mutation(ensureDefaultCategoriesUncached)
export const createCategory = mutation(createCategoryUncached)
export const updateCategory = mutation(updateCategoryUncached)
export const deleteCategory = mutation(deleteCategoryUncached)
export const createTransaction = mutation(createTransactionUncached)
export const createTransactions = mutation(createTransactionsUncached)
export const updateTransaction = mutation(updateTransactionUncached)
export const deleteTransaction = mutation(deleteTransactionUncached)
export const createDebt = mutation(createDebtUncached)
export const updateDebt = mutation(updateDebtUncached)
export const deleteDebt = mutation(deleteDebtUncached)
export const recordDebtPayment = mutation(recordDebtPaymentUncached)
export const addDebtPrincipal = mutation(addDebtPrincipalUncached)
export const mergeDuplicateDebts = mutation(mergeDuplicateDebtsUncached)
export const createCreditCard = mutation(createCreditCardUncached)
export const updateCreditCard = mutation(updateCreditCardUncached)
export const deleteCreditCard = mutation(deleteCreditCardUncached)
export const createRecurringPayment = mutation(createRecurringPaymentUncached)
export const updateRecurringPayment = mutation(updateRecurringPaymentUncached)
export const deleteRecurringPayment = mutation(deleteRecurringPaymentUncached)
export const markRecurringPaymentPaid = mutation(markRecurringPaymentPaidUncached)
export const createSavingsGoal = mutation(createSavingsGoalUncached)
export const updateSavingsGoal = mutation(updateSavingsGoalUncached)
export const deleteSavingsGoal = mutation(deleteSavingsGoalUncached)
export const createBudget = mutation(createBudgetUncached)
export const updateBudget = mutation(updateBudgetUncached)
export const deleteBudget = mutation(deleteBudgetUncached)
export const createBnplAccount = mutation(createBnplAccountUncached)
export const updateBnplAccount = mutation(updateBnplAccountUncached)
export const deleteBnplAccount = mutation(deleteBnplAccountUncached)
export const createInstallmentPlan = mutation(createInstallmentPlanUncached)
export const payBill = mutation(payBillUncached)
export const deleteInstallmentPlan = mutation(deleteInstallmentPlanUncached)
export const createTransactionTemplate = mutation(createTransactionTemplateUncached)
export const deleteTransactionTemplate = mutation(deleteTransactionTemplateUncached)

// Các hàm đọc có cache (định nghĩa gốc ở trên, tên ...Uncached).
export const getAccounts = (...args) => cached('getAccounts', args, () => getAccountsUncached(...args))
export const getAccountBalances = (...args) => cached('getAccountBalances', args, () => getAccountBalancesUncached(...args))
export const getCategories = (...args) => cached('getCategories', args, () => getCategoriesUncached(...args))
export const getDebtBalances = (...args) => cached('getDebtBalances', args, () => getDebtBalancesUncached(...args))
export const getCreditCards = (...args) => cached('getCreditCards', args, () => getCreditCardsUncached(...args))
export const getCreditCardBalances = (...args) => cached('getCreditCardBalances', args, () => getCreditCardBalancesUncached(...args))
export const getRecurringPayments = (...args) => cached('getRecurringPayments', args, () => getRecurringPaymentsUncached(...args))
export const getSavingsGoals = (...args) => cached('getSavingsGoals', args, () => getSavingsGoalsUncached(...args))
export const getBudgets = (...args) => cached('getBudgets', args, () => getBudgetsUncached(...args))
export const getBnplBalances = (...args) => cached('getBnplBalances', args, () => getBnplBalancesUncached(...args))
export const getInstallmentPlans = (...args) => cached('getInstallmentPlans', args, () => getInstallmentPlansUncached(...args))
export const getInstallmentPayments = (...args) => cached('getInstallmentPayments', args, () => getInstallmentPaymentsUncached(...args))
export const getTransactionTemplates = (...args) => cached('getTransactionTemplates', args, () => getTransactionTemplatesUncached(...args))
export const getTransactions = (...args) => cached('getTransactions', args, () => getTransactionsUncached(...args))
export const getAllTransactions = (...args) => cached('getAllTransactions', args, () => getAllTransactionsUncached(...args))

// ---------------------------------------------------------------------------
// Thu/chi tuần-tháng-năm cộng sẵn trên Postgres (migration 0008: hàm period_totals)
// ---------------------------------------------------------------------------
export async function getPeriodTotals({ weekStart, monthStart, yearStart, now = new Date() }) {
  const { data, error } = await supabase.rpc('period_totals', {
    p_week_start: weekStart.toISOString(),
    p_month_start: monthStart.toISOString(),
    p_year_start: yearStart.toISOString(),
    p_now: now.toISOString(),
  })
  if (error) throw error
  const out = { week: { income: 0, expense: 0 }, month: { income: 0, expense: 0 }, year: { income: 0, expense: 0 } }
  for (const row of data || []) out[row.period] = { income: Number(row.income) || 0, expense: Number(row.expense) || 0 }
  return out
}

// ---------------------------------------------------------------------------
// Quét ảnh hóa đơn -> gọi Edge Function `scan-receipt` (giữ API key Gemini phía server).
// Chỉ đọc ảnh, không ghi gì vào database; người dùng xem lại rồi mới lưu qua createTransaction.
// ---------------------------------------------------------------------------
export async function scanReceipt({ image, mimeType, accounts = [], categories = [], today }) {
  const { data, error } = await supabase.functions.invoke('scan-receipt', {
    body: {
      image, mimeType, today,
      accounts: accounts.filter((a) => a.is_active !== false).map((a) => ({ id: a.id, name: a.name, type: a.type })),
      categories: categories.map((c) => ({ id: c.id, name: c.name, kind: c.kind })),
    },
  })
  if (error) {
    // Lấy câu báo lỗi tiếng Việt mà hàm trả về (vd: hết lượt miễn phí) thay vì "non-2xx status code".
    let message = null
    try { message = (await error.context?.json?.())?.error } catch { /* body không phải JSON */ }
    if (!message && error.name === 'FunctionsFetchError') message = 'Không kết nối được tới hàm quét ảnh (đã triển khai scan-receipt chưa?)'
    throw new Error(message || error.message || 'Quét ảnh thất bại')
  }
  return data
}
