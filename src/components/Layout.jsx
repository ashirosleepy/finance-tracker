import { Suspense } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import ErrorBoundary from './ErrorBoundary'
import { useAuth } from '../context/AuthContext'
import ThemeToggle from './ThemeToggle'
import NotificationBell from './NotificationBell'
import Mascot from './Mascot'
import Petals from './Petals'
import IosInstallBanner from './IosInstallBanner'

function NavIcon({ name }) {
  const cls = 'w-[18px] h-[18px] shrink-0'
  const props = { className: cls, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'square', strokeLinejoin: 'miter' }
  switch (name) {
    case 'dashboard':
      return <svg {...props}><rect x="3" y="3" width="7" height="9" /><rect x="14" y="3" width="7" height="5" /><rect x="14" y="12" width="7" height="9" /><rect x="3" y="16" width="7" height="5" /></svg>
    case 'transactions':
      return <svg {...props}><path d="M7 10h14l-4-4" /><path d="M17 14H3l4 4" /></svg>
    case 'accounts':
      return <svg {...props}><path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" /><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" /></svg>
    case 'debts':
      return <svg {...props}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
    case 'credit-cards':
      return <svg {...props}><rect x="2" y="5" width="20" height="14" /><line x1="2" y1="10" x2="22" y2="10" /></svg>
    case 'bnpl':
      return <svg {...props}><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" /><path d="M3 6h18" /><path d="M16 10a4 4 0 0 1-8 0" /></svg>
    case 'installments':
      return <svg {...props}><rect x="3" y="4" width="18" height="18" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
    case 'recurring':
      return <svg {...props}><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" /><path d="M16 16h5v5" /></svg>
    case 'savings':
      return <svg {...props}><path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5z" /><path d="M2 9v1c0 1.1.9 2 2 2h1" /></svg>
    case 'budgets':
      return <svg {...props}><circle cx="12" cy="12" r="9" /><path d="M12 3v9l6.4 6.4" /></svg>
    case 'reports':
      return <svg {...props}><line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" /></svg>
    default:
      return <svg {...props}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>
  }
}

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { to: '/transactions', label: 'Giao dịch', icon: 'transactions' },
  { to: '/accounts', label: 'Tài khoản', icon: 'accounts' },
  { to: '/debts', label: 'Nợ', icon: 'debts' },
  { to: '/credit-cards', label: 'Thẻ tín dụng', icon: 'credit-cards' },
  { to: '/bnpl', label: 'Trả sau', icon: 'bnpl' },
  { to: '/installments', label: 'Trả góp', icon: 'installments' },
  { to: '/recurring', label: 'Khoản phải trả', icon: 'recurring' },
  { to: '/savings', label: 'Tiết kiệm', icon: 'savings' },
  { to: '/budgets', label: 'Ngân sách', icon: 'budgets' },
  { to: '/reports', label: 'Báo cáo', icon: 'reports' },
  { to: '/settings', label: 'Cài đặt', icon: 'settings' },
]

export default function Layout() {
  const { user, signOut } = useAuth()
  const initial = (user?.email?.[0] || 'U').toUpperCase()
  const location = useLocation()

  return (
    <div className="relative min-h-screen flex flex-col md:flex-row">
      <Petals />
      <aside className="sticky top-0 z-20 md:h-screen md:w-64 shrink-0 flex flex-col bg-brand-100 border-b-[4px] md:border-b-0 md:border-r-[4px] border-brand-500 shadow-kawaii dark:bg-slate-900 dark:border-brand-700">
        {/* Thanh tiêu đề cửa sổ (đệm tai thỏ trên điện thoại) */}
        <div className="titlebar safe-top" aria-hidden="true">
          <span className="leading-none">tai_chinh.exe</span>
          <span className="titlebar-btns">
            <i className="titlebar-btn">
              <svg viewBox="0 0 8 8" className="w-2.5 h-2.5" fill="currentColor" shapeRendering="crispEdges">
                <rect x="1" y="1" width="2" height="6" />
                <rect x="5" y="1" width="2" height="6" />
              </svg>
            </i>
            <i className="titlebar-btn">
              <svg viewBox="0 0 8 8" className="w-2.5 h-2.5" fill="currentColor" shapeRendering="crispEdges">
                <rect x="1" y="2" width="6" height="1" />
                <rect x="2" y="3" width="4" height="1" />
                <rect x="3" y="4" width="2" height="2" />
              </svg>
            </i>
          </span>
        </div>
        <div className="px-3 py-2 md:px-4 md:py-3 flex items-center justify-between gap-2 md:flex-wrap md:gap-y-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-11 h-11 md:w-12 md:h-12 shrink-0 bg-brand-300 border-[3px] border-white outline outline-[3px] outline-brand-500 flex items-center justify-center animate-float">
              <Mascot className="w-9 h-9 md:w-10 md:h-10" />
            </span>
            <div className="min-w-0">
              <div className="font-display leading-none text-xl md:text-2xl text-brand-600 dark:text-brand-300 truncate flex items-center gap-1.5">
                <span>Tài chính</span>
                <svg viewBox="0 0 5 5" className="w-3.5 h-3.5 shrink-0 text-brand-400" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
                  <rect x="2" y="0" width="1" height="5" />
                  <rect x="0" y="2" width="5" height="1" />
                </svg>
              </div>
              <div className="hidden md:block text-sm text-slate-500 dark:text-slate-400 leading-tight">
                Sổ thu chi của bạn
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0 md:w-full">
            <NotificationBell />
            <ThemeToggle />
          </div>
        </div>

        <nav className="no-scrollbar nav-snap flex md:flex-col overflow-x-auto md:overflow-y-auto px-2 pt-1 pb-2.5 md:py-2 gap-1.5 flex-1">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `whitespace-nowrap px-3 py-2 text-base min-h-[44px] flex items-center gap-2 border-[3px] transition-transform duration-75 ${
                  isActive
                    ? 'bg-brand-500 text-white border-white outline outline-[3px] outline-brand-500 dark:border-slate-900'
                    : 'bg-white/70 text-slate-700 border-transparent hover:bg-white hover:border-brand-300 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-brand-700'
                }`
              }
            >
              <NavIcon name={item.icon} />
              <span className="leading-none">{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="hidden md:block mt-auto p-3.5 border-t-[3px] border-white dark:border-slate-700">
          <div className="flex items-center gap-2.5 mb-3 px-1">
            <div className="w-8 h-8 bg-brand-500 text-white border-2 border-white flex items-center justify-center text-sm shrink-0">
              {initial}
            </div>
            <div className="truncate text-sm text-slate-600 dark:text-slate-300">{user?.email}</div>
          </div>
          <button onClick={signOut} className="btn-secondary w-full text-sm min-h-[40px]">
            Đăng xuất
          </button>
        </div>
        <div className="zigzag hidden md:block" aria-hidden="true" />
      </aside>

      <main className="relative z-10 flex-1 min-w-0 p-3 sm:p-6 md:p-8 max-w-6xl mx-auto w-full safe-bottom">
        <IosInstallBanner />
        {/* Lỗi ở một trang chỉ thay nội dung trang đó; menu vẫn dùng được, chuyển trang là hết lỗi. */}
        <ErrorBoundary resetKey={location.pathname}>
          <Suspense fallback={<div className="flex items-center justify-center py-16 text-sm font-bold text-brand-400 animate-pulse">Đang tải... ✧</div>}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
        {/* Sign-out stays reachable on mobile since the sidebar footer is hidden there */}
        <div className="md:hidden mt-8 pt-4 border-t-[3px] border-dashed border-brand-300 dark:border-slate-700 text-base text-slate-500">
          <div className="truncate mb-2">{user?.email}</div>
          <button onClick={signOut} className="btn-secondary w-full">
            Đăng xuất
          </button>
        </div>
      </main>
    </div>
  )
}
