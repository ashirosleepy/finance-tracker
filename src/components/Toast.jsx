import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'

// Thông báo nổi dùng chung cho cả app (thay cho alert() của trình duyệt).
//   const toast = useToast()
//   toast.error('Không lưu được')            // đỏ, tự ẩn sau 7s
//   toast.success('Đã lưu')                  // xanh, tự ẩn sau 4s
//   toast.info('Đã thêm', { undo: fn })      // kèm nút Hoàn tác
// Ngoài ra bắt mọi lỗi Promise không ai xử lý (unhandledrejection) và hiện thành toast lỗi,
// để thao tác hỏng không bao giờ "im lặng".

const ToastContext = createContext(null)

const DURATION = { error: 7000, success: 4000, info: 6000 }
const STYLE = {
  error: 'bg-red-700 text-white',
  success: 'bg-emerald-700 text-white',
  info: 'bg-slate-800 text-white',
}

export function errorMessage(err) {
  if (!err) return 'Lỗi không xác định'
  const msg = err.message || String(err)
  if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) return 'Mất kết nối mạng — kiểm tra Internet rồi thử lại.'
  if (/violates foreign key constraint/i.test(msg)) return 'Không thể xóa vì còn dữ liệu liên kết.'
  if (/JWT expired|invalid JWT|not authenticated/i.test(msg)) return 'Phiên đăng nhập đã hết hạn — hãy tải lại trang và đăng nhập lại.'
  return msg
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const timers = useRef({})
  const nextId = useRef(1)

  const dismiss = useCallback((id) => {
    clearTimeout(timers.current[id])
    delete timers.current[id]
    setToasts((list) => list.filter((t) => t.id !== id))
  }, [])

  const show = useCallback((type, message, { undo, duration } = {}) => {
    const id = nextId.current++
    setToasts((list) => [...list.slice(-2), { id, type, message, undo }]) // tối đa 3 cái cùng lúc
    timers.current[id] = setTimeout(() => dismiss(id), duration ?? DURATION[type])
    return id
  }, [dismiss])

  const api = useRef(null)
  if (!api.current) {
    api.current = {
      show,
      error: (message, opts) => show('error', typeof message === 'string' ? message : errorMessage(message), opts),
      success: (message, opts) => show('success', message, opts),
      info: (message, opts) => show('info', message, opts),
      dismiss,
    }
  }

  useEffect(() => {
    function onRejection(e) {
      // Lỗi tải chunk do ErrorBoundary xử lý (tự tải lại trang), không cần toast.
      if (/dynamically imported module|Importing a module script/i.test(e.reason?.message || '')) return
      console.error(e.reason)
      api.current.error('Có lỗi xảy ra: ' + errorMessage(e.reason))
    }
    window.addEventListener('unhandledrejection', onRejection)
    const t = timers.current
    return () => {
      window.removeEventListener('unhandledrejection', onRejection)
      Object.values(t).forEach(clearTimeout)
    }
  }, [])

  return (
    <ToastContext.Provider value={api.current}>
      {children}
      <div className="fixed bottom-4 inset-x-3 z-[60] flex flex-col items-center gap-2 pointer-events-none safe-bottom" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.type === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex items-center gap-4 max-w-md w-full sm:w-auto px-4 py-3 text-sm shadow-xl ${STYLE[t.type]}`}
          >
            <span className="flex-1">{t.message}</span>
            {t.undo && (
              <button className="font-semibold underline underline-offset-2 shrink-0" onClick={() => { dismiss(t.id); t.undo() }}>
                Hoàn tác
              </button>
            )}
            <button aria-label="Đóng thông báo" className="opacity-70 hover:opacity-100 shrink-0" onClick={() => dismiss(t.id)}>✕</button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast phải nằm trong <ToastProvider>')
  return ctx
}
