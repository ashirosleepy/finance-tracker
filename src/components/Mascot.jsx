// Mascot pixel-art 24x24: bé tóc bạc hai búi, kính đỏ đội trên đầu, nơ đen, mắt hồng, trái tim dưới mắt.
// Vẽ bằng <rect> (không dùng ảnh ngoài). Kích thước điều khiển qua className.
const PALETTE = {
  K: '#2a232d', // viền
  W: '#ffffff', // tóc
  G: '#d6cddb', // tóc (bóng)
  S: '#fff0ea', // da
  P: '#ff8fb0', // má hồng
  E: '#e0509a', // mắt
  D: '#5a1238', // đồng tử
  R: '#e0525e', // kính
  r: '#ffb8bd', // kính (ánh sáng)
  B: '#2a232d', // nơ / áo
  H: '#e63b6f', // trái tim
  M: '#8a1f3c', // miệng
  Q: '#f58d95', // đuôi tóc hồng
}

const ROWS = [
  '...KKK............KKK...',
  '..KWWWK..KKKKKK..KWWWK..',
  '.KWWWWWKKWWWWWWKKWWWWWK.',
  'KWWWWWWWWWWWWWWWWWWWWWWK',
  'KWWWWWWWWWWWWWWWWWWWWWWK',
  'KWWWWrrRRRRWWrrRRRRWWWWK',
  '.KWWWrRRRRRWWrRRRRRWWWK.',
  '..KWWRRRRRRWWRRRRRRWWK..',
  '.KBBBWWWWWWWWWWWWWWBBBK.',
  '.KBBBWWWWWWWWWWWWWWBBBK.',
  '.KBBBWWWWWWWWWWWWWWBBBK.',
  'KKWWWWWWWWWWWWWWWWWWWWKK',
  'GGWWSSWBBBWWWWWBBBWSWWGG',
  'GGWWSSSEEWWWWWWEEWSSWWGG',
  'GGWWSSSEDESSSSSEDESSWWGG',
  'GGGWSSSEDESSSSSEDESSWGGG',
  'GGGWWPPSSSSSSSSSSPPWWGGG',
  'GGGGWSSSSSSMMSSSSSSWGGGG',
  'QQQQWWSSSSSSSSSSHSHWQQQQ',
  'QQQQKWWWSSSSSSSSHHHKQQQQ',
  'QQQQKKKWWWWSSWWWWHKKQQQQ',
  'QQQQKBBBBBBBBBBBBBBKQQQQ',
  'KKKKKBBBBBBWWBBBBBBKKKKK',
  '....KBBBBBBBBBBBBBBK....',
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
      viewBox="0 0 24 24"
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
