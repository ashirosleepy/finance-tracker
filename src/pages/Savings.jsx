import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { getAccountBalances, getSavingsGoals, createSavingsGoal, updateSavingsGoal, deleteSavingsGoal } from '../lib/queries'
import { savingsGoalProgress } from '../lib/calculations'
import { formatVND, formatDate } from '../lib/formatters'
import { useToast, errorMessage } from '../components/Toast'
import LoadError from '../components/LoadError'
import { useLoader } from '../lib/useLoader'

const emptyForm = { account_id: '', name: '', target_amount: '', target_date: '', note: '' }

export default function Savings() {
  const toast = useToast()
  const { user } = useAuth()
  const [accounts, setAccounts] = useState([])
  const [goals, setGoals] = useState([])
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null)
  const [showAmounts, setShowAmounts] = useState(false)

  const mask = (value) => (showAmounts ? formatVND(value) : '••••••••')

  async function load() {
    const ab = await getAccountBalances()
    setAccounts(ab.filter((a) => a.type === 'savings'))
    setGoals(await getSavingsGoals())
  }
  const { error: loadError, reload: reloadPage } = useLoader(load)

  const totalAssetsAllTypes = accounts.reduce((s, a) => s + Number(a.current_balance), 0)

  async function handleSubmit(e) {
    e.preventDefault()
    if (editingId) {
      await updateSavingsGoal(editingId, {
        account_id: form.account_id || null, name: form.name,
        target_amount: form.target_amount ? Number(form.target_amount) : null,
        target_date: form.target_date || null, note: form.note || null,
      })
    } else {
      await createSavingsGoal({
        user_id: user.id, account_id: form.account_id || null, name: form.name,
        target_amount: form.target_amount ? Number(form.target_amount) : null,
        target_date: form.target_date || null, note: form.note || null,
      })
    }
    setForm(emptyForm); setShowForm(false); setEditingId(null)
    await load()
  }

  function handleEdit(g) {
    setForm({
      account_id: g.account_id || '',
      name: g.name || '',
      target_amount: g.target_amount ?? '',
      target_date: g.target_date || '',
      note: g.note || '',
    })
    setEditingId(g.id)
    setShowForm(true)
  }

  async function handleDelete(g) {
    if (!confirm(`Xóa mục tiêu "${g.name}"? Tài khoản tiết kiệm và số dư không bị ảnh hưởng.`)) return
    try {
      await deleteSavingsGoal(g.id)
      if (editingId === g.id) handleCancelForm()
      await load()
    } catch (err) {
      toast.error('Không xóa được: ' + errorMessage(err))
    }
  }

  function handleCancelForm() {
    setForm(emptyForm); setShowForm(false); setEditingId(null)
  }

  return (
    <div className="space-y-6">
      <LoadError error={loadError} onRetry={reloadPage} />
      <div className="flex items-center justify-between">
        <h1 className="page-title">Tiết kiệm</h1>
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="text-xs text-slate-400 hover:text-slate-600"
            onClick={() => setShowAmounts((v) => !v)}
          >
            {showAmounts ? 'Ẩn số tiền' : 'Hiện số tiền'}
          </button>
          <button
            className="btn-primary"
            onClick={() => (showForm ? handleCancelForm() : (setForm(emptyForm), setEditingId(null), setShowForm(true)))}
          >
            {showForm ? 'Đóng' : '+ Thêm mục tiêu'}
          </button>
        </div>
      </div>

      <div className="card">
        <div className="text-sm text-slate-500">Tổng tiền tiết kiệm</div>
        <div className="text-2xl font-semibold mt-1">{mask(totalAssetsAllTypes)}</div>
        <p className="text-xs text-slate-400 mt-2">
          Để đưa tiền vào/lấy ra khỏi tiết kiệm, dùng loại giao dịch "Chuyển tiền" ở trang Giao dịch —
          thao tác này không được tính là chi tiêu.
        </p>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="card grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <label className="label">Tên mục tiêu</label>
            <input required className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label className="label">Tài khoản tiết kiệm liên kết</label>
            <select className="input" value={form.account_id} onChange={(e) => setForm({ ...form, account_id: e.target.value })}>
              <option value="">-- Không chọn --</option>
              {accounts.map((a) => <option key={a.account_id} value={a.account_id}>{a.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Số tiền mục tiêu (₫)</label>
            <input type="number" className="input" value={form.target_amount} onChange={(e) => setForm({ ...form, target_amount: e.target.value })} />
          </div>
          <div>
            <label className="label">Ngày mục tiêu</label>
            <input type="date" className="input" value={form.target_date} onChange={(e) => setForm({ ...form, target_date: e.target.value })} />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-3">
            <button type="button" className="text-sm text-slate-400 hover:text-slate-600" onClick={handleCancelForm}>Hủy</button>
            <button className="btn-primary">{editingId ? 'Cập nhật' : 'Lưu'}</button>
          </div>
        </form>
      )}

      <div>
        <h2 className="text-sm font-semibold text-slate-500 mb-3">Tài khoản tiết kiệm</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {accounts.length === 0 ? <div className="text-slate-400 text-sm">Chưa có tài khoản tiết kiệm nào.</div> : accounts.map((a) => (
            <div key={a.account_id} className="card">
              <div className="font-medium">{a.name}</div>
              <div className="text-xl font-semibold mt-1">{mask(a.current_balance)}</div>
            </div>
          ))}
        </div>
      </div>

      {goals.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold text-slate-500 mb-3">Mục tiêu tiết kiệm</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {goals.map((g) => (
              <div key={g.id} className="card">
                <div className="flex items-start justify-between">
                  <div className="font-medium">{g.name}</div>
                  <div className="flex gap-3 text-xs">
                    <button className="text-slate-400 hover:text-blue-600" onClick={() => handleEdit(g)}>Sửa</button>
                    <button className="text-slate-400 hover:text-red-600" onClick={() => handleDelete(g)}>Xóa</button>
                  </div>
                </div>
                {g.target_amount && <div className="text-sm text-slate-500 mt-1">Mục tiêu: {mask(g.target_amount)}</div>}
                {g.target_date && <div className="text-xs text-slate-400">Hạn: {formatDate(g.target_date)}</div>}
                {(() => {
                  const acc = accounts.find((a) => a.account_id === g.account_id)
                  if (!g.target_amount) return null
                  if (!acc) return <div className="text-xs text-slate-400 mt-2">Liên kết một tài khoản tiết kiệm để theo dõi tiến độ.</div>
                  const p = savingsGoalProgress(g, acc.current_balance)
                  if (!p) return null
                  return (
                    <div className="mt-2">
                      <div className="flex justify-between text-xs text-slate-500">
                        <span>Đã có {mask(p.saved)}</span>
                        <span className="font-semibold">{p.pct.toFixed(0)}%</span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-2 mt-1">
                        <div className={`h-2 rounded-full ${p.reached ? 'bg-emerald-500' : p.overdue ? 'bg-red-500' : 'bg-brand-500'}`} style={{ width: `${p.pct}%` }} />
                      </div>
                      <div className={`text-xs mt-1.5 ${p.overdue ? 'text-red-600' : p.reached ? 'text-emerald-600' : 'text-slate-500'}`}>
                        {p.reached
                          ? '🎉 Đã đạt mục tiêu!'
                          : p.overdue
                            ? `Đã quá hạn, còn thiếu ${mask(p.remaining)}`
                            : p.monthlyNeeded != null
                              ? `Còn thiếu ${mask(p.remaining)} · cần để dành ${mask(p.monthlyNeeded)}/tháng trong ${p.monthsLeft} tháng`
                              : `Còn thiếu ${mask(p.remaining)}`}
                      </div>
                    </div>
                  )
                })()}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
