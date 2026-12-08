// Chibi mascot: silver twin-tail girl with red-pink sunglasses, black bows,
// magenta eyes, a heart mark under the eye and a teddy bear on the shoulder.
// Pure SVG (no external images). Size is controlled by className.
export default function Mascot({ className = 'w-12 h-12', blink = true }) {
  return (
    <svg viewBox="0 0 100 100" className={className} role="img" aria-label="Mascot">
      <defs>
        <linearGradient id="mc-hair" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#d6cddb" />
        </linearGradient>
        <linearGradient id="mc-skin" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff6f3" />
          <stop offset="1" stopColor="#ffe4e0" />
        </linearGradient>
        <linearGradient id="mc-lens" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff7f9f" />
          <stop offset="1" stopColor="#c8244f" />
        </linearGradient>
        <linearGradient id="mc-eye" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8e1f6a" />
          <stop offset="0.6" stopColor="#e0509a" />
          <stop offset="1" stopColor="#ff9bd2" />
        </linearGradient>
      </defs>

      {/* twin tails (back) */}
      <path d="M20 42 C2 58 3 86 13 97 C20 92 22 74 28 60 Z" fill="url(#mc-hair)" stroke="#bfb4c6" strokeWidth="0.8" />
      <path d="M80 42 C98 58 97 86 87 97 C80 92 78 74 72 60 Z" fill="url(#mc-hair)" stroke="#bfb4c6" strokeWidth="0.8" />
      <path d="M11 62 C9 74 11 86 14 93" fill="none" stroke="#f566ae" strokeWidth="1.8" strokeLinecap="round" opacity="0.85" />
      <path d="M89 62 C91 74 89 86 86 93" fill="none" stroke="#f566ae" strokeWidth="1.8" strokeLinecap="round" opacity="0.85" />

      {/* top buns */}
      <circle cx="25" cy="23" r="11" fill="url(#mc-hair)" stroke="#bfb4c6" strokeWidth="0.8" />
      <circle cx="75" cy="23" r="11" fill="url(#mc-hair)" stroke="#bfb4c6" strokeWidth="0.8" />

      {/* hair back */}
      <ellipse cx="50" cy="52" rx="36" ry="34" fill="url(#mc-hair)" stroke="#bfb4c6" strokeWidth="0.8" />

      {/* shoulders: black off-shoulder top + teddy bear */}
      <path d="M10 100 C14 90 30 87 50 89 C70 87 86 90 90 100 Z" fill="#17121c" />
      <path d="M30 90 C38 94 62 94 70 90" fill="none" stroke="#4a4052" strokeWidth="1" />
      <g>
        <circle cx="13" cy="91" r="4.6" fill="#c9a27e" />
        <circle cx="9.6" cy="87.6" r="1.8" fill="#c9a27e" />
        <circle cx="16.4" cy="87.6" r="1.8" fill="#c9a27e" />
        <circle cx="11.6" cy="90.4" r="0.7" fill="#3b2a2a" />
        <circle cx="14.6" cy="90.4" r="0.7" fill="#3b2a2a" />
      </g>

      {/* face */}
      <ellipse cx="50" cy="60" rx="30" ry="28" fill="url(#mc-skin)" />

      {/* choker */}
      <path d="M36 85 Q50 92 64 85 L64 88.6 Q50 95.6 36 88.6 Z" fill="#17121c" />
      <circle cx="50" cy="92.4" r="1.8" fill="#e8e4ea" />

      {/* bangs */}
      <path d="M17 55 C18 28 38 18 50 20 C62 18 82 28 83 55 C77 43 70 39 62 41 C58 34 54 33 50 38 C46 33 42 34 38 41 C30 39 23 43 17 55 Z" fill="url(#mc-hair)" stroke="#bfb4c6" strokeWidth="0.8" />

      {/* sunglasses resting on the head */}
      <g>
        <path d="M46 24 Q50 21.5 54 24" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M21 20 H46 Q46 33 33.5 33 Q21 33 21 20 Z" fill="url(#mc-lens)" stroke="#ffffff" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M54 20 H79 Q79 33 66.5 33 Q54 33 54 20 Z" fill="url(#mc-lens)" stroke="#ffffff" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M26 24 L32 24" stroke="#ffffff" strokeWidth="1.4" strokeLinecap="round" opacity="0.7" />
        <path d="M59 24 L65 24" stroke="#ffffff" strokeWidth="1.4" strokeLinecap="round" opacity="0.7" />
      </g>

      {/* black bows */}
      <g fill="#17121c">
        <path d="M22 33 L11 27 L12 40 Z" />
        <path d="M22 33 L33 27 L32 40 Z" />
        <circle cx="22" cy="33" r="2.6" />
        <path d="M78 33 L67 27 L68 40 Z" />
        <path d="M78 33 L89 27 L88 40 Z" />
        <circle cx="78" cy="33" r="2.6" />
      </g>

      {/* X hair clip */}
      <path d="M66 41 l7 7 M73 41 l-7 7" stroke="#17121c" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M65 51 h9" stroke="#e63b6f" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="1.6 1.6" />

      {/* eyes */}
      <g className={blink ? 'animate-blink' : ''} style={{ transformOrigin: '50px 62px', transformBox: 'fill-box' }}>
        <ellipse cx="36" cy="62" rx="6.2" ry="7.6" fill="url(#mc-eye)" />
        <ellipse cx="64" cy="62" rx="6.2" ry="7.6" fill="url(#mc-eye)" />
        <ellipse cx="36" cy="62" rx="2.4" ry="3.6" fill="#5a1238" />
        <ellipse cx="64" cy="62" rx="2.4" ry="3.6" fill="#5a1238" />
        <circle cx="38.4" cy="58.6" r="2.3" fill="#fff" />
        <circle cx="66.4" cy="58.6" r="2.3" fill="#fff" />
        <circle cx="34" cy="65.4" r="1.1" fill="#fff" />
        <circle cx="62" cy="65.4" r="1.1" fill="#fff" />
        <path d="M29.4 58 Q36 52.6 42.4 58" fill="none" stroke="#3a1a30" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M57.4 58 Q64 52.6 70.6 58" fill="none" stroke="#3a1a30" strokeWidth="1.6" strokeLinecap="round" />
      </g>

      {/* heart mark under the eye */}
      <path d="M68 78 C64.5 75.6 63.5 74 63.5 72.6 A2.4 2.4 0 0 1 68 71.8 A2.4 2.4 0 0 1 72.5 72.6 C72.5 74 71.5 75.6 68 78 Z" fill="#e63b6f" />

      {/* blush */}
      <ellipse cx="26" cy="74" rx="5" ry="3" fill="#ff8fb0" opacity="0.6" />

      {/* open smile */}
      <path d="M45 76.4 Q50 83 55 76.4 Z" fill="#8a1f3c" />
      <path d="M47.4 79.6 Q50 81.4 52.6 79.6" fill="none" stroke="#ff8fb0" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  )
}
