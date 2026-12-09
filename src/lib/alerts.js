import {
  localISO, daysUntil, dueUrgency, describeDue, installmentStatus,
  computeBudgetProgress, creditCardDueInfo,
} from './calculations.js'
import { formatVND, formatDate } from './formatters.js'

// Gom mọi cảnh báo của app thành một danh sách thống nhất cho chuông thông báo.
// Hàm thuần (không gọi DB) để dễ kiểm thử. Mỗi cảnh báo có `key` ổn định: cùng một
// sự việc (vd khoản tiền nhà kỳ 05/01) luôn ra cùng key, nên trạng thái "đã đọc"
// lưu trong bảng notifications không bị mất khi tải lại trang.
//
// level: 'danger' (quá hạn / vượt) | 'warning' (sắp đến hạn / sắp chạm ngưỡng)
export function buildAlerts({
  debtBalances = [], recurring = [], installments = [], bnplBalances = [],
  budgets = [], categories = [], monthTransactions = [], creditCards = [],
  today = localISO(),
} = {}) {
  const alerts = []
  const push = (a) => alerts.push(a)

  for (const d of debtBalances) {
    if (d.status === 'paid' || !d.due_date) continue
    const days = daysUntil(d.due_date, today)
    const u = dueUrgency(days, 7)
    if (u === 'upcoming') continue
    push({
      key: `debt:${d.debt_id}:${d.due_date}`,
      level: u === 'overdue' ? 'danger' : 'warning',
      title: d.direction === 'owed_to_me' ? `${d.person_name} nợ bạn` : `Bạn nợ ${d.person_name}`,
      message: `${describeDue(days)} (${formatDate(d.due_date)}) — còn ${formatVND(d.remaining_amount)}`,
      link: '/debts', relatedTable: 'debts', relatedId: d.debt_id, sortDays: days,
    })
  }

  for (const r of recurring) {
    if (r.status !== 'active' || !r.next_due_date) continue
    const days = daysUntil(r.next_due_date, today)
    const u = dueUrgency(days, 3)
    if (u === 'upcoming') continue
    push({
      key: `recurring:${r.id}:${r.next_due_date}`,
      level: u === 'overdue' ? 'danger' : 'warning',
      title: r.name,
      message: `${describeDue(days)} (${formatDate(r.next_due_date)}) — ${formatVND(r.amount)}`,
      link: '/recurring', relatedTable: 'recurring_payments', relatedId: r.id, sortDays: days,
    })
  }

  for (const p of installments) {
    const s = installmentStatus(p, today)
    if (s !== 'overdue' && s !== 'soon') continue
    const days = daysUntil(p.due_date, today)
    push({
      key: `installment:${p.id}`,
      level: s === 'overdue' ? 'danger' : 'warning',
      title: `Trả góp “${p.plan?.name || ''}” kỳ ${p.period_no}/${p.plan?.months ?? '?'}`,
      message: `${describeDue(days)} (${formatDate(p.due_date)}) — ${formatVND(p.amount)}`,
      link: '/installments', relatedTable: 'installment_payments', relatedId: p.id, sortDays: days,
    })
  }

  for (const c of creditCards) {
    const info = creditCardDueInfo(c, today)
    if (!info || info.urgency === 'upcoming') continue
    push({
      key: `card:${c.credit_card_id || c.id}:${info.dueDate}`,
      level: info.urgency === 'soon' ? 'warning' : 'danger',
      title: `Thẻ ${c.name}`,
      message: `Hạn trả ${formatDate(info.dueDate)} (${describeDue(info.days).toLowerCase()}) — dư nợ ${formatVND(c.used_balance)}`,
      link: '/credit-cards', relatedTable: 'credit_cards', relatedId: c.credit_card_id || c.id, sortDays: info.days,
    })
  }

  for (const b of bnplBalances) {
    if (!(b.credit_limit > 0) || b.used_balance / b.credit_limit < 0.8) continue
    const pct = Math.round((b.used_balance / b.credit_limit) * 100)
    push({
      key: `bnpl-limit:${b.bnpl_id}:${today.slice(0, 7)}`,
      level: pct >= 100 ? 'danger' : 'warning',
      title: `${b.name} đã dùng ${pct}% hạn mức`,
      message: `Còn ${formatVND(b.available_balance ?? b.credit_limit - b.used_balance)}`,
      link: '/bnpl', relatedTable: 'bnpl_accounts', relatedId: b.bnpl_id, sortDays: 99,
    })
  }

  const [y, m] = today.split('-').map(Number)
  const { items } = computeBudgetProgress(budgets, monthTransactions, new Date(y, m - 1, 15))
  for (const i of items) {
    if (i.status === 'ok') continue
    const name = i.categoryId ? categories.find((c) => c.id === i.categoryId)?.name || 'Danh mục' : 'Tổng chi tiêu tháng'
    push({
      // Key theo tháng + mức (cảnh báo 80% và vượt 100% là 2 thông báo khác nhau).
      key: `budget:${i.budget.id}:${today.slice(0, 7)}:${i.status}`,
      level: i.status === 'over' ? 'danger' : 'warning',
      title: `Ngân sách “${name}”`,
      message: i.status === 'over'
        ? `Đã vượt ${formatVND(-i.remaining)} (${i.pct.toFixed(0)}%)`
        : `Đã dùng ${i.pct.toFixed(0)}% — còn ${formatVND(i.remaining)}`,
      link: '/budgets', relatedTable: 'budgets', relatedId: i.budget.id, sortDays: 50,
    })
  }

  // Nguy cấp lên trước, rồi theo hạn gần nhất.
  return alerts.sort((a, b) => (a.level === b.level ? 0 : a.level === 'danger' ? -1 : 1) || a.sortDays - b.sortDays)
}
