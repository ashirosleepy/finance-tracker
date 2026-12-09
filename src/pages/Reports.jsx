import { useEffect, useMemo, useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend, LineChart, Line } from 'recharts'
import {
  getAllTransactions, getAccountBalances, getRecurringPayments, getDebtBalances, getInstallmentPayments,
  getBudgets,
} from '../lib/queries'
import {
  totalIncome, totalExpense, expenseByCategory, computeAssetTotals, buildForecast, installmentsByMonth,
  compareMonthlySpending,
} from '../lib/calculations'
import { formatVND } from '../lib/formatters'

const COLORS = ['#e63b6f', '#22bf92', '#f59e0b', '#8f8490', '#38bdf8', '#e03a94', '#14b8a6', '#574d5b']

function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export default function Reports() {
  const [period, setPeriod] = useState('month') // day | week | month | year
  const [monthOffset, setMonthOffset] = useState(0) // 0 = tháng này, -1 = tháng trước, ... (chỉ dùng khi period === 'month')
  const [transactions, setTransactions] = useState([])
  const [accountBalances, setAccountBalances] = useState([])
  const [recurring, setRecurring] = useState([])
  const [debtBalances, setDebtBalances] = useState([])
  const [installments, setInstallments] = useState([]) // các kỳ trả góp CHƯA trả
  const [budgets, setBudgets] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      // getAllTransactions lấy hết theo từng trang — getTransactions() không giới hạn sẽ bị Supabase cắt ở 1000 dòng.
      const [tx, ab, rp, db, ins, bg] = await Promise.all([
        getAllTransactions(), getAccountBalances(), getRecurringPayments(), getDebtBalances(),
        getInstallmentPayments({ unpaidOnly: true }), getBudgets().catch(() => []),
      ])
      setTransactions(tx); setAccountBalances(ab); setRecurring(rp); setDebtBalances(db); setInstallments(ins); setBudgets(bg)
      setLoading(false)
    }
    load()
  }, [])

  const now = new Date()

  // The month currently being viewed when period === 'month' (offset from this month).
  const selectedMonthDate = useMemo(
    () => new Date(now.getFullYear(), now.getMonth() + monthOffset, 1),
    [monthOffset],
  )

  const rangeStart = useMemo(() => {
    const d = new Date(now)
    if (period === 'day') d.setHours(0, 0, 0, 0)
    else if (period === 'week') { d.setDate(d.getDate() - 7) }
    else if (period === 'month') return new Date(selectedMonthDate.getFullYear(), selectedMonthDate.getMonth(), 1)
    else { d.setMonth(0, 1); d.setHours(0, 0, 0, 0) }
    return d
  }, [period, selectedMonthDate])

  // For a past month, the range should end at the month's last moment rather than "now".
  const rangeEnd = useMemo(() => {
    if (period === 'month' && monthOffset !== 0) {
      return new Date(selectedMonthDate.getFullYear(), selectedMonthDate.getMonth() + 1, 0, 23, 59, 59)
    }
    return now
  }, [period, monthOffset, selectedMonthDate])

  const income = totalIncome(transactions, rangeStart, rangeEnd)
  const expense = totalExpense(transactions, rangeStart, rangeEnd)
  const categoryData = expenseByCategory(transactions, rangeStart, rangeEnd)

  // Trend chart can show the last 6 months or the whole current year,
  // and clicking a month bar drills into a day-by-day view of that month.
  const [trendMode, setTrendMode] = useState('6m') // '6m' | 'year'
  const [drillMonth, setDrillMonth] = useState(null) // { year, month } | null

  const monthlyTrend = useMemo(() => {
    const months = []
    if (trendMode === 'year') {
      for (let m = 0; m < 12; m++) months.push(new Date(now.getFullYear(), m, 1))
    } else {
      for (let i = 5; i >= 0; i--) months.push(new Date(now.getFullYear(), now.getMonth() - i, 1))
    }
    return months.map((d) => {
      const start = new Date(d.getFullYear(), d.getMonth(), 1)
      const end = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59)
      return {
        month: `${d.getMonth() + 1}/${d.getFullYear()}`,
        monthIndex: d.getMonth(),
        year: d.getFullYear(),
        Thu: totalIncome(transactions, start, end),
        Chi: totalExpense(transactions, start, end),
      }
    })
  }, [transactions, trendMode])

  // Daily breakdown for the month the user drilled into.
  const dailyTrend = useMemo(() => {
    if (!drillMonth) return []
    const { year, month } = drillMonth
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const lastDay = (year === now.getFullYear() && month === now.getMonth())
      ? now.getDate()
      : daysInMonth
    const days = []
    for (let day = 1; day <= lastDay; day++) days.push(day)
    return days.map((day) => {
      const start = new Date(year, month, day, 0, 0, 0)
      const end = new Date(year, month, day, 23, 59, 59)
      return {
        day: `${day}`,
        Thu: totalIncome(transactions, start, end),
        Chi: totalExpense(transactions, start, end),
      }
    })
  }, [transactions, drillMonth])

  // So sánh luôn theo tháng: tháng đang xem (khi chọn "Tháng này") hoặc tháng hiện tại.
  const compareMonth = period === 'month' ? selectedMonthDate : new Date(now.getFullYear(), now.getMonth(), 1)
  const comparison = useMemo(() => compareMonthlySpending(transactions, compareMonth, new Date(), budgets), [transactions, compareMonth.getTime(), budgets])
  const [showAllCompare, setShowAllCompare] = useState(false)

  const assets = computeAssetTotals(accountBalances)
  const forecast = buildForecast({ currentLiquid: assets.liquidTotal, recurringPayments: recurring, debtBalances, installments })
  const installmentData = installmentsByMonth(installments, 6)

  if (loading) return <div className="text-slate-400">Đang tải...</div>

  return (
    <div className="space-y-8">
      <h1 className="page-title">Báo cáo</h1>

      <div className="flex flex-wrap items-center gap-2">
        {[['day', 'Hôm nay'], ['week', '7 ngày'], ['month', 'Tháng này'], ['year', 'Năm nay']].map(([v, l]) => (
          <button key={v} onClick={() => { setPeriod(v); if (v === 'month') setMonthOffset(0) }}
            className={`px-3 py-1.5 rounded-lg text-sm ${period === v ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
            {l}
          </button>
        ))}
        {period === 'month' && (
          <div className="flex items-center gap-1 ml-1">
            <button
              onClick={() => setMonthOffset((o) => o - 1)}
              className="w-9 h-9 flex items-center justify-center text-base bg-white border-2 border-brand-300 text-brand-700 hover:bg-brand-50 dark:bg-slate-800 dark:border-slate-600 dark:text-slate-200"
              aria-label="Tháng trước"
            >
              ‹
            </button>
            <span className="text-sm text-slate-600 dark:text-slate-300 min-w-[64px] text-center">
              {monthOffset === 0 ? 'Tháng này' : `${selectedMonthDate.getMonth() + 1}/${selectedMonthDate.getFullYear()}`}
            </span>
            <button
              onClick={() => setMonthOffset((o) => Math.min(0, o + 1))}
              disabled={monthOffset >= 0}
              className="w-9 h-9 flex items-center justify-center text-base bg-white border-2 border-brand-300 text-brand-700 hover:bg-brand-50 dark:bg-slate-800 dark:border-slate-600 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed"
              aria-label="Tháng sau"
            >
              ›
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card"><div className="text-sm text-slate-500">Tổng thu</div><div className="text-xl font-semibold text-mint-600">{formatVND(income)}</div></div>
        <div className="card"><div className="text-sm text-slate-500">Tổng chi</div><div className="text-xl font-semibold text-red-600">{formatVND(expense)}</div></div>
        <div className="card"><div className="text-sm text-slate-500">Chênh lệch</div><div className={`text-xl font-semibold ${income - expense >= 0 ? 'text-mint-600' : 'text-red-600'}`}>{formatVND(income - expense)}</div></div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="card">
          <div className="flex items-center justify-between mb-3 gap-2">
            <div className="text-sm font-semibold text-slate-500">
              {drillMonth
                ? `Thu vs Chi theo ngày — Tháng ${drillMonth.month + 1}/${drillMonth.year}`
                : `Thu vs Chi (${trendMode === 'year' ? 'cả năm' : '6 tháng gần đây'})`}
            </div>
            {drillMonth ? (
              <button
                onClick={() => setDrillMonth(null)}
                className="text-xs text-brand-600 hover:underline shrink-0"
              >
                ← Quay lại
              </button>
            ) : (
              <div className="flex gap-1 shrink-0">
                <button
                  onClick={() => setTrendMode('6m')}
                  className={`px-2 py-1 rounded text-xs ${trendMode === '6m' ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600'}`}
                >
                  6 tháng
                </button>
                <button
                  onClick={() => setTrendMode('year')}
                  className={`px-2 py-1 rounded text-xs ${trendMode === 'year' ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600'}`}
                >
                  Cả năm
                </button>
              </div>
            )}
          </div>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={drillMonth ? dailyTrend : monthlyTrend}>
              <XAxis dataKey={drillMonth ? 'day' : 'month'} tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => (v / 1000000).toFixed(0) + 'tr'} />
              <Tooltip formatter={(v) => formatVND(v)} />
              <Legend />
              <Bar
                dataKey="Thu" fill="#0f9d78" radius={[4, 4, 0, 0]}
                cursor={!drillMonth ? 'pointer' : 'default'}
                onClick={!drillMonth ? (data) => setDrillMonth({ year: data.year, month: data.monthIndex }) : undefined}
              />
              <Bar
                dataKey="Chi" fill="#ef4444" radius={[4, 4, 0, 0]}
                cursor={!drillMonth ? 'pointer' : 'default'}
                onClick={!drillMonth ? (data) => setDrillMonth({ year: data.year, month: data.monthIndex }) : undefined}
              />
            </BarChart>
          </ResponsiveContainer>
          {!drillMonth && (
            <div className="text-xs text-slate-400 mt-2">Bấm vào cột để xem chi tiết theo ngày trong tháng đó.</div>
          )}
        </div>

        <div className="card">
          <div className="text-sm font-semibold text-slate-500 mb-3">Chi theo danh mục</div>
          {categoryData.length === 0 ? <div className="text-slate-400 text-sm py-16 text-center">Chưa có dữ liệu chi tiêu.</div> : (
            <ResponsiveContainer width="100%" height={300}>
              <PieChart margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
                <Pie
                  data={categoryData}
                  dataKey="value"
                  nameKey="name"
                  outerRadius={90}
                  labelLine={false}
                  label={({ percent, cx, cy, midAngle, innerRadius, outerRadius }) => {
                    // Too tiny to label at all — let the legend carry it.
                    if (percent < 0.02) return null

                    const RADIAN = Math.PI / 180
                    const cos = Math.cos(-midAngle * RADIAN)
                    const sin = Math.sin(-midAngle * RADIAN)

                    // Small slices have little tangential room near the center,
                    // so push them closer to the outer edge where the slice is
                    // wider; bigger slices sit at their natural midpoint.
                    const depth = percent >= 0.08 ? 0.6 : 0.82
                    const r = innerRadius + (outerRadius - innerRadius) * depth
                    const x = cx + r * cos
                    const y = cy + r * sin

                    // Rotate the label to follow this slice's own angle (so it
                    // can read horizontal, vertical, or anywhere in between),
                    // flipped upright when it would otherwise render upside down.
                    let rotateDeg = -midAngle
                    rotateDeg = ((rotateDeg + 180) % 360 + 360) % 360 - 180
                    if (rotateDeg > 90 || rotateDeg < -90) rotateDeg += 180

                    const fontSize = percent >= 0.08 ? 12 : 10

                    return (
                      <text
                        x={x} y={y}
                        transform={`rotate(${rotateDeg} ${x} ${y})`}
                        fill="#fff" textAnchor="middle" dominantBaseline="central"
                        fontSize={fontSize} fontWeight={600}
                        stroke="#000" strokeWidth={3} strokeLinejoin="round" paintOrder="stroke"
                      >
                        {(percent * 100).toFixed(0)}%
                      </text>
                    )
                  }}
                >
                  {categoryData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={(v) => formatVND(v)} />
                <Legend
                  layout="vertical"
                  align="right"
                  verticalAlign="middle"
                  wrapperStyle={{ fontSize: 12, lineHeight: '20px' }}
                />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="card">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
          <div className="text-sm font-semibold text-slate-500">
            So sánh chi tiêu — Tháng {compareMonth.getMonth() + 1}/{compareMonth.getFullYear()} vs tháng trước
          </div>
          {comparison.total.pct != null && (
            <div className={`text-sm font-semibold ${comparison.total.diff > 0 ? 'text-red-600' : 'text-mint-600'}`}>
              {comparison.total.diff > 0 ? '▲' : '▼'} {Math.abs(comparison.total.pct).toFixed(0)}% ({comparison.total.diff > 0 ? '+' : '−'}{formatVND(Math.abs(comparison.total.diff))})
            </div>
          )}
        </div>
        <div className="text-xs text-slate-400 mb-3">
          {comparison.isCurrent
            ? `Tháng đang chạy nên so với cùng kỳ tháng trước (${comparison.prevRange.start.slice(8)}–${comparison.prevRange.end.slice(8)}/${comparison.prevRange.start.slice(5, 7)}).`
            : 'So với cả tháng trước.'}
          {comparison.total.budget != null && ` Ngân sách tổng: ${formatVND(comparison.total.budget)} (đã dùng ${((comparison.total.current / comparison.total.budget) * 100).toFixed(0)}%).`}
        </div>
        {comparison.rows.length === 0 ? (
          <div className="text-slate-400 text-sm py-6 text-center">Chưa có chi tiêu trong hai kỳ này.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-400 border-b border-slate-100 dark:border-slate-700">
                  <th className="py-2 pr-3">Danh mục</th>
                  <th className="py-2 pr-3 text-right">Tháng trước</th>
                  <th className="py-2 pr-3 text-right">Tháng này</th>
                  <th className="py-2 pr-3 text-right">Thay đổi</th>
                  <th className="py-2 pr-3 min-w-[140px]">Ngân sách</th>
                </tr>
              </thead>
              <tbody>
                {(showAllCompare ? comparison.rows : comparison.rows.slice(0, 8)).map((r) => {
                  const used = r.budget ? (r.current / r.budget) * 100 : null
                  return (
                    <tr key={r.key} className="border-b border-slate-50 dark:border-slate-800 last:border-0">
                      <td className="py-2 pr-3">{r.name}</td>
                      <td className="py-2 pr-3 text-right text-slate-500">{formatVND(r.previous)}</td>
                      <td className="py-2 pr-3 text-right font-medium">{formatVND(r.current)}</td>
                      <td className={`py-2 pr-3 text-right whitespace-nowrap ${r.diff > 0 ? 'text-red-600' : r.diff < 0 ? 'text-mint-600' : 'text-slate-400'}`}>
                        {r.diff === 0 ? '—' : `${r.diff > 0 ? '▲' : '▼'} ${r.pct != null ? Math.abs(r.pct).toFixed(0) + '%' : 'mới'}`}
                      </td>
                      <td className="py-2 pr-3">
                        {used == null ? <span className="text-xs text-slate-300">—</span> : (
                          <div>
                            <div className="w-full bg-slate-100 rounded-full h-1.5">
                              <div className={`h-1.5 rounded-full ${used > 100 ? 'bg-red-500' : used >= 80 ? 'bg-amber-500' : 'bg-brand-500'}`} style={{ width: `${Math.min(100, used)}%` }} />
                            </div>
                            <div className={`text-[11px] mt-0.5 ${used > 100 ? 'text-red-600' : 'text-slate-400'}`}>{used.toFixed(0)}% / {formatVND(r.budget)}</div>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {comparison.rows.length > 8 && (
              <button className="text-xs text-brand-600 hover:underline mt-2" onClick={() => setShowAllCompare((v) => !v)}>
                {showAllCompare ? 'Thu gọn' : `Xem tất cả ${comparison.rows.length} danh mục`}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="card">
        <div className="text-sm font-semibold text-slate-500 mb-1">Tiền trả góp phải trả theo tháng</div>
        <div className="text-xs text-slate-400 mb-3">Tháng đầu gồm cả các kỳ quá hạn chưa trả.</div>
        {installments.length === 0 ? <div className="text-slate-400 text-sm py-8 text-center">Không có kỳ trả góp nào chưa trả.</div> : (
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={installmentData}>
              <XAxis dataKey="month" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => (v / 1000000).toFixed(1) + 'tr'} />
              <Tooltip formatter={(v) => formatVND(v)} />
              <Bar dataKey="Phải trả" fill="#f59e0b" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      <div>
        <h2 className="text-lg font-semibold mb-1">Dự báo tài chính</h2>
        <p className="text-sm text-slate-400 mb-4">
          Dựa trên số dư hiện tại, khoản phải trả định kỳ và nợ đến hạn — không giả định thu nhập cố định.
          Tiền người khác nợ bạn không được tính vào cho tới khi thực sự nhận được.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="card">
            <div className="text-sm text-slate-500">Hiện tại</div>
            <div className="text-xl font-semibold mt-1">{formatVND(assets.liquidTotal)}</div>
          </div>
          {forecast.map((f) => (
            <div key={f.months} className="card">
              <div className="text-sm text-slate-500">Sau {f.months} tháng</div>
              <div className="text-xl font-semibold mt-1">{formatVND(f.projected)}</div>
              <div className="text-xs text-slate-400 mt-2 space-y-0.5">
                <div>Khoản phải trả định kỳ: {f.recurringOut > 0 ? '-' : ''}{formatVND(f.recurringOut)}</div>
                <div>Nợ đến hạn: {f.debtOut > 0 ? '-' : ''}{formatVND(f.debtOut)}</div>
                <div>Trả góp / trả sau: {f.installmentOut > 0 ? '-' : ''}{formatVND(f.installmentOut)}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
