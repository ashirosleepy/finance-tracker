import { Component } from 'react'

// Bắt lỗi render và lỗi tải code (lazy chunk) để app không bị trắng trang.
//
// Lỗi tải chunk thường xảy ra khi vừa deploy bản mới trong lúc tab cũ còn mở: file JS
// cũ (tên có mã băm) đã bị thay. Khi đó tự tải lại trang MỘT lần để lấy bản mới; nếu
// vẫn lỗi (ví dụ mất mạng) thì hiện nút "Tải lại" thay vì lặp vô hạn.
//
// `resetKey` đổi (vd đường dẫn trang) -> tự xóa lỗi, để chuyển sang trang khác vẫn dùng được.

const RELOAD_FLAG = 'ft-chunk-reload-at'

export function isChunkLoadError(error) {
  const msg = error?.message || ''
  return error?.name === 'ChunkLoadError' ||
    /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i.test(msg)
}

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info?.componentStack)
    if (isChunkLoadError(error)) {
      let last = 0
      try { last = Number(sessionStorage.getItem(RELOAD_FLAG)) || 0 } catch { /* sessionStorage có thể bị chặn */ }
      if (Date.now() - last > 30_000) {
        try { sessionStorage.setItem(RELOAD_FLAG, String(Date.now())) } catch { /* bỏ qua */ }
        window.location.reload()
      }
    }
  }

  componentDidUpdate(prevProps) {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) this.setState({ error: null })
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children

    const chunk = isChunkLoadError(error)
    return (
      <div className={this.props.fullScreen ? 'min-h-screen flex items-center justify-center p-4' : 'py-10'}>
        <div className="card max-w-md mx-auto text-center space-y-3">
          <div className="text-3xl" aria-hidden="true">(╥﹏╥)</div>
          <h2 className="font-semibold text-lg">{chunk ? 'Không tải được trang' : 'Trang này gặp lỗi'}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {chunk
              ? 'Có thể vừa có bản cập nhật mới hoặc mạng đang chập chờn. Tải lại trang để tiếp tục.'
              : 'Dữ liệu của bạn không bị ảnh hưởng. Tải lại trang thường sẽ hết lỗi.'}
          </p>
          {!chunk && error?.message && (
            <details className="text-left text-xs text-slate-400">
              <summary className="cursor-pointer">Chi tiết lỗi</summary>
              <pre className="mt-2 whitespace-pre-wrap break-words">{error.message}</pre>
            </details>
          )}
          <div className="flex justify-center gap-3 pt-1">
            {!this.props.fullScreen && (
              <button className="btn-secondary" onClick={() => this.setState({ error: null })}>Thử lại</button>
            )}
            <button className="btn-primary" onClick={() => window.location.reload()}>Tải lại trang</button>
          </div>
        </div>
      </div>
    )
  }
}
