import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { getRecurringPayments, createRecurringPayment, updateRecurringPayment, markRecurringPaymentPaid, deleteRecurringPayment, getAccounts, getCategories } from '../lib/queries'
import { formatVND, formatDate } from '../lib/formatters'
import { localISO, daysUntil, dueUrgency, describeDue } from '../lib/calculations'
import { useToast, errorMessage } from '../components/Toast'
import LoadError from '../components/LoadError'
import { useLoader } from '../lib/useLoader'

const URGENCY_STYLE = {
  overdue: { row: 'bg-red-50/60 dark:bg-red-950/20', badge: 'bg-red-100 text-red-700' },
  today: { row: 'bg-amber-50/60 dark:bg-amber-950/20', badge: 'bg-amber-100 text-amber-700' },
  soon: { row: '', badge: 'bg-amber-100 text-amber-700' },
  upcoming: { row: '', badge: 'bg-slate-100 text-slate-500' },
}

const emptyForm = { name: '', amount: '', frequency: 'monthly', interval_days: '', next_due_date: '', account_id: '', category_id: '', note: '', status: 'active' }

const FREQ_LABELS = { daily: 'Hàng ngày', weekly: 'Hàng tuần', monthly: 'Hàng tháng', yearly: 'Hàng năm', custom: 'Tùy chỉnh' }

export default function RecurringPayments() {
  const toast = useToast()
  const { user } = useAuth()
  const [items, setItems] = useState([])
  const [accounts, setAccounts] = useState([])
  const [categories, setCategories] = useState([])
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null)
  const [error, setError] = useState('')

  async function load() {
    setItems(await getRecurringPayments())
    setAccounts(await getAccounts())
    setCategories(await getCategories())
  }
  const { error: loadError, reload: reloadPage } = useLoader(load)

  function closeForm() {
    setForm(emptyForm); setEditingId(null); setShowForm(false)
  }

  function handleEdit(r) {
    setForm({
      name: r.name || '', amount: String(r.amount ?? ''), frequency: r.frequency || 'monthly',
      interval_days: r.interval_days ? String(r.interval_days) : '', next_due_date: r.next_due_date || '',
      account_id: r.account_id || '', category_id: r.category_id || '', note: r.note || '', status: r.status || 'active',
    })
    setEditingId(r.id)
    setError('')
    setShowForm(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    const fields = {
      name: form.name, amount: Number(form.amount), frequency: form.frequency,
      interval_days: form.frequency === 'custom' ? Number(form.interval_days) : null,
      next_due_date: form.next_due_date, account_id: form.account_id || null,
      category_id: form.category_id || null, note: form.note || null, status: form.status,
    }
    try {
      if (editingId) await updateRecurringPayment(editingId, { ...fields, updated_at: new Date().toISOString() })
      else await createRecurringPayment({ user_id: user.id, ...fields })
      closeForm()
      await load()
    } catch (err) {
      setError('Không lưu được: ' + errorMessage(err))
    }
  }

  async function handleMarkPaid(rp) {
    if (!rp.account_id) {
      toast.info('Khoản này chưa gắn tài khoản thanh toán — mở phần Sửa để chọn tài khoản trước.')
      handleEdit(rp)
      return
    }
    await markRecurringPaymentPaid(user.id, rp)
    await load()
  }

  async function handleDelete(id) {
    if (!confirm('Xóa khoản phải trả này?')) return
    await deleteRecurringPayment(id)
    await load()
  }

  const now = new Date()
  const in7Days = new Date(now); in7Days.setDate(in7Days.getDate() + 7)
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0)
  const yearEnd = new Date(now.getFullYear(), 11, 31)

  const today = localISO(now) // dùng giờ máy, không dùng toISOString() (lệch ngày trước 7h sáng ở VN)
  const active = items.filter((r) => r.status === 'active')
  const overdue = active.filter((r) => r.next_due_date < today)
  const dueToday = active.filter((r) => r.next_due_date === today)
  // Khoản đang chạy xếp theo hạn gần nhất, khoản tạm dừng xuống cuối.
  const sorted = [...items].sort((a, b) =>
    (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1) || a.next_due_date.localeCompare(b.next_due_date))
  const due7Days = items.filter((r) => r.status === 'active' && new Date(r.next_due_date) <= in7Days)
  const dueThisMonth = items.filter((r) => r.status === 'active' && new Date(r.next_due_date) <= monthEnd)
  const dueThisYear = items.filter((r) => r.status === 'active' && new Date(r.next_due_date) <= yearEnd)

  return (
    <div className="space-y-6">
      <LoadError error={loadError} onRetry={reloadPage} />
      <div className="flex items-center justify-between">
        <h1 className="page-title">Khoản phải trả định kỳ</h1>
        <button className="btn-primary" onClick={() => (showForm ? closeForm() : (setForm(emptyForm), setEditingId(null), setShowForm(true)))}>{showForm ? 'Đóng' : '+ Thêm khoản'}</button>
      </div>

      {overdue.length > 0 && (
        <div className="card border border-red-200 text-sm text-red-600 space-y-1">
          <div className="font-semibold">⚠ {overdue.length} khoản đã quá hạn — tổng {formatVND(overdue.reduce((s, r) => s + Number(r.amount), 0))}</div>
          {overdue.map((r) => (
            <div key={r.id}>“{r.name}” hạn {formatDate(r.next_due_date)} ({describeDue(daysUntil(r.next_due_date, today)).toLowerCase()})</div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="card"><div className="text-sm text-slate-500">Hôm nay</div><div className="text-lg font-semibold">{formatVND(dueToday.reduce((s, r) => s + Number(r.amount), 0))}</div></div>
        <div className="card"><div className="text-sm text-slate-500">7 ngày tới</div><div className="text-lg font-semibold">{formatVND(due7Days.reduce((s, r) => s + Number(r.amount), 0))}</div></div>
        <div className="card"><div className="text-sm text-slate-500">Tháng này</div><div className="text-lg font-semibold">{formatVND(dueThisMonth.reduce((s, r) => s + Number(r.amount), 0))}</div></div>
        <div className="card"><div className="text-sm text-slate-500">Năm nay</div><div className="text-lg font-semibold">{formatVND(dueThisYear.reduce((s, r) => s + Number(r.amount), 0))}</div></div>
      </div>

      {error && <div className="card text-sm text-red-600">{error}</div>}

      {showForm && (
        <form onSubmit={handleSubmit} className="card grid grid-cols-1 sm:grid-cols-2 gap-3">
          {editingId && <div className="sm:col-span-2 text-sm font-medium">Sửa khoản phải trả</div>}
          <div className="sm:col-span-2">
            <label className="label">Tên khoản</label>
            <input required className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label className="label">Số tiền (₫)</label>
            <input type="number" required className="input" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          </div>
          <div>
            <label className="label">Chu kỳ</label>
            <select className="input" value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })}>
              {Object.entries(FREQ_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          {form.frequency === 'custom' && (
            <div>
              <label className="label">Số ngày mỗi chu kỳ</label>
              <input type="number" className="input" value={form.interval_days} onChange={(e) => setForm({ ...form, interval_days: e.target.value })} />
            </div>
          )}
          <div>
            <label className="label">Ngày thanh toán tiếp theo</label>
            <input type="date" required className="input" value={form.next_due_date} onChange={(e) => setForm({ ...form, next_due_date: e.target.value })} />
          </div>
          <div>
            <label className="label">Tài khoản thanh toán</label>
            <select className="input" value={form.account_id} onChange={(e) => setForm({ ...form, account_id: e.target.value })}>
              <option value="">-- Chọn tài khoản --</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Danh mục</label>
            <select className="input" value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}>
              <option value="">-- Không chọn --</option>
              {categories.filter(c => c.kind === 'expense').map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Trạng thái</label>
            <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="active">Đang áp dụng</option>
              <option value="paused">Tạm dừng</option>
            </select>
          </div>
          <div>
            <label className="label">Ghi chú</label>
            <input className="input" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-3">
            <button type="button" className="text-sm text-slate-400 hover:text-slate-600" onClick={closeForm}>Hủy</button>
            <button className="btn-primary">{editingId ? 'Cập nhật' : 'Lưu'}</button>
          </div>
        </form>
      )}

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-slate-400 border-b border-slate-100">
              <th className="py-2 pr-3">Tên</th>
              <th className="py-2 pr-3">Số tiền</th>
              <th className="py-2 pr-3">Chu kỳ</th>
              <th className="py-2 pr-3">Kỳ tiếp theo</th>
              <th className="py-2 pr-3"></th>
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 && (
              <tr>
                <td colSpan={5} className="py-6 text-center text-sm text-slate-400">
                  Chưa có khoản phải trả nào. Bấm “+ Thêm khoản” để thêm tiền phòng, internet, gói đăng ký…
                </td>
              </tr>
            )}
            {sorted.map((r) => {
              const days = daysUntil(r.next_due_date, today)
              const urgency = r.status === 'active' ? dueUrgency(days, 3) : 'upcoming'
              const style = URGENCY_STYLE[urgency]
              return (
              <tr key={r.id} className={`border-b border-slate-50 last:border-0 ${style.row} ${r.status !== 'active' ? 'opacity-60' : ''}`}>
                <td className="py-2 pr-3">{r.name}<div className="text-xs text-slate-400">{r.account?.name}{r.category?.name ? ` · ${r.category.name}` : ''}</div></td>
                <td className="py-2 pr-3">{formatVND(r.amount)}</td>
                <td className="py-2 pr-3">{FREQ_LABELS[r.frequency]}</td>
                <td className="py-2 pr-3">
                  {formatDate(r.next_due_date)}
                  <div className="mt-0.5">
                    {r.status === 'active'
                      ? <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${style.badge}`}>{describeDue(days)}</span>
                      : <span className="text-xs text-slate-400">Tạm dừng</span>}
                  </div>
                </td>
                <td className="py-2 pr-3 text-right whitespace-nowrap">
                  {r.status === 'active' && <button className="text-xs text-brand-600 mr-3" onClick={() => handleMarkPaid(r)}>Đã trả</button>}
                  <button className="text-xs text-slate-400 hover:text-blue-600 mr-3" onClick={() => handleEdit(r)}>Sửa</button>
                  <button className="text-xs text-slate-400 hover:text-red-600" onClick={() => handleDelete(r.id)}>Xóa</button>
                </td>
              </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
