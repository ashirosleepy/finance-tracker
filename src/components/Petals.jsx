// Decorative falling sakura petals. Fixed, behind content, ignores pointer events.
const PETALS = Array.from({ length: 14 }, (_, i) => ({
  left: `${(i * 7.3 + 3) % 100}%`,
  delay: `${-(i * 1.9) % 14}s`,
  duration: `${11 + (i % 5) * 2}s`,
  drift: `${(i % 2 ? 1 : -1) * (40 + (i % 4) * 25)}px`,
  scale: 0.7 + (i % 4) * 0.25,
}))

export default function Petals() {
  return (
    <div aria-hidden="true" className="fixed inset-0 -z-0 overflow-hidden pointer-events-none">
      {PETALS.map((p, i) => (
        <span
          key={i}
          className="petal"
          style={{
            left: p.left,
            animationDelay: p.delay,
            animationDuration: p.duration,
            '--drift': p.drift,
            transform: `scale(${p.scale})`,
          }}
        />
      ))}
    </div>
  )
}
