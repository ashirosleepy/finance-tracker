// Mascot pixel-art 28x28: nhân vật chibi tóc bạc hai chùm, mắt đỏ hồng, nơ đen
// (trích từ bộ sprite "Sparxie" mà bạn gửi). Vẽ bằng <rect>, không cần ảnh ngoài.
// Kích thước điều khiển qua className.
const PALETTE = {
  A: '#0b0b0b', // viền đen
  B: '#fff5f7', // tóc / da sáng
  C: '#fc8889', // hồng (miệng, má)
  D: '#3c3939', // xám than (nơ, áo)
  E: '#c2223f', // đỏ (mắt, nơ)
  F: '#d4a9b4', // bóng tóc
  G: '#b97987', // bóng tóc đậm
  H: '#f7e0e6', // tóc sáng
  I: '#fdfafb', // trắng
  J: '#fedad3', // da
  K: '#501e3d', // mi mắt
  L: '#280618', // viền đậm
  Y: '#ffd94a', // sao vàng trên kẹp tóc
}

const ROWS = [
  '............................',
  '.........AA...AA............',
  '........ADAA.ADDA...........',
  '........ADYAAADDAAAA........',
  '........ADDAAABBBFBBAA......',
  '....AA..AAADFFBFGFBBBA.AA...',
  '...AHBA.AABBBBBBBFBBBGHBA...',
  '..AHGHBAABBBIIIBBBBBBBGHBA..',
  '..ABHGAABBBBIIIIFBIFEBGHHA..',
  '.ABHGHABBFBBBFBBBFBBFBGEGHBA',
  '.ABHGHABGHGBFBBHFGHGBEBGHBA.',
  '.ABHGHABGGJGFHFHGJGGBBEGHBA.',
  '.AHHGHABKKKKGFFFKKKKBBBGHHA.',
  '.AHHGBBKKKKKKBBKKKKKKBBGHHA.',
  '.AHGBBBBKFEEBBBBEEFKBBBBGHA.',
  '.AHGGFBBGBEEBBBBEEBGBBFGGHA.',
  '..AHLFBBGJJJBBBBJJJGBBFLHA..',
  '..AHLFBBGJCBBBBBBCJGBBFLHA..',
  '..ABLFFBBKCBBCCBBCKBBFFLBA..',
  '..ABFLFLAAAADDDDAAAALFLFBA..',
  '.ABBHLLL..AEEBBEEA..LLLHBBA.',
  '.ABHHA...ADEEDDEEEA...AHHBA.',
  'AFHFA...ADDDEEEEBEEA...AFHFA',
  'AFAFA..AIIADDFABDABBA..AFAFA',
  '.AAFFA.ADDABBFFEFAJJA.AFFAA.',
  '...AAA..AABBBBBBEBAA..AAA...',
  '........ADADDAACCADA........',
  '........AAAJJAAJJAAA........',
]

// Gộp các pixel liền nhau cùng màu trên 1 hàng thành 1 <rect> cho nhẹ DOM.
const RECTS = (() => {
  const out = []
  ROWS.forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      const c = row[x]
      if (c === '.') { x++; continue }
      let w = 1
      while (x + w < row.length && row[x + w] === c) w++
      out.push({ x, y, w, fill: PALETTE[c] })
      x += w
    }
  })
  return out
})()

export default function Mascot({ className = 'w-12 h-12' }) {
  return (
    <svg
      viewBox="0 0 28 28"
      className={className}
      role="img"
      aria-label="Mascot"
      shapeRendering="crispEdges"
      style={{ imageRendering: 'pixelated' }}
    >
      {RECTS.map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height="1" fill={r.fill} />
      ))}
    </svg>
  )
}
