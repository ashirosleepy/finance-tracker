import { useState } from 'react'
import { formatVND } from '../lib/formatters'
import { templateToTransaction } from '../lib/calculations'

// Hàng nút "mẫu nhanh" phía trên danh sách giao dịch.
// - Bấm mẫu đủ thông tin -> thêm giao dịch ngay (onQuickAdd).
// - Mẫu thiếu số tiền / tài khoản -> mở form điền sẵn (onOpen).
// - Chế độ "Sửa" để xóa mẫu.
export default function QuickTemplates({ templates, userId, unavailable, onQuickAdd, onOpen, onDelete }) {
  const [managing, setManaging] = useState(false)
  const [busyId, setBusyId] = useState(null)

  if (unavailable) {
    return (
      <div className="card text-xs text-slate-400">
        Mẫu giao dịch nhanh chưa dùng được: hãy chạy file <code>supabase/migrations/0006_transaction_templates.sql</code> trong SQL Editor của Supabase.
      </div>
    )
  }

  if (templates.length === 0) {
    return (
      <div className="text-xs text-slate-400 px-1">
        Mẹo: khi thêm giao dịch, bấm <span className="text-brand-600">☆ Lưu làm mẫu</span> để lần sau thêm chỉ với một chạm.
      </div>
    )
  }

  async function handleClick(tpl) {
    if (managing) return
    const tx = templateToTransaction(tpl, userId)
    if (!tx) { onOpen(tpl); return }
    setBusyId(tpl.id)
    try { await onQuickAdd(tpl, tx) } finally { setBusyId(null) }
  }

  return (
    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
      <span className="text-xs text-slate-400 shrink-0">Mẫu nhanh:</span>
      {templates.map((tpl) => {
        const ready = !!templateToTransaction(tpl, userId)
        return (
          <span key={tpl.id} className="relative shrink-0">
            <button
              type="button"
              disabled={busyId === tpl.id}
              onClick={() => handleClick(tpl)}
              title={ready ? 'Bấm để thêm ngay với ngày giờ hiện tại' : 'Mẫu chưa đủ thông tin — bấm để mở form điền sẵn'}
              className={`whitespace-nowrap px-3 py-1.5 text-sm border-2 transition-transform active:scale-95 disabled:opacity-50 ${
                managing ? 'border-dashed border-slate-300 text-slate-500' : 'border-brand-300 bg-white hover:bg-brand-50 dark:bg-slate-800 dark:border-slate-600'
              }`}
            >
              {tpl.name}
              {tpl.amount ? <span className="ml-1.5 text-xs text-slate-400">{formatVND(tpl.amount)}</span> : <span className="ml-1.5 text-xs text-slate-400">✎</span>}
            </button>
            {managing && (
              <button
                type="button"
                aria-label={`Xóa mẫu ${tpl.name}`}
                className="absolute -top-2 -right-2 w-5 h-5 bg-red-500 text-white text-xs leading-none flex items-center justify-center border-2 border-white"
                onClick={() => onDelete(tpl)}
              >
                ×
              </button>
            )}
          </span>
        )
      })}
      <button type="button" className="text-xs text-slate-400 hover:text-slate-600 shrink-0 ml-1" onClick={() => setManaging((v) => !v)}>
        {managing ? 'Xong' : 'Sửa'}
      </button>
    </div>
  )
}
