export default function StatCard({ label, value, tone = 'default', sub }) {
  const toneClass = {
    default: 'text-slate-800 dark:text-slate-100',
    positive: 'text-mint-600 dark:text-mint-400',
    negative: 'text-red-500 dark:text-red-400',
    neutral: 'text-brand-600 dark:text-brand-300',
  }[tone]

  const badge = {
    default: { icon: '✦', cls: 'bg-brand-100 text-brand-500 dark:bg-brand-500/20 dark:text-brand-300' },
    positive: { icon: '♡', cls: 'bg-mint-100 text-mint-600 dark:bg-mint-500/20 dark:text-mint-400' },
    negative: { icon: '!', cls: 'bg-red-50 text-red-500 dark:bg-red-500/20 dark:text-red-400' },
    neutral: { icon: '☆', cls: 'bg-sakura-100 text-sakura-500 dark:bg-sakura-500/20 dark:text-sakura-300' },
  }[tone]

  return (
    <div className="card overflow-hidden hover:-translate-y-0.5 hover:shadow-glow">
      <span
        aria-hidden="true"
        className={`absolute top-3 right-3 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${badge.cls}`}
      >
        {badge.icon}
      </span>
      <div className="text-xs font-bold tracking-wide text-slate-500 dark:text-slate-400 pr-8">
        {label}
      </div>
      <div className={`font-display text-2xl sm:text-3xl font-bold mt-1.5 tracking-tight tabular-nums ${toneClass}`}>
        {value}
      </div>
      {sub && <div className="text-xs text-slate-400 dark:text-slate-500 mt-1.5">{sub}</div>}
    </div>
  )
}
