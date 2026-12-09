import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import {
  getAccounts, getCategories, getCreditCardBalances, getDebtBalances,
  getTransactions, createTransaction, updateTransaction, deleteTransaction,
  getBnplBalances, createInstallmentPlan,
  getTransactionTemplates, createTransactionTemplate, deleteTransactionTemplate,
} from '../lib/queries'
import { templateFromPayload } from '../lib/calculations'
import QuickTemplates from '../components/QuickTemplates'
import { TRANSACTION_TYPE_LABELS } from '../lib/formatters'
import TransactionForm from '../components/TransactionForm'
import TransactionTable from '../components/TransactionTable'

const PAGE_SIZE = 30
const EMPTY_FILTERS = { type: '', accountId: '', categoryId: '', search: '', fromDate: '', toDate: '' }

export default function Transactions() {
  const { user } = useAuth()
  const [accounts, setAccounts] = useState([])
  const [categories, setCategories] = useState([])
  const [creditCards, setCreditCards] = useState([])
  const [debts, setDebts] = useState([])
  const [bnplAccounts, setBnplAccounts] = useState([])
  const [transactions, setTransactions] = useState([])
  const [showForm, setShowForm] = useState(false)
  const [editingTransaction, setEditingTransaction] = useState(null)
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [searchInput, setSearchInput] = useState('') // chữ đang gõ; chỉ đẩy vào filters sau 300ms ngừng gõ
  const requestId = useRef(0) // bỏ qua kết quả của lần tìm cũ về muộn
  const [templates, setTemplates] = useState([])
  const [templatesUnavailable, setTemplatesUnavailable] = useState(false)
  const [prefill, setPrefill] = useState(null) // mẫu đang điền sẵn vào form
  const [toast, setToast] = useState(null) // { message, undo? }
  const toastTimer = useRef(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const hasActiveFilters = Object.values(filters).some(Boolean)

  async function loadAll() {
    const [acc, cat, cc, dt, bnpl] = await Promise.all([
      getAccounts(), getCategories(), getCreditCardBalances(), getDebtBalances(), getBnplBalances(),
    ])
    setAccounts(acc); setCategories(cat); setCreditCards(cc); setDebts(dt); setBnplAccounts(bnpl)
  }

  function buildFilterQuery(extra = {}) {
    return {
      type: filters.type || undefined,
      accountId: filters.accountId || undefined,
      categoryId: filters.categoryId || undefined,
      search: filters.search || undefined,
      fromDate: filters.fromDate || undefined,
      toDate: filters.toDate || undefined,
      limit: PAGE_SIZE,
      ...extra,
    }
  }

  async function loadTransactions() {
    const id = ++requestId.current
    setLoading(true)
    const tx = await getTransactions(buildFilterQuery({ offset: 0 }))
    if (id !== requestId.current) return
    setTransactions(tx)
    setHasMore(tx.length === PAGE_SIZE)
    setLoading(false)
  }

  async function handleLoadMore() {
    setLoadingMore(true)
    try {
      const next = await getTransactions(buildFilterQuery({ offset: transactions.length }))
      setTransactions((prev) => [...prev, ...next])
      setHasMore(next.length === PAGE_SIZE)
    } finally {
      setLoadingMore(false)
    }
  }

  const [searchParams, setSearchParams] = useSearchParams()
  async function loadTemplates() {
    try {
      setTemplates(await getTransactionTemplates())
      setTemplatesUnavailable(false)
    } catch {
      setTemplatesUnavailable(true) // thường do chưa chạy migration 0006
    }
  }

  function showToast(t) {
    clearTimeout(toastTimer.current)
    setToast(t)
    toastTimer.current = setTimeout(() => setToast(null), 6000)
  }

  async function handleQuickAdd(tpl, tx) {
    try {
      const created = await createTransaction(tx)
      setTransactions((list) => [created, ...list])
      loadAll()
      showToast({
        message: `Đã thêm “${tpl.name}”`,
        undo: async () => {
          setToast(null)
          setTransactions((list) => list.filter((t) => t.id !== created.id))
          try { await deleteTransaction(created.id); loadAll() } catch { await loadTransactions() }
        },
      })
    } catch (err) {
      alert('Không thể thêm giao dịch từ mẫu: ' + (err.message || err))
    }
  }

  function handleOpenTemplate(tpl) {
    setEditingTransaction(null)
    setPrefill(tpl)
    setShowForm(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function handleSaveTemplate(payload) {
    if (!(payload.amount > 0) && !confirm('Mẫu chưa có số tiền — mỗi lần dùng sẽ mở form để nhập số tiền. Vẫn lưu?')) return
    const name = window.prompt('Tên mẫu (vd: Cà phê sáng):', payload.description || '')
    if (name == null || !name.trim()) return
    try {
      await createTransactionTemplate({ ...templateFromPayload(payload, name, user.id), sort_order: templates.length })
      await loadTemplates()
      showToast({ message: `Đã lưu mẫu “${name.trim()}”` })
    } catch (err) {
      alert(templatesUnavailable
        ? 'Chưa lưu được: cần chạy migration 0006_transaction_templates.sql trên Supabase trước.'
        : 'Không lưu được mẫu: ' + (err.message || err))
    }
  }

  async function handleDeleteTemplate(tpl) {
    if (!confirm(`Xóa mẫu “${tpl.name}”? Các giao dịch đã tạo từ mẫu không bị ảnh hưởng.`)) return
    setTemplates((list) => list.filter((t) => t.id !== tpl.id))
    try { await deleteTransactionTemplate(tpl.id) } catch { await loadTemplates() }
  }

  useEffect(() => { loadAll(); loadTemplates() }, [])
  useEffect(() => () => clearTimeout(toastTimer.current), [])
  // Mở sẵn form khi vào từ lối tắt "Thêm giao dịch" của app cài trên điện thoại (?new=1).
  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setEditingTransaction(null); setShowForm(true)
      setSearchParams({}, { replace: true })
    }
  }, [searchParams])
  useEffect(() => { loadTransactions() }, [filters])
  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => (f.search === searchInput.trim() ? f : { ...f, search: searchInput.trim() }))
    }, 300)
    return () => clearTimeout(t)
  }, [searchInput])

  async function handleSubmit(payload, id) {
    setShowForm(false)
    setEditingTransaction(null)
    setPrefill(null)

    if (id) {
      // Optimistic update: patch the row in place immediately
      const previous = transactions
      setTransactions((list) => list.map((t) => (t.id === id ? { ...t, ...payload } : t)))
      try {
        const updated = await updateTransaction(id, payload)
        if (updated) {
          setTransactions((list) => list.map((t) => (t.id === id ? updated : t)))
        }
      } catch (err) {
        setTransactions(previous) // rollback on failure
        alert('Không thể cập nhật giao dịch. Vui lòng thử lại.')
        throw err
      }
      // Balances (accounts/cards/debts) depend on server-side calc, refresh quietly
      loadAll()
    } else if (payload.installment) {
      // Mua trả góp: tạo kế hoạch + các kỳ + giao dịch mua (không optimistic vì tạo nhiều bản ghi)
      const { installment, ...tx } = payload
      try {
        await createInstallmentPlan({
          userId: tx.user_id,
          bnplAccountId: tx.bnpl_account_id,
          name: tx.description || 'Mua trả góp',
          totalAmount: tx.amount,
          months: installment.months,
          feeTotal: installment.feeTotal,
          firstDueDate: installment.firstDueDate,
          occurredAt: tx.occurred_at,
          categoryId: tx.category_id,
          note: tx.note,
        })
      } catch (err) {
        alert('Không thể tạo khoản trả góp: ' + (err.message || err))
        throw err
      }
      await loadTransactions()
      loadAll()
    } else {
      // Optimistic create: show a temporary row right away
      const tempId = `temp-${Date.now()}`
      const optimisticTx = { ...payload, id: tempId, _optimistic: true }
      setTransactions((list) => [optimisticTx, ...list])
      try {
        const created = await createTransaction(payload)
        setTransactions((list) => list.map((t) => (t.id === tempId ? created : t)))
      } catch (err) {
        setTransactions((list) => list.filter((t) => t.id !== tempId)) // rollback on failure
        alert('Không thể thêm giao dịch. Vui lòng thử lại.')
        throw err
      }
      loadAll()
    }
  }

  function handleEdit(tx) {
    setPrefill(null)
    setEditingTransaction(tx)
    setShowForm(true)
  }

  function handleCloseForm() {
    setShowForm(false)
    setEditingTransaction(null)
    setPrefill(null)
  }

  async function handleDelete(id) {
    if (!confirm('Xóa giao dịch này? Số dư liên quan sẽ tự động cập nhật lại.')) return
    const previous = transactions
    setTransactions((list) => list.filter((t) => t.id !== id)) // optimistic remove
    try {
      await deleteTransaction(id)
      loadAll()
    } catch (err) {
      setTransactions(previous) // rollback on failure
      alert('Không thể xóa giao dịch. Vui lòng thử lại.')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="page-title">Giao dịch ✧</h1>
        <button
          className="btn-primary px-3 py-2 text-sm sm:px-4 sm:text-base"
          onClick={() => {
            if (showForm) handleCloseForm()
            else setShowForm(true)
          }}
        >
          {showForm ? 'Đóng' : '+ Thêm giao dịch'}
        </button>
      </div>

      {showForm && (
        <TransactionForm
          accounts={accounts} categories={categories} creditCards={creditCards} debts={debts} bnplAccounts={bnplAccounts}
          userId={user.id} initialData={editingTransaction} prefill={prefill}
          onSubmit={handleSubmit} onCancel={handleCloseForm} onSaveTemplate={handleSaveTemplate}
        />
      )}

      <QuickTemplates
        templates={templates} userId={user.id} unavailable={templatesUnavailable}
        onQuickAdd={handleQuickAdd} onOpen={handleOpenTemplate} onDelete={handleDeleteTemplate}
      />

      {toast && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-4 bg-slate-800 text-white text-sm px-4 py-3 shadow-xl safe-bottom">
          <span>{toast.message}</span>
          {toast.undo && <button className="font-semibold text-brand-300 hover:underline" onClick={toast.undo}>Hoàn tác</button>}
        </div>
      )}

      <div className="card grid grid-cols-2 gap-2.5 overflow-hidden sm:flex sm:flex-wrap sm:items-end sm:gap-2.5">
        <div className="col-span-2 sm:flex-1 sm:min-w-[200px] sm:max-w-xs">
          <input
            className="input py-2.5"
            placeholder="Tìm mô tả, ghi chú hoặc số tiền (50k, 1.5tr)..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>
        <select className="input min-w-0 py-2.5 sm:w-[155px]" value={filters.type} onChange={(e) => setFilters((f) => ({ ...f, type: e.target.value }))}>
          <option value="">Tất cả loại</option>
          {Object.entries(TRANSACTION_TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select className="input min-w-0 py-2.5 sm:w-[155px]" value={filters.accountId} onChange={(e) => setFilters((f) => ({ ...f, accountId: e.target.value }))}>
          <option value="">Tất cả tài khoản</option>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        <select className="input col-span-2 py-2.5 sm:col-span-1 sm:w-[155px]" value={filters.categoryId} onChange={(e) => setFilters((f) => ({ ...f, categoryId: e.target.value }))}>
          <option value="">Tất cả danh mục</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <div className="col-span-2 grid grid-cols-2 gap-2.5 min-w-0 sm:contents">
        <label className="block min-w-0 sm:w-[150px]">
          <span className="block text-xs font-bold text-brand-700/80 dark:text-brand-300/80 mb-1 sm:hidden">Từ ngày</span>
          <input
            type="date"
            aria-label="Từ ngày"
            title="Từ ngày"
            className="input py-2.5 text-sm px-3"
            value={filters.fromDate}
            onChange={(e) => setFilters((f) => ({ ...f, fromDate: e.target.value }))}
          />
        </label>
        <label className="block min-w-0 sm:w-[150px]">
          <span className="block text-xs font-bold text-brand-700/80 dark:text-brand-300/80 mb-1 sm:hidden">Đến ngày</span>
          <input
            type="date"
            aria-label="Đến ngày"
            title="Đến ngày"
            className="input py-2.5 text-sm px-3"
            value={filters.toDate}
            onChange={(e) => setFilters((f) => ({ ...f, toDate: e.target.value }))}
          />
        </label>
        </div>
        {hasActiveFilters && (
          <button
            onClick={() => { setFilters(EMPTY_FILTERS); setSearchInput('') }}
            className="col-span-2 sm:col-span-1 py-2 px-2 text-sm font-bold text-brand-600 hover:text-brand-700 dark:text-brand-300 underline underline-offset-2"
          >
            Xóa lọc
          </button>
        )}
      </div>

      {loading ? <div className="text-slate-400">Đang tải...</div> : (
        <>
          <TransactionTable transactions={transactions} onDelete={handleDelete} onEdit={handleEdit} />
          {hasMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={loadingMore}
                onClick={handleLoadMore}
                className="btn-secondary min-w-[180px]"
              >
                {loadingMore ? 'Đang tải thêm...' : 'Tải thêm giao dịch'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
