import { useState } from 'react'

function shouldShowIosBanner() {
  if (typeof window === 'undefined') return false
  if (localStorage.getItem('ios_install_dismissed') === '1') return false
  const isStandalone = window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches
  if (isStandalone) return false
  const ua = window.navigator.userAgent || ''
  return /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

export default function IosInstallBanner() {
  const [visible, setVisible] = useState(shouldShowIosBanner)

  if (!visible) return null

  function dismiss() {
    localStorage.setItem('ios_install_dismissed', '1')
    setVisible(false)
  }

  return (
    <div className="card mb-4 flex items-start justify-between gap-3 text-base">
      <div>
        <div className="font-bold text-brand-600 dark:text-brand-300">
          Cài thành app trên iPhone
        </div>
        <p className="text-slate-600 dark:text-slate-300 leading-snug">
          Mở web bằng <strong>Safari</strong> → bấm nút <strong>Chia sẻ</strong> (ô vuông có mũi tên lên) → chọn <strong>Thêm vào MH chính</strong>.
        </p>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Đóng hướng dẫn cài app"
        className="btn-secondary shrink-0 px-2.5 py-1 min-h-[36px] text-sm"
      >
        Đóng
      </button>
    </div>
  )
}
