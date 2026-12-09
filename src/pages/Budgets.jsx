import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { getBudgets, createBudget, updateBudget, deleteBudget, getCategories, getAllTransactions } from '../lib/queries'
import { computeBudgetProgress, localISO } from '../lib/calculations'
import { formatVND } from '../lib/formatters'

const TOTAL = '__total__'
const emptyForm = { category_id: '', amount: '' }

function currentMonthKey() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function monthRange(key) {
  const [y, m] = key.split('-').map(Number)
  const first = new Date(y, m - 1, 1)
  const last = new Date(y, m, 0)
  return { first, fromDate: localISO(first), toDate: localISO(last) }
}

const STATUS_STYLE = {
  ok: { bar: 'bg-brand-500', text: 'text-slate-500' },
  warning: { bar: 'bg-amber-500', text: 'text-amber-600' },
  over: { bar: 'bg-red-500', text: 'text-red-600' },
}

export default function Budgets() {
  const { user } = useAuth()
  const [month, setMonth] = useState(currentMonthKey())
  const [budgets, setBudgets] = useState([])
  const [categories, setCategories] = useState([])
  const [transactions, setTransactions] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null)
  const [error, setError] = useState('')

  const range = useMemo(() => monthRange(month), [month])

  async function loadBudgets() {
    const [b, c] = await Promise.all([getBudgets(), getCategories()])
    setBudgets(b)
    setCategories(c.filter((x) => x.kind === 'expense'))
  }

  async function loadTransactions() {
    setTransactions(await getAllTransactions({ fromDate: range.fromDate, toDate: range.toDate }))
  }

  useEffect(() => {
    loadBudgets().catch((e) => setError(e.message))
  }, [])

  useEffect(() => {
    setLoading(true)
    loadTransactions().catch((e) => setError(e.message)).finally(() => setLoading(false))
  }, [range.fromDate])

  const progress = useMemo(() => computeBudgetProgress(budgets, transactions, range.first), [budgets, transactions, range])
  const categoryName = (id) => (id ? categories.find((c) => c.id === id)?.name || 'Danh mục đã xóa' : 'Tổng chi tiêu tháng')

  // Danh mục chưa có ngân sách (để không tạo trùng).
  const usedKeys = new Set(budgets.map((b) => b.category_id || TOTAL))
  const available = categories.filter((c) => !usedKeys.has(c.id))

  function openCreate() {
    setForm({ ...emptyForm, category_id: !usedKeys.has(TOTAL) ? TOTAL : available[0]?.id || '' })
    setEditingId(null)
    setShowForm(true)
  }

  function openEdit(b) {
    setForm({ category_id: b.category_id || TOTAL, amount: String(b.amount) })
    setEditingId(b.id)
    setShowForm(true)
  }

  function closeForm() {
    setForm(emptyForm); setEditingId(null); setShowForm(false)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    const amount = Number(form.amount)
    if (!(amount > 0)) { setError('Số tiền ngân sách phải lớn hơn 0.'); return }
    try {
      if (editingId) {
        await updateBudget(editingId, { amount })
      } else {
        await createBudget({
          user_id: user.id,
          category_id: form.category_id === TOTAL ? null : form.category_id,
          period_start: range.fromDate,
          amount,
        })
      }
      closeForm()
      await loadBudgets()
    } catch (err) {
      setError('Không lưu được ngân sách: ' + err.message)
    }
  }

  async function handleDelete(b) {
    if (!confirm(`Xóa ngân sách "${categoryName(b.category_id)}"? Thao tác này áp dụng cho mọi tháng.`)) return
    try {
      await deleteBudget(b.id)
      if (editingId === b.id) closeForm()
      await loadBudgets()
    } catch (err) {
      setError('Không xóa được: ' + err.message)
    }
  }

  const canAdd = available.length > 0 || !usedKeys.has(TOTAL)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">Ngân sách ✧</h1>
        <div className="flex items-center gap-3">
          <input type="month" className="input py-2" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
          {canAdd && (
            <button className="btn-primary" onClick={() => (showForm ? closeForm() : openCreate())}>
              {showForm ? 'Đóng' : '+ Thêm ngân sách'}
            </button>
          )}
        </div>
      </div>

      {error && <div className="card text-sm text-red-600">{error}</div>}

      {showForm && (
        <form onSubmit={handleSubmit} className="card grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="label">Danh mục</label>
            <select
              className="input"
              value={form.category_id}
              disabled={!!editingId}
              onChange={(e) => setForm({ ...form, category_id: e.target.value })}
            >
              {(editingId || !usedKeys.has(TOTAL)) && <option value={TOTAL}>Tổng chi tiêu tháng</option>}
              {editingId && form.category_id !== TOTAL && (
                <option value={form.category_id}>{categoryName(form.category_id)}</option>
              )}
              {!editingId && available.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Hạn mức mỗi tháng (₫)</label>
            <input type="number" min="1" required className="input" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          </div>
          <p className="sm:col-span-2 text-xs text-slate-400">
            Ngân sách được lặp lại hàng tháng kể từ tháng đang xem. Chỉ tính chi tiêu thật (chi tiêu, quẹt thẻ tín dụng, mua trả sau);
            chuyển tiền, trả thẻ và trả nợ không bị tính.
          </p>
          <div className="sm:col-span-2 flex justify-end gap-3">
            <button type="button" className="text-sm text-slate-400 hover:text-slate-600" onClick={closeForm}>Hủy</button>
            <button className="btn-primary">{editingId ? 'Cập nhật' : 'Lưu'}</button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="card">
          <div className="text-sm text-slate-500">Tổng chi tiêu tháng {month.split('-').reverse().join('/')}</div>
          <div className="text-2xl font-semibold mt-1">{formatVND(progress.totalSpent)}</div>
        </div>
        <div className="card">
          <div className="text-sm text-slate-500">Chi tiêu chưa đặt ngân sách</div>
          <div className="text-2xl font-semibold mt-1">{formatVND(progress.unbudgetedSpent)}</div>
        </div>
      </div>

      {loading ? (
        <div className="text-brand-400 font-bold animate-pulse text-center py-8">Đang tải...</div>
      ) : progress.items.length === 0 ? (
        <div className="card text-sm text-slate-400">
          Chưa có ngân sách nào áp dụng cho tháng này. Bấm “+ Thêm ngân sách” để đặt hạn mức chi tiêu cho từng danh mục.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {progress.items.map((item) => {
            const style = STATUS_STYLE[item.status]
            return (
              <div key={item.budget.id} className="card">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-medium">{categoryName(item.categoryId)}</div>
                  <div className="flex gap-3 text-xs">
                    <button className="text-slate-400 hover:text-blue-600" onClick={() => openEdit(item.budget)}>Sửa</button>
                    <button className="text-slate-400 hover:text-red-600" onClick={() => handleDelete(item.budget)}>Xóa</button>
                  </div>
                </div>
                <div className="text-lg font-semibold mt-1">
                  {formatVND(item.spent)} <span className="text-xs font-normal text-slate-400">/ {formatVND(item.limit)}</span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2 mt-2">
                  <div className={`h-2 rounded-full ${style.bar}`} style={{ width: `${Math.min(100, item.pct)}%` }} />
                </div>
                <div className={`text-xs mt-2 ${style.text}`}>
                  {item.status === 'over'
                    ? `Vượt ${formatVND(-item.remaining)} (${item.pct.toFixed(0)}%)`
                    : `Còn ${formatVND(item.remaining)} · đã dùng ${item.pct.toFixed(0)}%`}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
