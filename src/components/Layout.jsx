import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import ThemeToggle from './ThemeToggle'
import Mascot from './Mascot'
import Petals from './Petals'

function NavIcon({ name }) {
  const cls = 'w-[18px] h-[18px] shrink-0'
  const props = { className: cls, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }
  switch (name) {
    case 'dashboard':
      return <svg {...props}><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></svg>
    case 'transactions':
      return <svg {...props}><path d="M7 10h14l-4-4" /><path d="M17 14H3l4 4" /></svg>
    case 'accounts':
      return <svg {...props}><path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" /><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" /></svg>
    case 'debts':
      return <svg {...props}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
    case 'credit-cards':
      return <svg {...props}><rect x="2" y="5" width="20" height="14" rx="2" /><line x1="2" y1="10" x2="22" y2="10" /></svg>
    case 'bnpl':
      return <svg {...props}><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" /><path d="M3 6h18" /><path d="M16 10a4 4 0 0 1-8 0" /></svg>
    case 'installments':
      return <svg {...props}><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
    case 'recurring':
      return <svg {...props}><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" /><path d="M16 16h5v5" /></svg>
    case 'savings':
      return <svg {...props}><path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5z" /><path d="M2 9v1c0 1.1.9 2 2 2h1" /></svg>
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
  { to: '/reports', label: 'Báo cáo', icon: 'reports' },
  { to: '/settings', label: 'Cài đặt', icon: 'settings' },
]

export default function Layout() {
  const { user, signOut } = useAuth()
  const initial = (user?.email?.[0] || 'U').toUpperCase()

  return (
    <div className="relative min-h-screen flex flex-col md:flex-row">
      <Petals />
      <aside className="sticky top-0 z-20 md:h-screen md:w-64 shrink-0 flex flex-col backdrop-blur-xl bg-white/70 border-b-2 md:border-b-0 md:border-r-2 border-white/80 shadow-kawaii dark:bg-slate-900/75 dark:border-slate-700/60">
        <div className="plaid-strip" aria-hidden="true" />
        <div className="px-4 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-11 h-11 shrink-0 rounded-2xl bg-gradient-to-br from-sakura-100 to-brand-100 dark:from-sakura-500/20 dark:to-brand-500/20 ring-2 ring-white dark:ring-slate-700 shadow-sm flex items-center justify-center animate-float">
              <Mascot className="w-10 h-10" />
            </span>
            <div>
              <div className="font-display font-bold leading-tight text-base bg-gradient-to-r from-sakura-500 to-brand-600 bg-clip-text text-transparent">
                Tài chính ✧
              </div>
              <div className="text-[11px] text-slate-400 dark:text-slate-500 leading-tight">
                Sổ thu chi của bạn
              </div>
            </div>
          </div>
          <ThemeToggle />
        </div>

        <nav className="no-scrollbar flex md:flex-col overflow-x-auto md:overflow-y-auto px-2.5 pb-2.5 md:py-2 gap-1 flex-1">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `whitespace-nowrap px-3 py-2.5 rounded-2xl text-sm font-bold min-h-[42px] flex items-center gap-2.5 transition-all duration-150 ${
                  isActive
                    ? 'bg-gradient-to-r from-sakura-100 to-brand-100 text-brand-700 shadow-sm shadow-brand-500/15 ring-1 ring-white dark:from-sakura-500/15 dark:to-brand-500/20 dark:text-brand-200 dark:ring-white/5'
                    : 'text-slate-600 hover:bg-white/70 hover:text-brand-700 hover:translate-x-0.5 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-brand-200'
                }`
              }
            >
              <NavIcon name={item.icon} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="hidden md:block mt-auto p-3.5 border-t-2 border-dashed border-brand-200/60 dark:border-slate-700/70">
          <div className="flex items-center gap-2.5 mb-3 px-1">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-sakura-200 to-brand-200 text-brand-700 dark:from-sakura-500/30 dark:to-brand-500/30 dark:text-brand-100 flex items-center justify-center text-xs font-bold shrink-0">
              {initial}
            </div>
            <div className="truncate text-xs text-slate-500 dark:text-slate-400">{user?.email}</div>
          </div>
          <button onClick={signOut} className="btn-secondary w-full text-xs min-h-[38px]">
            Đăng xuất
          </button>
        </div>
      </aside>

      <main className="relative z-10 flex-1 p-4 sm:p-6 md:p-8 max-w-6xl mx-auto w-full">
        <Outlet />
        {/* Sign-out stays reachable on mobile since the sidebar footer is hidden there */}
        <div className="md:hidden mt-8 pt-4 border-t-2 border-dashed border-brand-200/60 dark:border-slate-800 text-sm text-slate-400">
          <div className="truncate mb-2">{user?.email}</div>
          <button onClick={signOut} className="btn-secondary w-full">
            Đăng xuất
          </button>
        </div>
      </main>
    </div>
  )
}
