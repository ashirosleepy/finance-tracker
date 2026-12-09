import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  computeAssetTotals,
  computeLiabilityTotals,
  computeNetWorth,
  totalIncome,
  totalExpense,
  expenseByCategory,
  computeBnplTotals,
  buildBnplBills,
  findDuplicateDebtGroups,
  computeBudgetProgress,
  daysUntil,
  dueUrgency,
  nextMonthlyDate,
  creditCardDueInfo,
  parseAmountSearch,
  savingsGoalProgress,
  compareMonthlySpending,
  templateFromPayload,
  templateToTransaction,
} from '../src/lib/calculations.js'
import { buildAlerts } from '../src/lib/alerts.js'
import { billOf, billForDate, snapDueDate, billForDueDate } from '../src/lib/shopeeBill.js'
import {
  formatVND,
  TRANSACTION_TYPE_LABELS,
  INSTALLMENT_STATUS_LABELS,
  PLAN_STATUS_LABELS,
} from '../src/lib/formatters.js'

describe('Asset, Liability & Net Worth calculations', () => {
  it('computes liquid, savings, liabilities, and net worth accurately', () => {
    const accounts = [
      { type: 'bank', current_balance: 10_000_000 },
      { type: 'ewallet', current_balance: 1_500_000 },
      { type: 'cash', current_balance: 500_000 },
      { type: 'savings', current_balance: 20_000_000 },
    ]
    const assets = computeAssetTotals(accounts)
    assert.equal(assets.liquidTotal, 12_000_000)
    assert.equal(assets.realAssetsTotal, 32_000_000)

    const debts = [
      { direction: 'i_owe', remaining_amount: 3_000_000 },
      { direction: 'owed_to_me', remaining_amount: 2_000_000 },
    ]
    const cards = [{ used_balance: 1_000_000 }]
    const bnpl = [{ credit_limit: 5_000_000, used_balance: 1_000_000 }]

    const liabilities = computeLiabilityTotals(debts, cards, bnpl)
    assert.equal(liabilities.debtIOwe, 3_000_000)
    assert.equal(liabilities.debtOwedToMe, 2_000_000)
    assert.equal(liabilities.creditCardDebt, 1_000_000)
    assert.equal(liabilities.bnplDebt, 1_000_000)
    assert.equal(liabilities.totalLiabilities, 5_000_000)

    const netWorth = computeNetWorth(assets.realAssetsTotal, liabilities.debtOwedToMe, liabilities.totalLiabilities)
    assert.equal(netWorth, 29_000_000)
  })
})

describe('Income & Expense aggregation', () => {
  const start = new Date('2026-12-01T00:00:00')
  const end = new Date('2026-12-31T23:59:59')
  const txs = [
    { type: 'income', amount: 15_000_000, occurred_at: '2026-12-05T10:00:00' },
    { type: 'expense', amount: 200_000, occurred_at: '2026-12-06T12:00:00', category: { name: 'Ăn uống' } },
    { type: 'credit_card_charge', amount: 500_000, occurred_at: '2026-12-07T14:00:00', category: { name: 'Mua sắm' } },
    { type: 'bnpl_charge', amount: 300_000, occurred_at: '2026-12-08T09:00:00', category: { name: 'Ăn uống' } },
    { type: 'bnpl_payment', amount: 300_000, occurred_at: '2026-12-10T09:00:00' },
    { type: 'transfer', amount: 1_000_000, occurred_at: '2026-12-10T09:00:00' },
    { type: 'expense', amount: 999_000, occurred_at: '2026-11-28T09:00:00', category: { name: 'Ăn uống' } },
  ]

  it('counts only income for totalIncome and real spending types for totalExpense', () => {
    assert.equal(totalIncome(txs, start, end), 15_000_000)
    assert.equal(totalExpense(txs, start, end), 1_000_000)
  })

  it('groups expenses by category within range', () => {
    const byCat = expenseByCategory(txs, start, end)
    assert.deepEqual(byCat, [
      { name: 'Ăn uống', value: 500_000 },
      { name: 'Mua sắm', value: 500_000 },
    ])
  })
})

describe('BNPL billing rules & buildBnplBills', () => {
  it('assigns statement and due dates including December rollover', () => {
    const dec = billOf(2026, 12)
    assert.equal(dec.key, '2026-12')
    assert.equal(dec.statementDate, '2026-12-24')
    assert.equal(dec.dueDate, '2027-01-10')

    assert.equal(billForDate('2026-12-24').key, '2026-12')
    assert.equal(billForDate('2026-12-25').key, '2027-01')
    assert.equal(snapDueDate('2026-12-05'), '2026-12-10')
    assert.equal(snapDueDate('2026-12-15'), '2027-01-10')
    assert.equal(billForDueDate('2027-01-10').key, '2026-12')
  })

  it('builds bills combining charges and installment periods', () => {
    const bills = buildBnplBills({
      today: '2026-12-08',
      charges: [
        { id: 'c1', amount: 400_000, occurred_at: '2026-12-02T10:00:00', description: 'Đồ gia dụng' },
        { id: 'c2', amount: 3_000_000, occurred_at: '2026-12-03T10:00:00', installment_plan_id: 'p1' },
      ],
      installmentPayments: [
        { id: 'ip1', period_no: 1, due_date: '2027-01-10', principal_amount: 1_000_000, fee_amount: 0, plan: { name: 'Laptop', months: 3 } },
        { id: 'ip2', period_no: 2, due_date: '2027-02-10', principal_amount: 1_000_000, fee_amount: 0, plan: { name: 'Laptop', months: 3 } },
      ],
      billRows: [],
    })

    const decBill = bills.find((b) => b.key === '2026-12')
    const janBill = bills.find((b) => b.key === '2027-01')
    assert.ok(decBill && janBill)
    assert.equal(decBill.total, 1_400_000)
    assert.equal(decBill.upcoming, false)
    assert.equal(janBill.total, 1_000_000)
    assert.equal(janBill.upcoming, true)
  })

  it('computes BNPL totals safely when empty', () => {
    assert.deepEqual(computeBnplTotals([]), { totalLimit: 0, used: 0, available: 0, pct: 0 })
  })
})

describe('Formatters & Labels', () => {
  it('formats VND and exposes BNPL & installment labels', () => {
    assert.ok(formatVND(1500000).includes('₫'))
    assert.equal(TRANSACTION_TYPE_LABELS.bnpl_charge, 'Mua trả sau')
    assert.equal(TRANSACTION_TYPE_LABELS.bnpl_payment, 'Trả nợ trả sau')
    assert.equal(INSTALLMENT_STATUS_LABELS.overdue, 'Quá hạn')
    assert.equal(PLAN_STATUS_LABELS.completed, 'Đã tất toán')
  })
})

describe('Duplicate debt detection', () => {
  it('groups debts with same direction and normalized person_name', () => {
    const groups = findDuplicateDebtGroups([
      { debt_id: '1', direction: 'i_owe', person_name: 'Kim Anh' },
      { debt_id: '2', direction: 'i_owe', person_name: ' kim anh ' },
      { debt_id: '3', direction: 'owed_to_me', person_name: 'Kim Anh' },
      { debt_id: '4', direction: 'i_owe', person_name: 'Minh' },
    ])
    assert.equal(groups.length, 1)
    assert.deepEqual(groups[0].map((d) => d.debt_id), ['1', '2'])
  })
})

describe('Budget progress', () => {
  const month = new Date(2026, 11, 15) // tháng 12/2026
  const tx = [
    { type: 'expense', category_id: 'food', amount: 900_000, occurred_at: '2026-12-03T05:00:00Z' },
    { type: 'credit_card_charge', category_id: 'food', amount: 300_000, occurred_at: '2026-12-10T05:00:00Z' },
    { type: 'bnpl_charge', category_id: 'shop', amount: 500_000, occurred_at: '2026-12-11T05:00:00Z' },
    { type: 'transfer', category_id: null, amount: 5_000_000, occurred_at: '2026-12-12T05:00:00Z' },
    { type: 'credit_card_payment', category_id: null, amount: 1_000_000, occurred_at: '2026-12-12T05:00:00Z' },
    { type: 'expense', category_id: 'food', amount: 777_000, occurred_at: '2026-11-20T05:00:00Z' }, // tháng trước
  ]

  it('counts only real expenses in the month and flags status', () => {
    const budgets = [
      { id: 'b1', category_id: 'food', period: 'month', period_start: '2026-10-01', amount: 1_000_000 },
      { id: 'b2', category_id: 'shop', period: 'month', period_start: '2026-12-01', amount: 600_000 },
      { id: 'b3', category_id: null, period: 'month', period_start: '2026-01-01', amount: 10_000_000 },
    ]
    const { items, totalSpent, unbudgetedSpent } = computeBudgetProgress(budgets, tx, month)
    assert.equal(totalSpent, 1_700_000)
    assert.equal(unbudgetedSpent, 0)
    assert.equal(items[0].categoryId, null) // ngân sách tổng đứng đầu
    const food = items.find((i) => i.categoryId === 'food')
    assert.equal(food.spent, 1_200_000)
    assert.equal(food.status, 'over')
    const shop = items.find((i) => i.categoryId === 'shop')
    assert.equal(shop.status, 'warning')
  })

  it('ignores budgets that start after the month and picks the newest active one', () => {
    const budgets = [
      { id: 'old', category_id: 'food', period: 'month', period_start: '2026-01-01', amount: 2_000_000 },
      { id: 'new', category_id: 'food', period: 'month', period_start: '2026-12-01', amount: 1_500_000 },
      { id: 'future', category_id: 'shop', period: 'month', period_start: '2027-01-01', amount: 100 },
    ]
    const { items, unbudgetedSpent } = computeBudgetProgress(budgets, tx, month)
    assert.equal(items.length, 1)
    assert.equal(items[0].budget.id, 'new')
    assert.equal(unbudgetedSpent, 500_000)
  })
})

describe('Due date reminders', () => {
  it('counts days and classifies urgency', () => {
    assert.equal(daysUntil('2026-12-12', '2026-12-09'), 3)
    assert.equal(daysUntil('2026-12-01', '2026-12-09'), -8)
    assert.equal(dueUrgency(-1), 'overdue')
    assert.equal(dueUrgency(0), 'today')
    assert.equal(dueUrgency(3), 'soon')
    assert.equal(dueUrgency(4), 'upcoming')
  })

  it('finds the next monthly date, clamping short months', () => {
    assert.equal(nextMonthlyDate(20, '2026-12-09'), '2026-12-20')
    assert.equal(nextMonthlyDate(9, '2026-12-09'), '2026-12-09')
    assert.equal(nextMonthlyDate(5, '2026-12-09'), '2027-01-05')
    assert.equal(nextMonthlyDate(31, '2027-02-10'), '2027-02-28')
  })

  it('only warns about a credit card that has a balance', () => {
    const card = { statement_day: 5, due_day: 12, used_balance: 2_000_000 }
    const info = creditCardDueInfo(card, '2026-12-09')
    assert.equal(info.dueDate, '2026-12-12')
    assert.equal(info.days, 3)
    assert.equal(info.urgency, 'soon')
    assert.equal(creditCardDueInfo({ ...card, used_balance: 0 }, '2026-12-09').urgency, 'upcoming')
  })
})

describe('Amount search parsing', () => {
  it('understands common Vietnamese amount formats', () => {
    assert.equal(parseAmountSearch('50000'), 50_000)
    assert.equal(parseAmountSearch('50.000'), 50_000)
    assert.equal(parseAmountSearch('1,250,000'), 1_250_000)
    assert.equal(parseAmountSearch('50k'), 50_000)
    assert.equal(parseAmountSearch('1.5tr'), 1_500_000)
    assert.equal(parseAmountSearch('2 triệu'), 2_000_000)
    assert.equal(parseAmountSearch('cà phê'), null)
    assert.equal(parseAmountSearch(''), null)
  })
})

describe('Savings goal progress', () => {
  it('computes percent, remaining and monthly saving needed', () => {
    const p = savingsGoalProgress({ target_amount: 12_000_000, target_date: '2027-05-31' }, 6_000_000, '2026-12-09')
    assert.equal(p.pct, 50)
    assert.equal(p.remaining, 6_000_000)
    assert.equal(p.monthsLeft, 6) // tháng 12 -> tháng 5, tính cả tháng hiện tại
    assert.equal(p.monthlyNeeded, 1_000_000)
  })
  it('handles reached, overdue and unlinked goals', () => {
    assert.equal(savingsGoalProgress({ target_amount: 5_000_000 }, 7_000_000).reached, true)
    assert.equal(savingsGoalProgress({ target_amount: 5_000_000, target_date: '2026-11-01' }, 1_000_000, '2026-12-09').overdue, true)
    assert.equal(savingsGoalProgress({ target_amount: 5_000_000 }, null), null)
  })
})

describe('Monthly spending comparison', () => {
  const tx = [
    { type: 'expense', category_id: 'food', category: { name: 'Ăn uống' }, amount: 300_000, occurred_at: '2026-12-05T05:00:00Z' },
    { type: 'expense', category_id: 'food', category: { name: 'Ăn uống' }, amount: 200_000, occurred_at: '2026-11-04T05:00:00Z' },
    { type: 'expense', category_id: 'food', category: { name: 'Ăn uống' }, amount: 999_000, occurred_at: '2026-11-25T05:00:00Z' }, // ngoài cùng kỳ
    { type: 'transfer', amount: 5_000_000, occurred_at: '2026-12-05T05:00:00Z' },
  ]
  it('compares the running month with the same period last month', () => {
    const r = compareMonthlySpending(tx, new Date(2026, 11, 1), new Date(2026, 11, 9, 12), [
      { id: 'b', category_id: 'food', period: 'month', period_start: '2026-01-01', amount: 1_000_000 },
    ])
    assert.equal(r.isCurrent, true)
    assert.equal(r.prevRange.end, '2026-11-09')
    const food = r.rows.find((x) => x.categoryId === 'food')
    assert.equal(food.current, 300_000)
    assert.equal(food.previous, 200_000)
    assert.equal(food.pct, 50)
    assert.equal(food.budget, 1_000_000)
  })
  it('compares a past month with the whole previous month', () => {
    const r = compareMonthlySpending(tx, new Date(2026, 10, 1), new Date(2026, 11, 9))
    assert.equal(r.isCurrent, false)
    assert.equal(r.total.current, 1_199_000)
  })
})

describe('Transaction templates', () => {
  it('round-trips a complete expense template into a transaction', () => {
    const tpl = templateFromPayload({ type: 'expense', amount: 35_000, from_account_id: 'momo', category_id: 'cafe', description: 'Cà phê' }, ' Cà phê sáng ', 'u1')
    assert.equal(tpl.name, 'Cà phê sáng')
    const tx = templateToTransaction({ ...tpl, id: 't1' }, 'u1', '2026-12-09T01:00:00.000Z')
    assert.equal(tx.amount, 35_000)
    assert.equal(tx.from_account_id, 'momo')
    assert.equal(tx.category_id, 'cafe')
    assert.equal(tx.description, 'Cà phê')
  })
  it('refuses one-tap when amount or required account is missing', () => {
    assert.equal(templateToTransaction({ type: 'expense', amount: null, from_account_id: 'a' }, 'u1'), null)
    assert.equal(templateToTransaction({ type: 'transfer', amount: 100, from_account_id: 'a' }, 'u1'), null)
    assert.equal(templateToTransaction({ type: 'debt_lend', amount: 100, from_account_id: 'a' }, 'u1'), null)
  })
})

describe('Notification alerts', () => {
  it('collects overdue/soon items with stable keys, danger first', () => {
    const alerts = buildAlerts({
      today: '2026-12-09',
      recurring: [
        { id: 'r1', status: 'active', name: 'Tiền phòng', amount: 3_000_000, next_due_date: '2026-12-07' },
        { id: 'r2', status: 'active', name: 'Internet', amount: 200_000, next_due_date: '2026-12-11' },
        { id: 'r3', status: 'active', name: 'Xa', amount: 1, next_due_date: '2027-01-20' },
        { id: 'r4', status: 'paused', name: 'Dừng', amount: 1, next_due_date: '2026-12-01' },
      ],
      debtBalances: [{ debt_id: 'd1', direction: 'owed_to_me', person_name: 'An', status: 'active', due_date: '2026-12-12', remaining_amount: 500_000 }],
      creditCards: [{ credit_card_id: 'c1', name: 'VIB', statement_day: 1, due_day: 12, used_balance: 1_000_000 }],
    })
    assert.deepEqual(alerts.map((a) => a.key), [
      'recurring:r1:2026-12-07', 'recurring:r2:2026-12-11', 'debt:d1:2026-12-12', 'card:c1:2026-12-12',
    ])
    assert.equal(alerts[0].level, 'danger')
    assert.match(alerts[2].title, /An nợ bạn/)
  })
})
