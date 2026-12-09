import { useMemo, useState } from 'react'
import {
  getAccountBalances, getDebtBalances, getCreditCardBalances,
  getAllTransactions, getRecurringPayments, getBnplBalances, getInstallmentPayments, getBudgets, getCategories, getCreditCards,
  getPeriodTotals,
} from '../lib/queries'
import {
  computeAssetTotals, computeLiabilityTotals, computeNetWorth,
  totalIncome, totalExpense, startOfWeek, startOfMonth, startOfYear,
  computeBnplTotals, installmentsDueInMonth, installmentStatus, computeBudgetProgress, creditCardDueInfo, describeDue,
} from '../lib/calculations'
import { formatVND, formatDate, ACCOUNT_TYPE_LABELS } from '../lib/formatters'
import StatCard from '../components/StatCard'
import LoadError from '../components/LoadError'
import { useLoader } from '../lib/useLoader'

export default function Dashboard() {
  const [accountBalances, setAccountBalances] = useState([])
  const [debtBalances, setDebtBalances] = useState([])
  const [creditCardBalances, setCreditCardBalances] = useState([])
  const [transactions, setTransactions] = useState([]) // chỉ giao dịch tháng này (cho cảnh báo ngân sách)
  const [periodTotals, setPeriodTotals] = useState(null) // thu/chi tuần-tháng-năm do Postgres cộng sẵn
  const [recurring, setRecurring] = useState([])
  const [bnplBalances, setBnplBalances] = useState([])
  const [installments, setInstallments] = useState([]) // các kỳ trả góp CHƯA trả
  const [budgets, setBudgets] = useState([])
  const [categories, setCategories] = useState([])
  const [cardInfo, setCardInfo] = useState([])
  const [showSensitive, setShowSensitive] = useState(false)

  const mask = (value) => (showSensitive ? formatVND(value) : '••••••••')

  async function load() {
    const now = new Date()
    const starts = { weekStart: startOfWeek(now), monthStart: startOfMonth(now), yearStart: startOfYear(now) }
    const [ab, db, cb, rp, bb, ins, monthTx] = await Promise.all([
      getAccountBalances(), getDebtBalances(), getCreditCardBalances(), getRecurringPayments(),
      getBnplBalances(), getInstallmentPayments({ unpaidOnly: true }),
      getAllTransactions({ fromDate: starts.monthStart.toISOString() }),
    ])
    // Tổng thu/chi tuần-tháng-năm tính trên Postgres (hàm period_totals, migration 0008) thay vì
    // tải cả năm giao dịch về trình duyệt. Chưa có hàm thì tự quay về cách cũ.
    let totals
    try {
      totals = await getPeriodTotals(starts)
    } catch {
      const yearTx = await getAllTransactions({ fromDate: new Date(starts.yearStart.getTime() - 7 * 86_400_000).toISOString() })
      const t = (start) => ({ income: totalIncome(yearTx, start, now), expense: totalExpense(yearTx, start, now) })
      totals = { week: t(starts.weekStart), month: t(starts.monthStart), year: t(starts.yearStart) }
    }
    setAccountBalances(ab); setDebtBalances(db); setCreditCardBalances(cb)
    setRecurring(rp); setBnplBalances(bb); setInstallments(ins)
    setTransactions(monthTx); setPeriodTotals(totals)
    // Ngân sách / thẻ tải riêng để lỗi ở đây không làm hỏng cả dashboard.
    try {
      const [bg, cat, cards] = await Promise.all([getBudgets(), getCategories(), getCreditCards()])
      setBudgets(bg); setCategories(cat); setCardInfo(cards)
    } catch { /* bỏ qua */ }
  }
  const { error: loadError, loading, reload } = useLoader(load)

  const assets = useMemo(() => computeAssetTotals(accountBalances), [accountBalances])
  const liabilities = useMemo(() => computeLiabilityTotals(debtBalances, creditCardBalances, bnplBalances), [debtBalances, creditCardBalances, bnplBalances])
  const netWorth = useMemo(
    () => computeNetWorth(assets.realAssetsTotal, liabilities.debtOwedToMe, liabilities.totalLiabilities),
    [assets, liabilities]
  )
  const netLiquidAfterDebt = useMemo(
    () => assets.liquidTotal - liabilities.debtIOwe - liabilities.creditCardDebt - liabilities.bnplDebt,
    [assets, liabilities]
  )

  const now = new Date()
  const weekIncome = periodTotals?.week.income ?? 0
  const weekExpense = periodTotals?.week.expense ?? 0
  const monthIncome = periodTotals?.month.income ?? 0
  const monthExpense = periodTotals?.month.expense ?? 0
  const yearIncome = periodTotals?.year.income ?? 0
  const yearExpense = periodTotals?.year.expense ?? 0

  const in7Days = new Date(now); in7Days.setDate(in7Days.getDate() + 7)
  const upcomingRecurring = recurring.filter((r) => r.status === 'active' && new Date(r.next_due_date) <= in7Days)
  const dueDebts = debtBalances.filter((d) => d.status !== 'paid' && d.due_date && new Date(d.due_date) <= in7Days)
  const overdueDebts = debtBalances.filter((d) => d.status === 'overdue')

  const bnplTotals = computeBnplTotals(bnplBalances)
  const installmentsThisMonth = installmentsDueInMonth(installments, now)
  const overdueInstallments = installments.filter((p) => installmentStatus(p) === 'overdue')
  const soonInstallments = installments.filter((p) => installmentStatus(p) === 'soon')
  const budgetWarnings = computeBudgetProgress(budgets, transactions, now).items.filter((i) => i.status !== 'ok')
  const budgetName = (id) => (id ? categories.find((c) => c.id === id)?.name || 'Danh mục' : 'Tổng chi tiêu tháng')
  const cardDueWarnings = creditCardBalances
    .map((b) => ({ ...cardInfo.find((c) => c.id === b.credit_card_id), ...b }))
    .map((c) => ({ card: c, info: creditCardDueInfo(c) }))
    .filter((x) => x.info && x.info.urgency !== 'upcoming')
  const limitWarnings = bnplBalances.filter((b) => b.credit_limit > 0 && b.used_balance / b.credit_limit >= 0.8)

  if (loadError) return <LoadError error={loadError} onRetry={reload} />
  if (loading) return <div className="text-brand-400 font-bold animate-pulse text-center py-16">Đang tải dữ liệu... (๑•̀ㅂ•́)و✧</div>

  return (
    <div className="space-y-8">
      <div>
        <div className="flex items-center justify-between mb-4">
          <h1 className="page-title">Tổng quan ✧</h1>
          <button
            type="button"
            className="text-xs font-bold text-brand-500 bg-brand-50 hover:bg-brand-100 dark:bg-slate-800 dark:text-brand-300 rounded-full px-3 py-1.5 transition-colors"
            onClick={() => setShowSensitive((v) => !v)}
          >
            {showSensitive ? 'Ẩn số liệu' : 'Hiện số liệu'}
          </button>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          <StatCard label="Tài sản thực tế (không gồm tiết kiệm)" value={formatVND(assets.liquidTotal)} />
          <StatCard
            label="Tài sản thực tế sau khi trừ nợ"
            value={formatVND(netLiquidAfterDebt)}
            tone={netLiquidAfterDebt >= 0 ? 'positive' : 'negative'}
          />
          <StatCard label="Tiền tiết kiệm" value={mask(assets.savings)} tone="positive" />
          <StatCard label="Net Worth" value={mask(netWorth)} tone={netWorth >= 0 ? 'positive' : 'negative'} />
          <StatCard label="Người khác nợ tôi" value={formatVND(liabilities.debtOwedToMe)} tone="neutral" />
          <StatCard label="Tôi đang nợ" value={formatVND(liabilities.debtIOwe)} tone="negative" />
          <StatCard label="Dư nợ thẻ tín dụng" value={formatVND(liabilities.creditCardDebt)} tone="negative" />
          {bnplBalances.length > 0 && (
            <>
              <StatCard label="Dư nợ trả sau" value={formatVND(liabilities.bnplDebt)} tone="negative" />
              <StatCard label="Hạn mức trả sau đã dùng" value={`${bnplTotals.pct.toFixed(0)}%`} tone={bnplTotals.pct >= 80 ? 'negative' : 'neutral'} />
            </>
          )}
          <StatCard label="Trả góp phải trả tháng này" value={formatVND(installmentsThisMonth)} tone="neutral" />
        </div>
      </div>

      <div>
        <h2 className="section-title">Chi tiết tài sản</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Object.entries(ACCOUNT_TYPE_LABELS).map(([key, label]) => (
            <StatCard
              key={key}
              label={label}
              value={key === 'savings' ? mask(assets[key] || 0) : formatVND(assets[key] || 0)}
            />
          ))}
        </div>
      </div>

      <div>
        <h2 className="section-title">Thu / chi theo mốc thời gian</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="card">
            <div className="text-sm font-bold text-brand-600 dark:text-brand-300 mb-2">🌸 Tuần này</div>
            <div className="text-mint-600 dark:text-mint-400 font-bold tabular-nums">+{formatVND(weekIncome)}</div>
            <div className="text-red-500 dark:text-red-400 font-bold tabular-nums">-{formatVND(weekExpense)}</div>
          </div>
          <div className="card">
            <div className="text-sm font-bold text-brand-600 dark:text-brand-300 mb-2">🌙 Tháng này</div>
            <div className="text-mint-600 dark:text-mint-400 font-bold tabular-nums">+{formatVND(monthIncome)}</div>
            <div className="text-red-500 dark:text-red-400 font-bold tabular-nums">-{formatVND(monthExpense)}</div>
          </div>
          <div className="card">
            <div className="text-sm font-bold text-brand-600 dark:text-brand-300 mb-2">⭐ Năm nay</div>
            <div className="text-mint-600 dark:text-mint-400 font-bold tabular-nums">+{formatVND(yearIncome)}</div>
            <div className="text-red-500 dark:text-red-400 font-bold tabular-nums">-{formatVND(yearExpense)}</div>
          </div>
        </div>
      </div>

      {(upcomingRecurring.length > 0 || dueDebts.length > 0 || overdueDebts.length > 0 || overdueInstallments.length > 0 || soonInstallments.length > 0 || limitWarnings.length > 0 || budgetWarnings.length > 0 || cardDueWarnings.length > 0) && (
        <div>
          <h2 className="section-title">Cảnh báo</h2>
          <div className="card space-y-2">
            {overdueDebts.map((d) => (
              <div key={d.debt_id} className="text-sm text-red-600">
                ⚠ Khoản nợ với {d.person_name} đã quá hạn ({formatVND(d.remaining_amount)})
              </div>
            ))}
            {dueDebts.filter(d => d.status !== 'overdue').map((d) => (
              <div key={d.debt_id} className="text-sm text-amber-600">
                ⏰ Nợ với {d.person_name} đến hạn {formatDate(d.due_date)} — còn {formatVND(d.remaining_amount)}
              </div>
            ))}
            {overdueInstallments.map((p) => (
              <div key={p.id} className="text-sm text-red-600">
                ⚠ Trả góp "{p.plan?.name}" kỳ {p.period_no}/{p.plan?.months} đã quá hạn ({formatDate(p.due_date)}) — {formatVND(p.amount)}
              </div>
            ))}
            {soonInstallments.map((p) => (
              <div key={p.id} className="text-sm text-amber-600">
                ⏰ Trả góp "{p.plan?.name}" kỳ {p.period_no}/{p.plan?.months} đến hạn {formatDate(p.due_date)} — {formatVND(p.amount)}
              </div>
            ))}
            {cardDueWarnings.map(({ card, info }) => (
              <div key={card.credit_card_id} className={`text-sm ${info.urgency === 'soon' ? 'text-amber-600' : 'text-red-600'}`}>
                💳 Thẻ {card.name} hạn trả {formatDate(info.dueDate)} ({describeDue(info.days).toLowerCase()}) — dư nợ {formatVND(card.used_balance)}
              </div>
            ))}
            {budgetWarnings.map((i) => (
              <div key={i.budget.id} className={`text-sm ${i.status === 'over' ? 'text-red-600' : 'text-amber-600'}`}>
                {i.status === 'over'
                  ? `⚠ Ngân sách "${budgetName(i.categoryId)}" đã vượt ${formatVND(-i.remaining)} (${i.pct.toFixed(0)}%)`
                  : `⏰ Ngân sách "${budgetName(i.categoryId)}" đã dùng ${i.pct.toFixed(0)}% — còn ${formatVND(i.remaining)}`}
              </div>
            ))}
            {limitWarnings.map((b) => (
              <div key={b.bnpl_id} className="text-sm text-amber-600">
                ⚠ {b.name} đã dùng {Math.round((b.used_balance / b.credit_limit) * 100)}% hạn mức — còn {formatVND(b.available_balance)}
              </div>
            ))}
            {upcomingRecurring.map((r) => (
              <div key={r.id} className="text-sm text-amber-600">
                ⏰ "{r.name}" đến hạn {formatDate(r.next_due_date)} — {formatVND(r.amount)}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
