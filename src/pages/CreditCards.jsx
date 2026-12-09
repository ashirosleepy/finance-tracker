import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { getCreditCardBalances, getCreditCards, createCreditCard, updateCreditCard, deleteCreditCard } from '../lib/queries'
import { formatVND, formatDate } from '../lib/formatters'
import { creditCardDueInfo, describeDue } from '../lib/calculations'
import { useToast, errorMessage } from '../components/Toast'
import LoadError from '../components/LoadError'
import { useLoader } from '../lib/useLoader'

const DUE_TEXT = { overdue: 'text-red-600', today: 'text-red-600', soon: 'text-amber-600', upcoming: 'text-slate-400' }

const emptyForm = { name: '', credit_limit: '', statement_day: '5', due_day: '20', note: '' }

export default function CreditCards() {
  const toast = useToast()
  const { user } = useAuth()
  const [cards, setCards] = useState([])
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null)
  const [error, setError] = useState('')

  async function load() {
    // Ghép số dư (view) với thông tin gốc của thẻ (ngày sao kê, hạn trả, ghi chú).
    const [balances, raw] = await Promise.all([getCreditCardBalances(), getCreditCards()])
    const byId = Object.fromEntries(raw.map((c) => [c.id, c]))
    setCards(balances.map((b) => ({ ...byId[b.credit_card_id], ...b })))
  }
  const { error: loadError, reload: reloadPage } = useLoader(load)

  function closeForm() {
    setForm(emptyForm); setEditingId(null); setShowForm(false)
  }

  function handleEdit(c) {
    setForm({
      name: c.name || '',
      credit_limit: String(c.credit_limit ?? ''),
      statement_day: String(c.statement_day ?? '5'),
      due_day: String(c.due_day ?? '20'),
      note: c.note || '',
    })
    setEditingId(c.credit_card_id)
    setError('')
    setShowForm(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    const fields = {
      name: form.name, credit_limit: Number(form.credit_limit),
      statement_day: Number(form.statement_day), due_day: Number(form.due_day), note: form.note || null,
    }
    try {
      if (editingId) {
        await updateCreditCard(editingId, { ...fields, updated_at: new Date().toISOString() })
      } else {
        await createCreditCard({ user_id: user.id, ...fields })
      }
      closeForm()
      await load()
    } catch (err) {
      setError('Không lưu được thẻ: ' + errorMessage(err))
    }
  }

  async function handleDelete(c) {
    if (!confirm(`Xóa thẻ "${c.name}"?`)) return
    try { await deleteCreditCard(c.credit_card_id); await load() }
    catch { toast.error('Không thể xóa: thẻ này đang có giao dịch liên kết.') }
  }

  return (
    <div className="space-y-6">
      <LoadError error={loadError} onRetry={reloadPage} />
      <div className="flex items-center justify-between">
        <h1 className="page-title">Thẻ tín dụng</h1>
        <button className="btn-primary" onClick={() => (showForm ? closeForm() : (setForm(emptyForm), setEditingId(null), setShowForm(true)))}>{showForm ? 'Đóng' : '+ Thêm thẻ'}</button>
      </div>

      {error && <div className="card text-sm text-red-600">{error}</div>}

      {showForm && (
        <form onSubmit={handleSubmit} className="card grid grid-cols-1 sm:grid-cols-2 gap-3">
          {editingId && <div className="sm:col-span-2 text-sm font-medium">Sửa thẻ</div>}
          <div className="sm:col-span-2">
            <label className="label">Tên thẻ</label>
            <input required className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label className="label">Hạn mức (₫)</label>
            <input type="number" required className="input" value={form.credit_limit} onChange={(e) => setForm({ ...form, credit_limit: e.target.value })} />
          </div>
          <div>
            <label className="label">Ngày chốt sao kê</label>
            <input type="number" min="1" max="31" required className="input" value={form.statement_day} onChange={(e) => setForm({ ...form, statement_day: e.target.value })} />
          </div>
          <div>
            <label className="label">Ngày đến hạn thanh toán</label>
            <input type="number" min="1" max="31" required className="input" value={form.due_day} onChange={(e) => setForm({ ...form, due_day: e.target.value })} />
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

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {cards.length === 0 ? <div className="text-slate-400 text-sm">Chưa có thẻ nào.</div> : cards.map((c) => {
          const pct = c.credit_limit > 0 ? Math.min(100, (c.used_balance / c.credit_limit) * 100) : 0
          return (
            <div key={c.credit_card_id} className="card">
              <div className="font-medium">{c.name}</div>
              <div className="text-lg font-semibold mt-1">{formatVND(c.used_balance)} <span className="text-xs font-normal text-slate-400">/ {formatVND(c.credit_limit)}</span></div>
              <div className="w-full bg-slate-100 rounded-full h-2 mt-2">
                <div className={`h-2 rounded-full ${pct > 80 ? 'bg-red-500' : 'bg-brand-500'}`} style={{ width: `${pct}%` }} />
              </div>
              <div className="text-xs text-slate-400 mt-2">Khả dụng: {formatVND(c.credit_limit - c.used_balance)}</div>
              {(() => {
                const info = creditCardDueInfo(c)
                if (!info) return null
                return (
                  <div className="text-xs mt-1 space-y-0.5">
                    <div className="text-slate-400">
                      Chốt sao kê ngày {c.statement_day}{info.statementDate ? ` (kỳ tới ${formatDate(info.statementDate)})` : ''}
                    </div>
                    <div className={`${DUE_TEXT[info.urgency]} ${info.urgency !== 'upcoming' ? 'font-semibold' : ''}`}>
                      Hạn trả {formatDate(info.dueDate)} · {info.hasBalance ? describeDue(info.days) : 'không có dư nợ'}
                    </div>
                  </div>
                )
              })()}
              <div className="flex gap-3 text-xs mt-3">
                <button className="text-slate-400 hover:text-blue-600" onClick={() => handleEdit(c)}>Sửa</button>
                <button className="text-slate-400 hover:text-red-600" onClick={() => handleDelete(c)}>Xóa</button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
