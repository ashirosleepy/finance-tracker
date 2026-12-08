import { useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import {
  getCategories, createCategory, updateCategory, deleteCategory,
  getTransactions, getAccounts, createTransaction, createAccount,
} from '../lib/queries'

function csvEscape(value) {
  const s = String(value ?? '')
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export default function Settings() {
  const { user } = useAuth()
  const [categories, setCategories] = useState([])
  const [newCat, setNewCat] = useState({ name: '', kind: 'expense' })
  const [editingCat, setEditingCat] = useState(null) // { id, name }
  const [catError, setCatError] = useState('')
  const [status, setStatus] = useState('')
  const [backupRange, setBackupRange] = useState('all')
  const [backupPeriod, setBackupPeriod] = useState('')
  const fileInputRef = useRef()

  async function load() { setCategories(await getCategories()) }
  useEffect(() => { load() }, [])

  const expenseCategories = useMemo(() => categories.filter((c) => c.kind === 'expense'), [categories])
  const incomeCategories = useMemo(() => categories.filter((c) => c.kind === 'income'), [categories])

  async function handleAddCategory(e) {
    e.preventDefault()
    const name = newCat.name.trim()
    if (!name) return
    setCatError('')
    try {
      await createCategory({ user_id: user.id, name, kind: newCat.kind })
      setNewCat({ name: '', kind: newCat.kind })
      await load()
    } catch (err) {
      setCatError('Không thể thêm danh mục: ' + (err.message || err))
    }
  }

  async function handleSaveCategory(e) {
    e.preventDefault()
    if (!editingCat) return
    const name = editingCat.name.trim()
    if (!name) return
    setCatError('')
    try {
      await updateCategory(editingCat.id, { name })
      setEditingCat(null)
      await load()
    } catch (err) {
      setCatError('Không thể đổi tên danh mục: ' + (err.message || err))
    }
  }

  async function handleDeleteCategory(cat) {
    if (!confirm(`Xóa danh mục "${cat.name}"?`)) return
    setCatError('')
    try {
      await deleteCategory(cat.id)
      if (editingCat?.id === cat.id) setEditingCat(null)
      await load()
    } catch {
      setCatError(`Không thể xóa "${cat.name}" vì đang có giao dịch sử dụng danh mục này.`)
    }
  }

  function getBackupFilters() {
    if (backupRange === 'all' || !backupPeriod) return {}

    if (backupRange === 'month') {
      const [year, month] = backupPeriod.split('-').map(Number)
      const lastDay = new Date(year, month, 0).getDate()
      return { fromDate: `${backupPeriod}-01`, toDate: `${backupPeriod}-${String(lastDay).padStart(2, '0')}` }
    }

    const [yearPart, weekPart] = backupPeriod.split('-W').map(Number)
    const firstDayOfYear = new Date(yearPart, 0, 1)
    const dayOfWeek = firstDayOfYear.getDay() || 7
    const firstMonday = new Date(yearPart, 0, 1 + (dayOfWeek <= 4 ? 1 - dayOfWeek : 8 - dayOfWeek))
    const start = new Date(firstMonday)
    start.setDate(firstMonday.getDate() + (weekPart - 1) * 7)
    const end = new Date(start)
    end.setDate(start.getDate() + 6)
    const toLocalDate = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    return { fromDate: toLocalDate(start), toDate: toLocalDate(end) }
  }

  function backupLabel() {
    if (backupRange === 'month') return backupPeriod.replace('-', '')
    if (backupRange === 'week') return backupPeriod.replace('-', '')
    return 'all'
  }

  async function handleExportJSON() {
    const filters = getBackupFilters()
    const [transactions, accounts] = await Promise.all([getTransactions(filters), getAccounts()])
    const payload = { exported_at: new Date().toISOString(), accounts, categories, transactions }
    downloadFile(`finance-export-${Date.now()}.json`, JSON.stringify(payload, null, 2), 'application/json')
  }

  async function handleExportCSV() {
    const transactions = await getTransactions(getBackupFilters())
    const header = ['occurred_at', 'type', 'amount', 'category', 'from_account', 'to_account', 'description', 'note']
    const rows = transactions.map((t) => [
      t.occurred_at, t.type, t.amount, t.category?.name || '', t.from_account?.name || '', t.to_account?.name || '',
      t.description || '', t.note || '',
    ].map(csvEscape))
    // Prepend UTF-8 BOM so Excel displays Vietnamese diacritics properly.
    const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n')
    downloadFile(`transactions-${backupLabel()}-${Date.now()}.csv`, csv, 'text/csv;charset=utf-8;')
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = filename; a.click()
    URL.revokeObjectURL(url)
  }

  async function handleImportJSON(e) {
    const file = e.target.files[0]
    if (!file) return
    setStatus('Đang import...')
    try {
      const text = await file.text()
      const data = JSON.parse(text)

      const existingAccounts = await getAccounts()
      const existingByName = new Map(
        existingAccounts.map((a) => [a.name.trim().toLowerCase(), a.id])
      )
      const accountIdMap = {}
      for (const a of existingAccounts) accountIdMap[a.id] = a.id

      for (const a of data.accounts || []) {
        const key = (a.name || '').trim().toLowerCase()
        const existingId = existingByName.get(key)
        if (existingId) {
          accountIdMap[a.id || a.account_id] = existingId
        } else {
          const created = await createAccount({
            user_id: user.id, name: a.name, type: a.type,
            opening_balance: a.opening_balance || a.current_balance || 0, note: a.note,
          })
          accountIdMap[a.id || a.account_id] = created.id
          existingByName.set(key, created.id)
        }
      }

      const existingCats = await getCategories()
      const catKey = (name, kind) => `${(name || '').trim().toLowerCase()}::${kind || 'expense'}`
      const existingCatByKey = new Map(existingCats.map((c) => [catKey(c.name, c.kind), c.id]))
      const categoryIdMap = {}
      for (const c of existingCats) categoryIdMap[c.id] = c.id

      for (const c of data.categories || []) {
        const key = catKey(c.name, c.kind)
        const existingId = existingCatByKey.get(key)
        if (existingId) {
          categoryIdMap[c.id] = existingId
        } else if (c.name) {
          const created = await createCategory({ user_id: user.id, name: c.name.trim(), kind: c.kind || 'expense' })
          categoryIdMap[c.id] = created.id
          existingCatByKey.set(key, created.id)
        }
      }

      let okCount = 0
      const errors = []
      for (const [i, t] of (data.transactions || []).entries()) {
        try {
          await createTransaction({
            user_id: user.id,
            type: t.type,
            amount: t.amount,
            occurred_at: t.occurred_at,
            from_account_id: t.from_account_id ? (accountIdMap[t.from_account_id] || t.from_account_id) : null,
            to_account_id: t.to_account_id ? (accountIdMap[t.to_account_id] || t.to_account_id) : null,
            category_id: t.category_id ? (categoryIdMap[t.category_id] || t.category_id) : null,
            credit_card_id: t.credit_card_id || null,
            debt_id: t.debt_id || null,
            bnpl_account_id: t.bnpl_account_id || null,
            description: t.description,
            note: t.note,
            affects_balance: t.affects_balance ?? true,
          })
          okCount++
        } catch (rowErr) {
          errors.push(`dòng ${i + 1}: ${rowErr.message}`)
        }
      }
      const total = (data.transactions || []).length
      if (errors.length === 0) {
        setStatus(`Import thành công! Đã thêm ${okCount}/${total} giao dịch.`)
      } else {
        setStatus(`Đã thêm ${okCount}/${total} giao dịch. Lỗi ${errors.length} dòng: ${errors.slice(0, 3).join(' | ')}${errors.length > 3 ? ' ...' : ''}`)
      }
      await load()
    } catch (err) {
      setStatus('Lỗi import: ' + err.message)
    }
    e.target.value = ''
  }

  function renderCategoryGroup(title, list, badgeClass) {
    return (
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">{title}</span>
          <span className="text-xs text-slate-400">{list.length} mục</span>
        </div>
        {list.length === 0 ? (
          <p className="text-xs text-slate-400">Chưa có danh mục nào.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {list.map((c) => {
              const isEditing = editingCat?.id === c.id
              if (isEditing) {
                return (
                  <form key={c.id} onSubmit={handleSaveCategory} className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 rounded-xl px-2 py-1 border border-brand-500/40">
                    <input
                      autoFocus
                      className="bg-transparent text-xs px-1 py-0.5 focus:outline-none w-28"
                      value={editingCat.name}
                      onChange={(e) => setEditingCat({ ...editingCat, name: e.target.value })}
                    />
                    <button type="submit" className="text-xs font-medium text-brand-600 dark:text-brand-400 hover:underline">Lưu</button>
                    <button type="button" onClick={() => setEditingCat(null)} className="text-xs text-slate-400 hover:text-slate-600">Hủy</button>
                  </form>
                )
              }
              return (
                <div key={c.id} className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full ${badgeClass}`}>
                  <span>{c.name}</span>
                  <button
                    type="button"
                    title="Đổi tên"
                    onClick={() => setEditingCat({ id: c.id, name: c.name })}
                    className="opacity-60 hover:opacity-100 ml-0.5"
                  >
                    ✎
                  </button>
                  <button
                    type="button"
                    title="Xóa danh mục"
                    onClick={() => handleDeleteCategory(c)}
                    className="opacity-60 hover:opacity-100 hover:text-red-600 dark:hover:text-red-400"
                  >
                    ×
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-8 max-w-2xl">
      <h1 className="text-xl font-semibold">Cài đặt</h1>

      <div className="card space-y-4">
        <h2 className="font-medium">Quản lý danh mục</h2>
        <form onSubmit={handleAddCategory} className="flex flex-col sm:flex-row gap-2">
          <input className="input" placeholder="Tên danh mục mới" value={newCat.name} onChange={(e) => setNewCat({ ...newCat, name: e.target.value })} />
          <div className="flex gap-2">
            <select className="input sm:w-[140px]" value={newCat.kind} onChange={(e) => setNewCat({ ...newCat, kind: e.target.value })}>
              <option value="expense">Chi tiêu</option>
              <option value="income">Thu nhập</option>
            </select>
            <button className="btn-primary whitespace-nowrap">+ Thêm</button>
          </div>
        </form>
        {catError && (
          <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/60 rounded-xl px-3 py-2">
            {catError}
          </p>
        )}
        <div className="space-y-4 pt-1">
          {renderCategoryGroup('Chi tiêu', expenseCategories, 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200')}
          {renderCategoryGroup('Thu nhập', incomeCategories, 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-400')}
        </div>
      </div>

      <div className="card">
        <h2 className="font-medium mb-3">Sao lưu &amp; dữ liệu</h2>
        <div className="flex flex-wrap items-end gap-3 mb-3">
          <label className="text-sm">
            <span className="block text-slate-500 mb-1">Phạm vi giao dịch</span>
            <select className="input" value={backupRange} onChange={(e) => { setBackupRange(e.target.value); setBackupPeriod('') }}>
              <option value="all">Tất cả thời gian</option>
              <option value="month">Theo tháng</option>
              <option value="week">Theo tuần</option>
            </select>
          </label>
          {backupRange === 'month' && (
            <label className="text-sm">
              <span className="block text-slate-500 mb-1">Chọn tháng</span>
              <input className="input" type="month" value={backupPeriod} onChange={(e) => setBackupPeriod(e.target.value)} />
            </label>
          )}
          {backupRange === 'week' && (
            <label className="text-sm">
              <span className="block text-slate-500 mb-1">Chọn tuần</span>
              <input className="input" type="week" value={backupPeriod} onChange={(e) => setBackupPeriod(e.target.value)} />
            </label>
          )}
        </div>
        <div className="flex flex-wrap gap-2 mb-3">
          <button className="btn-secondary" disabled={backupRange !== 'all' && !backupPeriod} onClick={handleExportJSON}>Export JSON</button>
          <button className="btn-secondary" disabled={backupRange !== 'all' && !backupPeriod} onClick={handleExportCSV}>Export CSV (giao dịch)</button>
          <button className="btn-secondary" onClick={() => fileInputRef.current.click()}>Import JSON</button>
          <input ref={fileInputRef} type="file" accept="application/json" hidden onChange={handleImportJSON} />
        </div>
        {status && <p className="text-sm text-slate-500 dark:text-slate-400">{status}</p>}
        <p className="text-xs text-slate-400 mt-2">
          Dữ liệu được lưu trực tiếp trên Supabase (PostgreSQL) nên sẽ không mất khi bạn cập nhật code website.
          Export chỉ để bạn tự sao lưu thêm phòng trường hợp cần khôi phục.
        </p>
      </div>

      <div className="card">
        <h2 className="font-medium mb-2">Tài khoản đăng nhập</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">{user?.email}</p>
      </div>
    </div>
  )
}
