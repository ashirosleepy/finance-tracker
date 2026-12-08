import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import {
  getAccounts, getCategories, getCreditCardBalances, getDebtBalances,
  getTransactions, createTransaction, updateTransaction, deleteTransaction,
  getBnplBalances, createInstallmentPlan,
} from '../lib/queries'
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
    setLoading(true)
    const tx = await getTransactions(buildFilterQuery({ offset: 0 }))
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

  useEffect(() => { loadAll() }, [])
  useEffect(() => { loadTransactions() }, [filters])

  async function handleSubmit(payload, id) {
    setShowForm(false)
    setEditingTransaction(null)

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
    setEditingTransaction(tx)
    setShowForm(true)
  }

  function handleCloseForm() {
    setShowForm(false)
    setEditingTransaction(null)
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
          userId={user.id} initialData={editingTransaction}
          onSubmit={handleSubmit} onCancel={handleCloseForm}
        />
      )}

      <div className="card grid grid-cols-2 gap-2.5 overflow-hidden sm:flex sm:flex-wrap sm:items-end sm:gap-2.5">
        <div className="col-span-2 sm:flex-1 sm:min-w-[200px] sm:max-w-xs">
          <input
            className="input py-2.5"
            placeholder="Tìm theo mô tả..."
            value={filters.search}
            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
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
            onClick={() => setFilters(EMPTY_FILTERS)}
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
