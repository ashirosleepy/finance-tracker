import { errorMessage } from './Toast'

// Khối báo lỗi khi tải dữ liệu của một trang thất bại, kèm nút thử lại.
export default function LoadError({ error, onRetry }) {
  if (!error) return null
  return (
    <div role="alert" className="card border-red-300 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="font-semibold text-red-600">Không tải được dữ liệu</div>
        <div className="text-sm text-slate-500 dark:text-slate-400">{errorMessage(error)}</div>
      </div>
      {onRetry && <button className="btn-primary shrink-0" onClick={onRetry}>Thử lại</button>}
    </div>
  )
}
