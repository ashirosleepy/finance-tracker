export default function StatCard({ label, value, tone = 'default', sub }) {
  const toneClass = {
    default: 'text-slate-800 dark:text-slate-100',
    positive: 'text-mint-600 dark:text-mint-400',
    negative: 'text-red-600 dark:text-red-400',
    neutral: 'text-brand-600 dark:text-brand-300',
  }[tone]

  const badge = {
    default: { icon: '✦', cls: 'bg-brand-500 text-white' },
    positive: { icon: '♡', cls: 'bg-mint-500 text-white' },
    negative: { icon: '!', cls: 'bg-red-600 text-white' },
    neutral: { icon: '☆', cls: 'bg-sakura-500 text-white' },
  }[tone]

  return (
    <div className="card stat-tile overflow-hidden">
      <span
        aria-hidden="true"
        className={`absolute top-2 right-2 w-6 h-6 border-2 border-white flex items-center justify-center text-sm ${badge.cls}`}
      >
        {badge.icon}
      </span>
      <div className="text-sm text-slate-600 dark:text-slate-300 pr-7 leading-tight">
        {label}
      </div>
      <div className={`font-display text-2xl sm:text-3xl mt-1 tabular-nums break-words ${toneClass}`}>
        {value}
      </div>
      {sub && <div className="text-sm text-slate-500 dark:text-slate-400 mt-1">{sub}</div>}
    </div>
  )
}
