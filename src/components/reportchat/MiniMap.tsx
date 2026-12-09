import { useId } from 'react'

export type PinState = 'open' | 'scheduled' | 'resolved' | 'reopened'

const PIN: Record<PinState, string> = { open: '#e2663a', scheduled: '#d9a021', resolved: '#2f9e63', reopened: '#d0432f' }

/** Stylised stand-in map of the Mitcham Rd / Kingsley Rd junction. Not real cartography. */
export function MiniMap({
  state = 'open',
  duplicate = false,
  ward = false,
  className,
}: {
  state?: PinState
  duplicate?: boolean
  ward?: boolean
  className?: string
}) {
  const id = useId().replace(/:/g, '')
  const c = PIN[state]
  return (
    <svg viewBox="0 0 300 170" className={className} preserveAspectRatio="xMidYMid slice" role="img" aria-label="Map around Mitcham Road and Kingsley Road, illustrative">
      <defs>
        <clipPath id={`${id}c`}>
          <rect width="300" height="170" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}c)`}>
        <rect width="300" height="170" fill="#ebe7dd" />
        {/* blocks */}
        {[
          [10, 8, 56, 40], [74, 8, 50, 34], [12, 58, 52, 34], [14, 108, 48, 52], [74, 118, 40, 44],
          [186, 6, 46, 30], [240, 10, 54, 36], [196, 120, 42, 40], [246, 118, 50, 44], [248, 58, 46, 34], [150, 130, 30, 30],
        ].map(([x, y, w, h], i) => (
          <rect key={i} x={x} y={y} width={w} height={h} rx="3" fill="#dcd6c8" />
        ))}
        {/* green space */}
        <rect x="130" y="8" width="44" height="36" rx="5" fill="#cfe0c3" />
        <rect x="76" y="64" width="34" height="38" rx="5" fill="#cfe0c3" />
        {/* streets */}
        <g stroke="#fff" strokeLinecap="round" fill="none">
          <path d="M-10 150 L310 30" strokeWidth="15" stroke="#d3cdbf" />
          <path d="M-10 150 L310 30" strokeWidth="12" />
          <path d="M96 -10 L128 180" strokeWidth="9" stroke="#d3cdbf" />
          <path d="M96 -10 L128 180" strokeWidth="6.5" />
          <path d="M-10 52 L300 70" strokeWidth="5" />
          <path d="M-10 104 L300 114" strokeWidth="5" />
          <path d="M178 -10 L200 180" strokeWidth="5" />
          <path d="M236 -10 L246 180" strokeWidth="5" />
        </g>
        <path d="M-10 150 L310 30" stroke="#f6e5a8" strokeWidth="1.4" strokeDasharray="5 5" fill="none" opacity=".8" />
        {/* traffic lights marker at the junction */}
        <g transform="translate(112 94)">
          <rect x="-4" y="-8" width="8" height="16" rx="3" fill="#2c2f33" />
          <circle cx="0" cy="-4" r="1.6" fill="#d23a2f" /><circle cx="0" cy="0" r="1.6" fill="#d9a021" /><circle cx="0" cy="4" r="1.6" fill="#2f9e63" />
        </g>
        <g fontFamily="-apple-system, system-ui, sans-serif" fontSize="8.5" fill="#6d675c" fontWeight="600">
          <text transform="translate(190 70) rotate(-21)">Mitcham Rd</text>
          <text transform="translate(104 30) rotate(81)">Kingsley Rd</text>
          <text x="134" y="30" fontSize="7.5" fill="#7ea36b">Rec. ground</text>
        </g>
        {ward && (
          <g>
            <path d="M18 18 L270 12 L284 120 L200 158 L60 156 L12 100 Z" fill="none" stroke="#1f6f6a" strokeWidth="2" strokeDasharray="6 4" opacity=".85" />
            <text x="24" y="34" fontFamily="-apple-system, system-ui, sans-serif" fontSize="9" fontWeight="700" fill="#1f6f6a">BROAD GREEN</text>
          </g>
        )}
        {duplicate && (
          <g transform="translate(150 78)" opacity=".7">
            <circle r="8" fill="#e2663a" opacity=".25" />
            <circle r="4.2" fill="#e2663a" stroke="#fff" strokeWidth="1.5" />
          </g>
        )}
        {/* our pin */}
        <g transform="translate(120 96)">
          <ellipse cx="0" cy="2" rx="9" ry="3" fill="#000" opacity=".2" />
          {state === 'open' || state === 'reopened' ? <circle r="17" fill={c} opacity=".18" /> : null}
          <path d="M0 0 C-10 -12 -12 -18 -12 -24 A12 12 0 1 1 12 -24 C12 -18 10 -12 0 0 Z" fill={c} stroke="#fff" strokeWidth="2" />
          <circle cx="0" cy="-24" r="4.6" fill="#fff" />
        </g>
      </g>
    </svg>
  )
}
