export default function StatCard({ label, value, tone = 'default', sub }) {
  const toneClass = {
    default: 'text-slate-900 dark:text-slate-100',
    positive: 'text-brand-600 dark:text-brand-400',
    negative: 'text-red-600 dark:text-red-400',
    neutral: 'text-slate-600 dark:text-slate-300',
  }[tone]

  const accentBorder = {
    default: 'border-l-slate-300 dark:border-l-slate-700',
    positive: 'border-l-brand-500 dark:border-l-brand-500',
    negative: 'border-l-red-500 dark:border-l-red-500',
    neutral: 'border-l-sky-400 dark:border-l-sky-500',
  }[tone]

  return (
    <div className={`card border-l-4 ${accentBorder} hover:shadow-md dark:hover:border-slate-700`}>
      <div className="text-xs font-medium uppercase tracking-wide text-slate-400 dark:text-slate-400">
        {label}
      </div>
      <div className={`text-2xl sm:text-3xl font-bold mt-1.5 tracking-tight tabular-nums ${toneClass}`}>
        {value}
      </div>
      {sub && <div className="text-xs text-slate-400 dark:text-slate-500 mt-1.5">{sub}</div>}
    </div>
  )
}
