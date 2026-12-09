import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import {
  getDebtBalances, getRecurringPayments, getInstallmentPayments, getBnplBalances,
  getBudgets, getCategories, getAllTransactions, getCreditCards, getCreditCardBalances,
  getNotifications, syncNotifications, markNotificationsRead, pruneNotifications,
} from '../lib/queries'
import { buildAlerts } from '../lib/alerts'
import { startOfMonth } from '../lib/calculations'

const REFRESH_MS = 5 * 60 * 1000

// Tải từng nguồn riêng: một nguồn lỗi (vd bảng chưa tạo) không làm mất các cảnh báo khác.
const safe = (p) => p.catch(() => [])

export default function NotificationBell() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [alerts, setAlerts] = useState([]) // [{ ...alert, notificationId, isRead }]
  const [loading, setLoading] = useState(false)
  const boxRef = useRef(null)

  const load = useCallback(async () => {
    if (!user) return
    setLoading(true)
    try {
      // Cùng định dạng với Dashboard (ISO đầy đủ) để cache dùng chung, không tải 2 lần.
      const monthStart = startOfMonth(new Date()).toISOString()
      const [debtBalances, recurring, installments, bnplBalances, budgets, categories, monthTransactions, cards, cardBalances] =
        await Promise.all([
          safe(getDebtBalances()), safe(getRecurringPayments()), safe(getInstallmentPayments({ unpaidOnly: true })),
          safe(getBnplBalances()), safe(getBudgets()), safe(getCategories()),
          safe(getAllTransactions({ fromDate: monthStart })), safe(getCreditCards()), safe(getCreditCardBalances()),
        ])
      const creditCards = cardBalances.map((b) => ({ ...cards.find((c) => c.id === b.credit_card_id), ...b }))
      const list = buildAlerts({ debtBalances, recurring, installments, bnplBalances, budgets, categories, monthTransactions, creditCards })

      // Ghép với bảng notifications để biết cái nào đã đọc. Nếu bảng lỗi thì vẫn hiện cảnh báo (coi như chưa đọc).
      let rows = []
      try {
        rows = await getNotifications()
        const added = await syncNotifications(user.id, list, rows)
        rows = [...added, ...rows]
      } catch { /* bỏ qua */ }
      const byKey = Object.fromEntries(rows.map((n) => [n.type, n]))
      setAlerts(list.map((a) => ({ ...a, notificationId: byKey[a.key]?.id, isRead: !!byKey[a.key]?.is_read })))
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    pruneNotifications().catch(() => {})
    const t = setInterval(load, REFRESH_MS)
    return () => clearInterval(t)
  }, [load])

  // Tải lần đầu + tải lại khi chuyển trang (vd vừa bấm "Đã trả" ở trang khác) và đóng dropdown.
  useEffect(() => { setOpen(false); load() }, [location.pathname])

  useEffect(() => {
    if (!open) return
    const onClick = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onClick); document.removeEventListener('keydown', onKey) }
  }, [open])

  const unread = alerts.filter((a) => !a.isRead)

  async function markAllRead() {
    const ids = unread.map((a) => a.notificationId).filter(Boolean)
    setAlerts((list) => list.map((a) => ({ ...a, isRead: true })))
    try { await markNotificationsRead(ids) } catch { /* bỏ qua */ }
  }

  async function openAlert(a) {
    setOpen(false)
    if (!a.isRead) {
      setAlerts((list) => list.map((x) => (x.key === a.key ? { ...x, isRead: true } : x)))
      if (a.notificationId) markNotificationsRead([a.notificationId]).catch(() => {})
    }
    navigate(a.link)
  }

  return (
    <div className="relative" ref={boxRef}>
      <button
        type="button"
        aria-label={`Thông báo${unread.length ? ` (${unread.length} chưa đọc)` : ''}`}
        className="relative w-10 h-10 flex items-center justify-center bg-white/70 border-[3px] border-transparent hover:border-brand-300 dark:bg-slate-800 dark:text-slate-200"
        onClick={() => setOpen((v) => !v)}
      >
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square">
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {unread.length > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 bg-red-500 text-white text-[11px] font-bold flex items-center justify-center border-2 border-white">
            {unread.length > 9 ? '9+' : unread.length}
          </span>
        )}
      </button>

      {open && (
        <div className="notif-panel fixed inset-x-3 top-24 z-50 md:absolute md:inset-x-auto md:left-0 md:top-12 md:w-[22rem]">
          {/* Điện thoại: ghim theo màn hình, cách 2 mép 12px. Laptop: thả xuống dưới chuông, tràn sang phần nội dung. */}
          <div className="flex items-center justify-between px-3 py-2 border-b border-slate-100 dark:border-slate-700">
            <span className="font-semibold text-sm">Thông báo</span>
            {unread.length > 0 && (
              <button className="text-xs text-brand-600 hover:underline" onClick={markAllRead}>Đánh dấu đã đọc tất cả</button>
            )}
          </div>
          <div className="max-h-[60vh] overflow-y-auto">
            {alerts.length === 0 ? (
              <div className="px-3 py-6 text-center text-sm text-slate-400">{loading ? 'Đang kiểm tra...' : 'Không có gì cần chú ý ✧'}</div>
            ) : alerts.map((a) => (
              <button
                key={a.key}
                className={`w-full text-left px-3 py-2.5 border-b last:border-0 border-slate-50 dark:border-slate-800 hover:bg-brand-50 dark:hover:bg-slate-800 flex gap-2 ${a.isRead ? 'opacity-60' : ''}`}
                onClick={() => openAlert(a)}
              >
                <span className={`mt-1.5 w-2 h-2 shrink-0 rounded-full ${a.isRead ? 'bg-transparent' : a.level === 'danger' ? 'bg-red-500' : 'bg-amber-500'}`} />
                <span className="min-w-0">
                  <span className={`block text-sm font-medium ${a.level === 'danger' ? 'text-red-600' : 'text-amber-700 dark:text-amber-400'}`}>{a.title}</span>
                  <span className="block text-xs text-slate-500 dark:text-slate-400">{a.message}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
