import { useMemo, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import {
  getCategories, createCategory, updateCategory, deleteCategory,
  getAllTransactions, getTransactionsByIds, createTransaction, createTransactions, updateTransaction,
  getAccounts, createAccount,
} from '../lib/queries'
import LoadError from '../components/LoadError'
import { useLoader } from '../lib/useLoader'

function csvEscape(value) {
  const s = String(value ?? '')
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

// Các cột giao dịch được đồng bộ khi import.
const TX_FIELDS = [
  'type', 'amount', 'occurred_at',
  'from_account_id', 'to_account_id', 'category_id',
  'credit_card_id', 'debt_id', 'bnpl_account_id',
  'description', 'note', 'affects_balance',
]

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function sameValue(field, a, b) {
  const na = a === undefined || a === '' ? null : a
  const nb = b === undefined || b === '' ? null : b
  if (field === 'amount') return Number(na) === Number(nb)
  if (field === 'occurred_at') {
    if (na === null || nb === null) return na === nb
    return new Date(na).getTime() === new Date(nb).getTime()
  }
  return na === nb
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
  const [importMode, setImportMode] = useState('skip') // 'skip' | 'overwrite'
  const fileInputRef = useRef()

  async function load() { setCategories(await getCategories()) }
  const { error: loadError, reload: reloadPage } = useLoader(load)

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
    setStatus('')
    try {
      const filters = getBackupFilters()
      const [transactions, accounts] = await Promise.all([getAllTransactions(filters), getAccounts()])
      const payload = { version: 2, exported_at: new Date().toISOString(), accounts, categories, transactions }
      downloadFile(`finance-export-${Date.now()}.json`, JSON.stringify(payload, null, 2), 'application/json')
    } catch (err) {
      setStatus('Lỗi export: ' + (err.message || err))
    }
  }

  async function handleExportCSV() {
    setStatus('')
    try {
      const transactions = await getAllTransactions(getBackupFilters())
      const header = ['occurred_at', 'type', 'amount', 'category', 'from_account', 'to_account', 'description', 'note']
      const rows = transactions.map((t) => [
        t.occurred_at, t.type, t.amount, t.category?.name || '', t.from_account?.name || '', t.to_account?.name || '',
        t.description || '', t.note || '',
      ].map(csvEscape))
      // Prepend UTF-8 BOM so Excel displays Vietnamese diacritics properly.
      const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n')
      downloadFile(`transactions-${backupLabel()}-${Date.now()}.csv`, csv, 'text/csv;charset=utf-8;')
    } catch (err) {
      setStatus('Lỗi export: ' + (err.message || err))
    }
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
    const overwrite = importMode === 'overwrite'
    if (overwrite && !confirm(
      'Chế độ GHI ĐÈ sẽ cập nhật danh mục và giao dịch đã có (trùng ID) theo nội dung trong file.\n' +
      'Dữ liệu hiện tại của các dòng đó sẽ bị thay thế. Tiếp tục?'
    )) {
      e.target.value = ''
      return
    }

    setStatus('Đang import...')
    const stats = { catAdded: 0, catUpdated: 0, txAdded: 0, txUpdated: 0, txSkipped: 0, txUnchanged: 0 }
    const errors = []
    try {
      const data = JSON.parse(await file.text())

      // ---- Tài khoản: khớp theo ID, rồi theo tên; chưa có thì tạo mới ----
      const existingAccounts = await getAccounts()
      const accountById = new Set(existingAccounts.map((a) => a.id))
      const existingByName = new Map(
        existingAccounts.map((a) => [a.name.trim().toLowerCase(), a.id])
      )
      const accountIdMap = {}
      for (const a of existingAccounts) accountIdMap[a.id] = a.id

      for (const a of data.accounts || []) {
        const fileId = a.id || a.account_id
        if (fileId && accountById.has(fileId)) { accountIdMap[fileId] = fileId; continue }
        const key = (a.name || '').trim().toLowerCase()
        const existingId = existingByName.get(key)
        if (existingId) {
          accountIdMap[fileId] = existingId
        } else {
          const created = await createAccount({
            user_id: user.id, name: a.name, type: a.type,
            opening_balance: a.opening_balance || a.current_balance || 0, note: a.note,
          })
          accountIdMap[fileId] = created.id
          existingByName.set(key, created.id)
        }
      }

      // ---- Danh mục: khớp theo ID (ghi đè tên/loại nếu chọn), rồi theo tên+loại ----
      const existingCats = await getCategories()
      const catKey = (name, kind) => `${(name || '').trim().toLowerCase()}::${kind || 'expense'}`
      const catById = new Map(existingCats.map((c) => [c.id, c]))
      const existingCatByKey = new Map(existingCats.map((c) => [catKey(c.name, c.kind), c.id]))
      const categoryIdMap = {}
      for (const c of existingCats) categoryIdMap[c.id] = c.id

      for (const c of data.categories || []) {
        if (!c.name) continue
        const name = c.name.trim()
        const kind = c.kind || 'expense'
        const current = c.id ? catById.get(c.id) : null

        if (current) {
          categoryIdMap[c.id] = current.id
          if (overwrite && (current.name !== name || current.kind !== kind)) {
            try {
              await updateCategory(current.id, { name, kind })
              existingCatByKey.delete(catKey(current.name, current.kind))
              existingCatByKey.set(catKey(name, kind), current.id)
              stats.catUpdated++
            } catch (err) {
              errors.push(`danh mục "${name}": ${err.message || err}`)
            }
          }
          continue
        }

        const existingId = existingCatByKey.get(catKey(name, kind))
        if (existingId) {
          categoryIdMap[c.id] = existingId
        } else {
          try {
            const created = await createCategory({ user_id: user.id, name, kind })
            categoryIdMap[c.id] = created.id
            existingCatByKey.set(catKey(name, kind), created.id)
            stats.catAdded++
          } catch (err) {
            errors.push(`danh mục "${name}": ${err.message || err}`)
          }
        }
      }

      // ---- Giao dịch ----
      const fkMaps = {
        from_account_id: accountIdMap,
        to_account_id: accountIdMap,
        category_id: categoryIdMap,
      }
      const mapValue = (field, v) => {
        if (v === undefined || v === null || v === '') return null
        const map = fkMaps[field]
        return map ? (map[v] || v) : v
      }

      const fileTx = data.transactions || []
      const existingTx = await getTransactionsByIds(fileTx.map((t) => t.id))
      const existingTxById = new Map(existingTx.map((t) => [t.id, t]))

      const toInsert = []
      const toUpdate = []
      for (const [i, t] of fileTx.entries()) {
        const existing = t.id ? existingTxById.get(t.id) : null
        if (existing) {
          if (!overwrite) { stats.txSkipped++; continue }
          const patch = {}
          for (const field of TX_FIELDS) {
            if (!(field in t)) continue
            const next = mapValue(field, t[field])
            if (!sameValue(field, existing[field], next)) patch[field] = next
          }
          if (Object.keys(patch).length === 0) stats.txUnchanged++
          else toUpdate.push({ index: i, id: existing.id, patch })
        } else {
          const row = { user_id: user.id }
          for (const field of TX_FIELDS) row[field] = mapValue(field, t[field])
          row.affects_balance = t.affects_balance ?? true
          if (typeof t.id === 'string' && UUID_RE.test(t.id)) row.id = t.id // giữ ID để import lại không bị nhân đôi
          toInsert.push({ index: i, row })
        }
      }

      // Thêm mới theo lô; lô lỗi thì thử từng dòng để biết dòng nào hỏng.
      const CHUNK = 200
      for (let i = 0; i < toInsert.length; i += CHUNK) {
        setStatus(`Đang import... thêm ${Math.min(i + CHUNK, toInsert.length)}/${toInsert.length} giao dịch mới`)
        const chunk = toInsert.slice(i, i + CHUNK)
        try {
          await createTransactions(chunk.map((x) => x.row))
          stats.txAdded += chunk.length
        } catch {
          for (const item of chunk) {
            let lastErr = null
            try {
              await createTransaction(item.row)
              stats.txAdded++
              continue
            } catch (err) { lastErr = err }
            if (item.row.id) {
              try {
                const { id: _drop, ...rest } = item.row
                await createTransaction(rest)
                stats.txAdded++
                continue
              } catch (err) { lastErr = err }
            }
            errors.push(`dòng ${item.index + 1}: ${lastErr?.message || lastErr}`)
          }
        }
      }

      // Ghi đè các giao dịch đã có (chỉ cập nhật những cột thực sự khác).
      const PAR = 10
      for (let i = 0; i < toUpdate.length; i += PAR) {
        setStatus(`Đang import... cập nhật ${Math.min(i + PAR, toUpdate.length)}/${toUpdate.length} giao dịch`)
        const chunk = toUpdate.slice(i, i + PAR)
        const results = await Promise.allSettled(chunk.map((x) => updateTransaction(x.id, x.patch)))
        results.forEach((r, k) => {
          if (r.status === 'fulfilled') stats.txUpdated++
          else errors.push(`dòng ${chunk[k].index + 1}: ${r.reason?.message || r.reason}`)
        })
      }

      const parts = [`+${stats.txAdded} giao dịch mới`]
      if (overwrite) parts.push(`${stats.txUpdated} giao dịch được ghi đè`, `${stats.txUnchanged} không đổi`)
      else if (stats.txSkipped) parts.push(`bỏ qua ${stats.txSkipped} giao dịch đã tồn tại`)
      if (stats.catAdded) parts.push(`+${stats.catAdded} danh mục`)
      if (stats.catUpdated) parts.push(`${stats.catUpdated} danh mục được cập nhật`)
      let msg = `Import xong: ${parts.join(', ')}.`
      if (errors.length > 0) {
        msg += ` Lỗi ${errors.length} mục: ${errors.slice(0, 3).join(' | ')}${errors.length > 3 ? ' ...' : ''}`
      }
      setStatus(msg)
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
      <LoadError error={loadError} onRetry={reloadPage} />
      <h1 className="page-title">Cài đặt</h1>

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
        <div className="flex flex-wrap gap-2 mb-4">
          <button className="btn-secondary" disabled={backupRange !== 'all' && !backupPeriod} onClick={handleExportJSON}>Export JSON</button>
          <button className="btn-secondary" disabled={backupRange !== 'all' && !backupPeriod} onClick={handleExportCSV}>Export CSV (giao dịch)</button>
        </div>

        <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-2">
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm">
              <span className="block text-slate-500 mb-1">Khi import gặp dữ liệu đã có (trùng ID)</span>
              <select className="input" value={importMode} onChange={(e) => setImportMode(e.target.value)}>
                <option value="skip">Giữ dữ liệu cũ, chỉ thêm mục mới</option>
                <option value="overwrite">Ghi đè bằng dữ liệu trong file</option>
              </select>
            </label>
            <button className="btn-secondary" onClick={() => fileInputRef.current.click()}>Import JSON</button>
            <input ref={fileInputRef} type="file" accept="application/json" hidden onChange={handleImportJSON} />
          </div>
          <p className="text-xs text-slate-400">
            {importMode === 'overwrite'
              ? 'Ghi đè: danh mục (tên, loại) và giao dịch (phân loại, số tiền, tài khoản, mô tả...) trùng ID sẽ được cập nhật theo file. Mục chưa có vẫn được thêm mới. Hãy export sao lưu trước khi ghi đè.'
              : 'Giao dịch và danh mục đã có sẽ được giữ nguyên; chỉ những mục chưa có mới được thêm (import lại cùng một file sẽ không bị nhân đôi).'}
          </p>
        </div>

        {status && <p className="text-sm text-slate-500 dark:text-slate-400 mt-3">{status}</p>}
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
