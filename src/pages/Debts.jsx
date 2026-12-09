import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import {
  getDebtBalances, createDebt, updateDebt, deleteDebt,
  recordDebtPayment, addDebtPrincipal, mergeDuplicateDebts, getAccounts,
  createTransaction, getTransactions,
} from '../lib/queries'
import { findDuplicateDebtGroups } from '../lib/calculations'
import { formatVND, formatDate, DEBT_STATUS_LABELS } from '../lib/formatters'
import { useToast } from '../components/Toast'
import LoadError from '../components/LoadError'
import { useLoader } from '../lib/useLoader'

const emptyForm = { direction: 'owed_to_me', person_name: '', principal_amount: '', due_date: '', note: '' }

// Formats a raw numeric string for display with '.' as thousand separators (e.g. "22000000" -> "22.000.000").
// Keeps the underlying state as plain digits so Number(...) elsewhere still works unchanged.
function formatAmountInput(value) {
  const digits = String(value ?? '').replace(/\D/g, '')
  if (!digits) return ''
  return Number(digits).toLocaleString('vi-VN')
}

// Strips everything but digits, so typed '.', ',' or spaces don't end up in the stored value.
function parseAmountInput(value) {
  return String(value ?? '').replace(/\D/g, '')
}

export default function Debts() {
  const toast = useToast()
  const { user } = useAuth()
  const [debts, setDebts] = useState([])
  const [accounts, setAccounts] = useState([])
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [payingDebt, setPayingDebt] = useState(null)
  const [payAmount, setPayAmount] = useState('')
  const [payAccount, setPayAccount] = useState('')
  const [addingDebt, setAddingDebt] = useState(null)
  const [addAmount, setAddAmount] = useState('')
  const [addAccount, setAddAccount] = useState('')
  const [addNote, setAddNote] = useState('')
  const [editingDebt, setEditingDebt] = useState(null)
  const [editForm, setEditForm] = useState(emptyForm)
  const [historyId, setHistoryId] = useState(null)
  const [historyTx, setHistoryTx] = useState([])
  const [saving, setSaving] = useState(false)

  async function load() {
    const [d, a] = await Promise.all([getDebtBalances(), getAccounts()])
    setDebts(d)
    setAccounts(a)
  }
  const { error: loadError, reload: reloadPage } = useLoader(load)

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    try {
      const name = form.person_name.trim()
      const existing = debts.find(
        (d) => d.direction === form.direction && (d.person_name || '').trim().toLowerCase() === name.toLowerCase()
      )
      if (existing) {
        await addDebtPrincipal({
          userId: user.id,
          debt: existing,
          amount: Number(form.principal_amount),
          accountId: payAccount || null,
          note: form.note.trim() || null,
        })
      } else {
        const debt = await createDebt({
          user_id: user.id,
          direction: form.direction,
          person_name: name,
          principal_amount: Number(form.principal_amount),
          due_date: form.due_date || null,
          note: form.note || null,
        })
        // record the matching cash movement so the money-flow stays consistent
        if (payAccount) {
          const tx = {
            user_id: user.id,
            type: form.direction === 'owed_to_me' ? 'debt_lend' : 'debt_borrow',
            amount: debt.principal_amount,
            debt_id: debt.id,
            description: form.direction === 'owed_to_me' ? `Cho ${debt.person_name} mượn` : `Vay từ ${debt.person_name}`,
          }
          if (form.direction === 'owed_to_me') tx.from_account_id = payAccount
          else tx.to_account_id = payAccount
          await createTransaction(tx)
        }
      }
      setForm(emptyForm); setPayAccount(''); setShowForm(false)
      await load()
    } finally {
      setSaving(false)
    }
  }

  async function handleMergeDuplicates() {
    const names = duplicateGroups.map((g) => `${g[0].person_name} (${g.length} khoản)`).join(', ')
    if (!confirm(`Gộp các khoản nợ trùng tên: ${names}?\nLịch sử trả nợ và giao dịch sẽ được giữ nguyên.`)) return
    setSaving(true)
    try {
      for (const group of duplicateGroups) {
        await mergeDuplicateDebts(group)
      }
      setHistoryId(null)
      await load()
    } finally {
      setSaving(false)
    }
  }

  async function handleRecordPayment(e) {
    e.preventDefault()
    if (Number(payAmount) > payingDebt.remaining_amount) {
      toast.error(`Số tiền không được vượt quá ${formatVND(payingDebt.remaining_amount)}`)
      return
    }
    setSaving(true)
    try {
      await recordDebtPayment({
        userId: user.id, debt: payingDebt, amount: Number(payAmount), accountId: payAccount,
      })
      const refreshId = payingDebt.debt_id
      setPayingDebt(null); setPayAmount(''); setPayAccount('')
      await load()
      if (historyId === refreshId) setHistoryTx(await getTransactions({ debtId: refreshId }))
    } finally {
      setSaving(false)
    }
  }

  async function handleAddPrincipal(e) {
    e.preventDefault()
    const amount = Number(addAmount)
    if (!amount || amount <= 0) return
    setSaving(true)
    try {
      await addDebtPrincipal({
        userId: user.id,
        debt: addingDebt,
        amount,
        accountId: addAccount || null,
        note: addNote.trim() || null,
      })
      const refreshId = addingDebt.debt_id
      setAddingDebt(null); setAddAmount(''); setAddAccount(''); setAddNote('')
      await load()
      if (historyId === refreshId) setHistoryTx(await getTransactions({ debtId: refreshId }))
    } finally {
      setSaving(false)
    }
  }

  function openEdit(d) {
    setPayingDebt(null)
    setAddingDebt(null)
    setEditingDebt(d)
    setEditForm({
      direction: d.direction,
      person_name: d.person_name,
      principal_amount: String(d.principal_amount),
      due_date: d.due_date || '',
      note: d.note || '',
    })
  }

  async function handleEditSubmit(e) {
    e.preventDefault()
    setSaving(true)
    try {
      await updateDebt(editingDebt.debt_id, {
        person_name: editForm.person_name.trim(),
        principal_amount: Number(editForm.principal_amount),
        due_date: editForm.due_date || null,
        note: editForm.note || null,
      })
      setEditingDebt(null)
      await load()
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteDebt(d) {
    if (!confirm(`Xóa khoản nợ với ${d.person_name}? Các giao dịch liên quan sẽ không bị xóa.`)) return
    await deleteDebt(d.debt_id)
    if (editingDebt?.debt_id === d.debt_id) setEditingDebt(null)
    if (addingDebt?.debt_id === d.debt_id) setAddingDebt(null)
    if (payingDebt?.debt_id === d.debt_id) setPayingDebt(null)
    if (historyId === d.debt_id) setHistoryId(null)
    await load()
  }

  async function toggleHistory(d) {
    if (historyId === d.debt_id) {
      setHistoryId(null)
      return
    }
    setHistoryId(d.debt_id)
    setHistoryTx(await getTransactions({ debtId: d.debt_id }))
  }

  const iOwe = debts.filter((d) => d.direction === 'i_owe')
  const owedToMe = debts.filter((d) => d.direction === 'owed_to_me')
  const totalIOwe = iOwe.reduce((s, d) => s + Number(d.remaining_amount || 0), 0)
  const totalOwedToMe = owedToMe.reduce((s, d) => s + Number(d.remaining_amount || 0), 0)
  const duplicateGroups = findDuplicateDebtGroups(debts)
  const existingMatch = form.person_name.trim()
    ? debts.find(
        (d) =>
          d.direction === form.direction &&
          (d.person_name || '').trim().toLowerCase() === form.person_name.trim().toLowerCase()
      )
    : null

  function DebtCard({ d }) {
    const isOpen = historyId === d.debt_id
    const statusStyle =
      d.status === 'overdue'
        ? 'bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-400'
        : d.status === 'paid'
        ? 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
        : 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'

    return (
      <div className="card">
        <div className="flex justify-between items-start gap-2">
          <div className="min-w-0">
            <div className="font-medium truncate">{d.person_name}</div>
            <div className="text-xs text-slate-400 mt-0.5">
              Từ {formatDate(d.start_date)}{d.due_date && ` · hạn ${formatDate(d.due_date)}`}
            </div>
          </div>
          <span className={`text-xs px-2.5 py-1 rounded-full whitespace-nowrap font-medium ${statusStyle}`}>
            {DEBT_STATUS_LABELS[d.status]}
          </span>
        </div>

        <div className="mt-3 text-sm text-slate-500 dark:text-slate-400 tabular-nums">
          Gốc: {formatVND(d.principal_amount)} · Đã {d.direction === 'i_owe' ? 'trả' : 'thu'}: {formatVND(d.paid_amount)}
        </div>
        <div className="text-xl font-bold mt-1 tabular-nums">
          {formatVND(d.remaining_amount)}{' '}
          <span className="text-xs font-normal text-slate-400">còn lại</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-3.5">
          {d.status !== 'paid' && (
            <button
              className="btn-secondary text-xs min-h-[36px] px-3 whitespace-nowrap"
              onClick={() => { setAddingDebt(null); setEditingDebt(null); setPayingDebt(d) }}
            >
              {d.direction === 'i_owe' ? 'Trả nợ' : 'Thu nợ'}
            </button>
          )}
          <button
            className="btn-secondary text-xs min-h-[36px] px-3 whitespace-nowrap"
            onClick={() => { setPayingDebt(null); setEditingDebt(null); setAddingDebt(d); setAddAmount(''); setAddAccount(''); setAddNote('') }}
          >
            {d.direction === 'i_owe' ? '+ Nợ thêm' : '+ Cho mượn thêm'}
          </button>
          <button className="btn-secondary text-xs min-h-[36px] px-3 whitespace-nowrap" onClick={() => openEdit(d)}>Sửa</button>
          <button className="btn-secondary text-xs min-h-[36px] px-3 whitespace-nowrap" onClick={() => toggleHistory(d)}>
            {isOpen ? 'Ẩn lịch sử' : 'Lịch sử'}
          </button>
          <button className="text-xs text-red-500 hover:text-red-600 px-2 py-1.5 ml-auto whitespace-nowrap" onClick={() => handleDeleteDebt(d)}>Xóa</button>
        </div>

        {isOpen && (
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-xs">
            {historyTx.length === 0 ? (
              <div className="text-slate-400">Chưa có giao dịch gắn với khoản nợ này.</div>
            ) : (
              historyTx.map((t) => {
                const isAdd = t.type === 'debt_borrow' || t.type === 'debt_lend'
                return (
                  <div key={t.id} className="flex items-center justify-between gap-2 py-1">
                    <div className="min-w-0">
                      <span className="text-slate-700 dark:text-slate-200 truncate block">{t.description || t.type}</span>
                      <span className="text-slate-400">{formatDate(t.occurred_at)}{t.note ? ` · ${t.note}` : ''}</span>
                    </div>
                    <span className={`font-medium tabular-nums whitespace-nowrap ${isAdd ? 'text-amber-600 dark:text-amber-400' : 'text-brand-600 dark:text-brand-400'}`}>
                      {isAdd ? '+' : '-'}{formatVND(t.amount)}
                    </span>
                  </div>
                )
              })
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <LoadError error={loadError} onRetry={reloadPage} />
      <div className="flex items-center justify-between">
        <h1 className="page-title">Nợ</h1>
        <button className="btn-primary" onClick={() => setShowForm((s) => !s)}>
          {showForm ? 'Đóng' : '+ Thêm khoản nợ'}
        </button>
      </div>

      {debts.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="card border-l-4 border-l-sky-400 dark:border-l-sky-500">
            <div className="text-xs font-medium uppercase tracking-wide text-slate-400">Tổng người khác nợ tôi</div>
            <div className="text-2xl font-bold mt-1 tabular-nums text-slate-900 dark:text-slate-100">{formatVND(totalOwedToMe)}</div>
          </div>
          <div className="card border-l-4 border-l-red-500 dark:border-l-red-500">
            <div className="text-xs font-medium uppercase tracking-wide text-slate-400">Tổng tôi đang nợ</div>
            <div className="text-2xl font-bold mt-1 tabular-nums text-red-600 dark:text-red-400">{formatVND(totalIOwe)}</div>
          </div>
        </div>
      )}

      {duplicateGroups.length > 0 && (
        <div className="card border-l-4 border-l-amber-500 dark:border-l-amber-500 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm">
            <div className="font-medium text-amber-700 dark:text-amber-400">
              Phát hiện {duplicateGroups.length} người có nhiều khoản nợ trùng tên
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {duplicateGroups.map((g) => `${g[0].person_name} (${g.length})`).join(' · ')}
            </div>
          </div>
          <button type="button" disabled={saving} onClick={handleMergeDuplicates} className="btn-secondary text-xs shrink-0">
            {saving ? 'Đang gộp...' : 'Gộp các khoản trùng tên'}
          </button>
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="card grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="label">Loại</label>
            <select className="input" value={form.direction} onChange={(e) => setForm({ ...form, direction: e.target.value })}>
              <option value="owed_to_me">Người khác nợ tôi</option>
              <option value="i_owe">Tôi nợ người khác</option>
            </select>
          </div>
          <div>
            <label className="label">Tên người</label>
            <input required className="input" value={form.person_name} onChange={(e) => setForm({ ...form, person_name: e.target.value })} />
            {existingMatch && (
              <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">
                Đã có khoản nợ với "{existingMatch.person_name}" — lưu sẽ tự cộng dồn vào khoản hiện có.
              </p>
            )}
          </div>
          <div>
            <label className="label">Số tiền (₫)</label>
            <div className="relative">
              <input
                type="text"
                inputMode="numeric"
                required
                className="input pr-8"
                value={formatAmountInput(form.principal_amount)}
                onChange={(e) => setForm({ ...form, principal_amount: parseAmountInput(e.target.value) })}
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400 pointer-events-none">₫</span>
            </div>
          </div>
          <div>
            <label className="label">Hạn trả (tùy chọn)</label>
            <input type="date" className="input" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Tài khoản {form.direction === 'owed_to_me' ? 'đưa tiền ra' : 'nhận tiền vào'} (tùy chọn — bỏ trống nếu chỉ muốn ghi sổ nợ, không ảnh hưởng số dư)</label>
            <select className="input" value={payAccount} onChange={(e) => setPayAccount(e.target.value)}>
              <option value="">-- Không ghi nhận dòng tiền --</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="label">Ghi chú</label>
            <input className="input" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </div>
          <div className="sm:col-span-2 flex justify-end">
            <button disabled={saving} className="btn-primary">{saving ? 'Đang lưu...' : 'Lưu'}</button>
          </div>
        </form>
      )}

      {payingDebt && (
        <form onSubmit={handleRecordPayment} className="card grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2 font-medium">
            {payingDebt.direction === 'i_owe' ? 'Trả nợ cho' : 'Thu nợ từ'} {payingDebt.person_name} — còn lại {formatVND(payingDebt.remaining_amount)}
          </div>
          <div>
            <label className="label">Số tiền (₫)</label>
            <div className="relative">
              <input
                type="text"
                inputMode="numeric"
                required
                className="input pr-8"
                value={formatAmountInput(payAmount)}
                onChange={(e) => setPayAmount(parseAmountInput(e.target.value))}
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400 pointer-events-none">₫</span>
            </div>
          </div>
          <div>
            <label className="label">Tài khoản</label>
            <select required className="input" value={payAccount} onChange={(e) => setPayAccount(e.target.value)}>
              <option value="">-- Chọn --</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setPayingDebt(null)}>Hủy</button>
            <button disabled={saving} className="btn-primary">{saving ? 'Đang lưu...' : 'Xác nhận'}</button>
          </div>
        </form>
      )}

      {addingDebt && (
        <form onSubmit={handleAddPrincipal} className="card grid grid-cols-1 sm:grid-cols-2 gap-3 border-l-4 border-l-amber-500">
          <div className="sm:col-span-2 font-medium">
            {addingDebt.direction === 'i_owe' ? `Nợ thêm của ${addingDebt.person_name}` : `Cho ${addingDebt.person_name} mượn thêm`}
            <span className="text-sm font-normal text-slate-400 ml-2">(hiện còn {formatVND(addingDebt.remaining_amount)})</span>
          </div>
          <div>
            <label className="label">Số tiền thêm (₫)</label>
            <div className="relative">
              <input
                type="text"
                inputMode="numeric"
                required
                autoFocus
                className="input pr-8"
                value={formatAmountInput(addAmount)}
                onChange={(e) => setAddAmount(parseAmountInput(e.target.value))}
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400 pointer-events-none">₫</span>
            </div>
          </div>
          <div>
            <label className="label">Tài khoản {addingDebt.direction === 'owed_to_me' ? 'đưa tiền ra' : 'nhận tiền vào'} (tùy chọn)</label>
            <select className="input" value={addAccount} onChange={(e) => setAddAccount(e.target.value)}>
              <option value="">-- Không ghi nhận dòng tiền --</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="label">Ghi chú (tùy chọn)</label>
            <input className="input" placeholder="Ví dụ: Vay thêm đóng tiền nhà" value={addNote} onChange={(e) => setAddNote(e.target.value)} />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setAddingDebt(null)}>Hủy</button>
            <button disabled={saving} className="btn-primary">{saving ? 'Đang lưu...' : 'Xác nhận cộng thêm'}</button>
          </div>
        </form>
      )}

      {editingDebt && (
        <form onSubmit={handleEditSubmit} className="card grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2 font-medium text-brand-700 bg-brand-50 dark:bg-brand-500/15 dark:text-brand-400 rounded-xl px-3 py-2">
            Đang sửa khoản nợ với {editingDebt.person_name}
          </div>
          <div>
            <label className="label">Tên người</label>
            <input required className="input" value={editForm.person_name} onChange={(e) => setEditForm({ ...editForm, person_name: e.target.value })} />
          </div>
          <div>
            <label className="label">Số tiền gốc (₫)</label>
            <div className="relative">
              <input
                type="text"
                inputMode="numeric"
                required
                className="input pr-8"
                value={formatAmountInput(editForm.principal_amount)}
                onChange={(e) => setEditForm({ ...editForm, principal_amount: parseAmountInput(e.target.value) })}
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400 pointer-events-none">₫</span>
            </div>
          </div>
          <div>
            <label className="label">Hạn trả (tùy chọn)</label>
            <input type="date" className="input" value={editForm.due_date} onChange={(e) => setEditForm({ ...editForm, due_date: e.target.value })} />
          </div>
          <div>
            <label className="label">Ghi chú</label>
            <input className="input" value={editForm.note} onChange={(e) => setEditForm({ ...editForm, note: e.target.value })} />
          </div>
          <p className="sm:col-span-2 text-sm text-slate-400">
            Lưu ý: sửa số tiền gốc ở đây chỉ chỉnh lại thông tin khoản nợ, không tự tạo hay xóa giao dịch nào. Nếu số tiền thực tế đã đưa/vay bị sai, hãy sửa luôn giao dịch tương ứng ở trang "Giao dịch".
          </p>
          <div className="sm:col-span-2 flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={() => setEditingDebt(null)}>Hủy</button>
            <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Đang lưu...' : 'Cập nhật'}</button>
          </div>
        </form>
      )}

      <div>
        <h2 className="text-base font-semibold text-slate-500 mb-3">Người khác nợ tôi</h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {owedToMe.length === 0 ? <div className="text-slate-400 text-sm">Chưa có khoản nào.</div> : owedToMe.map((d) => <DebtCard key={d.debt_id} d={d} />)}
        </div>
      </div>
      <div>
        <h2 className="text-base font-semibold text-slate-500 mb-3">Tôi nợ người khác</h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {iOwe.length === 0 ? <div className="text-slate-400 text-sm">Chưa có khoản nào.</div> : iOwe.map((d) => <DebtCard key={d.debt_id} d={d} />)}
        </div>
      </div>
    </div>
  )
}
