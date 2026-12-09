/**
 * Cinematic legend micro-scenes, one per issue category.
 *
 * Each scene stacks PNG sprites cut from the 3D legend icon
 * (`public/icons/anim`, built by `scripts/build-legend-sprites.py`) with SVG
 * effect layers drawn in the icon's own 512×512 pixel space, then drives every
 * layer from one shared 0..1 timeline (see `timeline.ts`).
 */
import type { ReactNode } from 'react'
import type { IssueCategory } from '@/types/issue'
import { DELIGHT_CLIPS } from '@/components/legend/delightClips'
import {
  BACK_OUT,
  GRAVITY,
  flight,
  pc,
  ro,
  sc,
  type Row,
  type Track,
} from './timeline'

export interface Scene {
  ms: number
  tracks: Track[]
  render: (uid: string) => ReactNode
}

const A = '/icons/anim/'
const I = '/icons/'

export function Layer({ src, className }: { src: string; className?: string }) {
  return <img src={src} alt="" draggable={false} className={`lg-layer ${className ?? ''}`} />
}

export function Fx({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <svg className={`lg-fx ${className ?? ''}`} viewBox="0 0 512 512" aria-hidden="true" focusable="false">
      {children}
    </svg>
  )
}

const range = (n: number) => Array.from({ length: n }, (_, i) => i)
/** Deterministic jitter so scenes look hand-placed but never random per click. */
const j = (i: number, k = 1) => Math.sin(i * 12.9898 + k * 78.233) * 0.5

/* ─────────────────────────── 1 · Fly-tipping ─────────────────────────── */
/* Continuous video micro-delight (Airbnb-style). DelightVideoPlayer plays
   /icons/anim/flytip/delight.mp4. This entry only shares that clock with
   the legend chip timer. */

const flyTipping: Scene = {
  ms: DELIGHT_CLIPS.fly_tipping!.ms,
  tracks: [],
  render: () => null,
}

/* ─────────────────────────── 2 · Potholes ─────────────────────────── */
/* Continuous video micro-delight (Airbnb-style). DelightVideoPlayer plays
   /icons/anim/pothole/delight.mp4. This entry only shares that clock with
   the legend chip timer. */

const potholes: Scene = {
  ms: DELIGHT_CLIPS.potholes!.ms,
  tracks: [],
  render: () => null,
}

/* ─────────────────────────── 3 · Street lights ─────────────────────────── */

// [at, glow, dark, lampBrightness]
const BROWNOUT: [number, number, number, number][] = [
  [0, 0, 0, 1],
  [0.1, 1, 0, 1.25],
  [0.16, 0.92, 0, 1.2],
  [0.185, 0.15, 0.6, 0.72],
  [0.205, 0.85, 0, 1.18],
  [0.245, 0.1, 0.7, 0.66],
  [0.258, 0.55, 0.2, 0.95],
  [0.305, 0.05, 0.8, 0.6],
  [0.325, 0.7, 0.1, 1.1],
  [0.355, 0.6, 0.15, 1.02],
  [0.368, 0, 0.86, 0.55],
  [0.398, 0.32, 0.5, 0.8],
  [0.41, 0, 0.9, 0.5],
  [0.438, 0.2, 0.62, 0.74],
  [0.468, 0, 0.95, 0.42],
  [0.7, 0, 0.95, 0.42],
  [0.705, 1, 0, 1.75],
  [0.8, 0.75, 0, 1.25],
  [1, 0, 0, 1],
]
const FLICK = 'cubic-bezier(0.1, 0.9, 0.2, 1)'

const mothPath = (phase: number, rx: number, dir: number): Row[] => {
  const rows: Row[] = []
  for (let k = 0; k <= 15; k++) {
    const at = k * 0.03
    const th = phase + dir * k * 0.62
    rows.push([at, 240 + Math.cos(th) * rx, 108 + Math.sin(th) * rx * 0.55, Math.sin(th) * 30, 1, k === 0 ? 0 : 1])
  }
  rows.push([0.53, 210 + dir * 30, 260, 160 * dir, 0.9, 1])
  rows.push([0.62, 236 - dir * 20, 380, 320 * dir, 0.8, 1])
  rows.push([0.7, 220, 470, 420 * dir, 0.7, 0])
  return rows
}

const streetLights: Scene = {
  ms: 1800,
  tracks: [
    { sel: '.sl-lamp', frames: BROWNOUT.map(([at, , , b]) => ({ at, ease: FLICK, filter: `brightness(${b}) saturate(${0.6 + b * 0.4})` })) },
    { sel: '.sl-glow-c', frames: BROWNOUT.map(([at, g]) => ({ at, ease: FLICK, opacity: g })) },
    { sel: '.sl-dark', frames: BROWNOUT.map(([at, , d]) => ({ at, ease: FLICK, opacity: d })) },
    {
      sel: '.sl-glow',
      origin: '240px 112px',
      frames: [
        { at: 0, transform: sc(0.5) },
        { at: 0.1, transform: sc(1.25) },
        { at: 0.2, transform: sc(1) },
        { at: 0.7, transform: sc(0.9) },
        { at: 0.705, transform: sc(1.55) },
        { at: 0.85, transform: sc(1.1) },
        { at: 1, transform: sc(0.9) },
      ],
    },
    ...[0.185, 0.245, 0.305, 0.368, 0.41, 0.468].map((t0, i) => {
      const dx = j(i) * 120
      return flight(
        `.sl-sp${i}`,
        [
          [t0, 240 + j(i, 2) * 30, 150, 0, 1, 0],
          [t0 + 0.006, 240 + j(i, 2) * 30, 152, 0, 1.2, 1],
          [t0 + 0.11, 240 + dx, 300, 0, 0.7, 1],
          [t0 + 0.19, 240 + dx * 1.4, 470, 0, 0.35, 0],
        ],
        GRAVITY,
      )
    }),
    {
      sel: '.sl-flare',
      origin: '240px 112px',
      frames: [
        { at: 0, transform: `${ro(0)} ${sc(0.2)}`, opacity: 0 },
        { at: 0.7, transform: `${ro(0)} ${sc(0.2)}`, opacity: 0 },
        { at: 0.705, transform: `${ro(0)} ${sc(0.3)}`, opacity: 1 },
        { at: 0.73, transform: `${ro(8)} ${sc(1.15)}`, opacity: 1 },
        { at: 0.87, transform: `${ro(18)} ${sc(1.4)}`, opacity: 0 },
      ],
    },
    {
      sel: '.sl-ring',
      origin: '240px 112px',
      frames: [
        { at: 0, transform: sc(0.3), opacity: 0 },
        { at: 0.705, transform: sc(0.3), opacity: 0 },
        { at: 0.72, transform: sc(0.9), opacity: 1 },
        { at: 0.88, transform: sc(2.8), opacity: 0 },
      ],
    },
    flight('.sl-m0', mothPath(0, 92, 1), 'linear'),
    flight('.sl-m1', mothPath(2.4, 70, -1), 'linear'),
    ...[0, 1].map((m) => ({
      sel: `.sl-m${m} .sl-wing`,
      frames: range(24).map((k) => ({ at: k / 23 * 0.6, transform: sc(k % 2 ? 0.35 : 1, 1), ease: 'linear' })),
    })),
  ],
  render: (uid) => (
    <>
      <Layer src={`${I}broken_street_lights.png`} className="sl-lamp" />
      <Fx>
        <defs>
          <radialGradient id={`sl-glow-${uid}`}>
            <stop offset="0" stopColor="#fff6d8" stopOpacity="1" />
            <stop offset="0.22" stopColor="#ffc35a" stopOpacity="0.85" />
            <stop offset="0.6" stopColor="#ff9a2a" stopOpacity="0.28" />
            <stop offset="1" stopColor="#ff8a00" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`sl-core-${uid}`}>
            <stop offset="0" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="1" stopColor="#fff2c4" stopOpacity="0" />
          </radialGradient>
        </defs>
        <path className="sl-dark" d="M213 86 L268 86 L275 141 L205 141 Z" fill="#120d06" />
        <g className="sl-glow">
          <circle className="sl-glow-c" cx={240} cy={112} r={175} fill={`url(#sl-glow-${uid})`} style={{ mixBlendMode: 'screen' }} />
        </g>
        {range(6).map((i) => (
          <g key={i} className={`pt sl-sp${i}`}>
            <circle r={9} fill="#ffcf5a" opacity={0.5} />
            <circle r={4.5} fill="#fff8d0" />
          </g>
        ))}
        {[0, 1].map((m) => (
          <g key={m} className={`pt sl-m${m}`}>
            <g className="sl-wing" style={{ transformOrigin: '0px 0px' }}>
              <ellipse cx={-9} cy={-2} rx={10} ry={6} fill="#d9ccb2" />
              <ellipse cx={9} cy={-2} rx={10} ry={6} fill="#cbbda1" />
            </g>
            <ellipse rx={3} ry={7} fill="#5b4a33" />
          </g>
        ))}
        <circle className="sl-ring" cx={240} cy={112} r={60} fill="none" stroke="#ffe7a8" strokeWidth={5} />
        <g className="sl-flare">
          <circle cx={240} cy={112} r={56} fill={`url(#sl-core-${uid})`} />
          <path d="M240 -30 V254 M70 112 H410" stroke="#fff7d6" strokeWidth={6} strokeLinecap="round" />
          <path d="M180 52 L300 172 M300 52 L180 172" stroke="#ffe6a0" strokeWidth={3} strokeLinecap="round" opacity={0.8} />
          <circle cx={318} cy={168} r={12} fill="#ffd27a" opacity={0.45} />
          <circle cx={350} cy={196} r={7} fill="#ffe7b0" opacity={0.4} />
        </g>
      </Fx>
    </>
  ),
}

/* ─────────────────────────── 4 · Graffiti ─────────────────────────── */

const TAG =
  'M24 360 C 40 300, 90 270, 104 318 C 116 360, 70 384, 84 344 C 100 300, 150 296, 160 340 C 168 372, 196 372, 214 330 C 230 292, 262 300, 262 334 C 262 368, 300 372, 320 330 C 338 292, 372 290, 380 326 C 388 360, 420 368, 446 330 C 462 306, 478 300, 500 292'
const STAR = 'M0 -16 L4 -4 L16 0 L4 4 L0 16 L-4 4 L-16 0 L-4 -4 Z'

const tagFrames = (base: number) => [
  { at: 0, strokeDashoffset: 1, opacity: base },
  { at: 0.22, strokeDashoffset: 1, ease: 'cubic-bezier(0.4, 0, 0.6, 1)' },
  { at: 0.56, strokeDashoffset: 0 },
  { at: 0.7, strokeDashoffset: 0, opacity: base, ease: 'cubic-bezier(0.5, 0, 0.5, 1)' },
  { at: 0.9, strokeDashoffset: -1, opacity: base * 0.4 },
  { at: 0.93, strokeDashoffset: -1, opacity: 0 },
]

const graffiti: Scene = {
  ms: 1800,
  tracks: [
    {
      sel: '.gr-rig',
      origin: '50% 85%',
      frames: [
        { at: 0, transform: pc(0, 0, 0) },
        { at: 0.03, transform: pc(-1, 0, -7), ease: 'linear' },
        { at: 0.06, transform: pc(1.2, -1, 7), ease: 'linear' },
        { at: 0.09, transform: pc(-1, 0, -6), ease: 'linear' },
        { at: 0.12, transform: pc(1, -1, 6), ease: 'linear' },
        { at: 0.15, transform: pc(-0.5, 0, -3) },
        { at: 0.18, transform: pc(0, 0, 0) },
        { at: 0.22, transform: pc(-10, -2, -14), ease: 'cubic-bezier(0.4, 0, 0.6, 1)' },
        { at: 0.56, transform: pc(10, -2, 10) },
        { at: 0.62, transform: pc(8, 0, 6) },
        { at: 0.78, transform: pc(8, 0, 6) },
        { at: 0.88, transform: pc(-1, 0, -2) },
        { at: 0.94, transform: pc(0.5, 0, 1) },
        { at: 1, transform: pc(0, 0, 0) },
      ],
    },
    {
      sel: '.gr-mist',
      origin: '42% 26%',
      frames: [
        { at: 0, transform: sc(1), opacity: 1 },
        { at: 0.04, transform: sc(0.5), opacity: 0 },
        { at: 0.19, transform: sc(0.5), opacity: 0, ease: BACK_OUT },
        { at: 0.24, transform: sc(1.35), opacity: 1 },
        { at: 0.32, transform: sc(1.12), opacity: 0.95 },
        { at: 0.5, transform: sc(1.25), opacity: 0.9 },
        { at: 0.58, transform: sc(1.6), opacity: 0 },
        { at: 0.88, transform: sc(0.4), opacity: 0, ease: BACK_OUT },
        { at: 0.97, transform: sc(1.02), opacity: 1 },
        { at: 1, transform: sc(1), opacity: 1 },
      ],
    },
    { sel: '.gr-tag-glow', frames: tagFrames(0.35) },
    { sel: '.gr-tag', frames: tagFrames(1) },
    { sel: '.gr-tag-hi', frames: tagFrames(0.7) },
    {
      sel: '.gr-wipe',
      frames: [
        { at: 0, strokeDashoffset: 0.12, opacity: 0 },
        { at: 0.7, strokeDashoffset: 0.12, opacity: 0, ease: 'cubic-bezier(0.5, 0, 0.5, 1)' },
        { at: 0.74, opacity: 0.85 },
        { at: 0.88, opacity: 0.85 },
        { at: 0.92, strokeDashoffset: -1, opacity: 0 },
      ],
    },
    {
      sel: '.gr-drip0',
      frames: [
        { at: 0, strokeDashoffset: 1, opacity: 1 },
        { at: 0.5, strokeDashoffset: 1, ease: 'cubic-bezier(0.6, 0, 0.9, 0.6)' },
        { at: 0.7, strokeDashoffset: 0 },
        { at: 0.76, opacity: 1 },
        { at: 0.9, strokeDashoffset: 0, opacity: 0 },
      ],
    },
    {
      sel: '.gr-drip1',
      frames: [
        { at: 0, strokeDashoffset: 1, opacity: 1 },
        { at: 0.56, strokeDashoffset: 1, ease: 'cubic-bezier(0.6, 0, 0.9, 0.6)' },
        { at: 0.7, strokeDashoffset: 0 },
        { at: 0.74, opacity: 1 },
        { at: 0.86, strokeDashoffset: 0, opacity: 0 },
      ],
    },
    flight('.gr-bead0', [[0.5, 232, 352, 0, 1, 0], [0.505, 232, 352, 0, 1, 1], [0.7, 232, 438, 0, 1.15, 1], [0.76, 232, 438, 0, 1.1, 1], [0.9, 232, 440, 0, 0.6, 0]], 'cubic-bezier(0.6, 0, 0.9, 0.6)'),
    flight('.gr-bead1', [[0.56, 128, 352, 0, 1, 0], [0.565, 128, 352, 0, 0.8, 1], [0.7, 128, 400, 0, 0.9, 1], [0.74, 128, 400, 0, 0.9, 1], [0.86, 128, 402, 0, 0.5, 0]], 'cubic-bezier(0.6, 0, 0.9, 0.6)'),
    ...range(12).map((i) => {
      const t0 = 0.2 + i * 0.026
      return flight(`.gr-p${i}`, [
        [t0, 214, 136, 0, 0.4, 0],
        [t0 + 0.01, 220, 134, 0, 1, 1],
        [t0 + 0.14, 330 + j(i) * 260, 130 + j(i, 3) * 160, 0, 0.25, 0],
      ], 'cubic-bezier(0.1, 0.7, 0.3, 1)')
    }),
    ...[
      [120, 330],
      [262, 334],
      [420, 336],
    ].map(([x, y], i) =>
      flight(`.gr-star${i}`, [
        [0.76 + i * 0.04, x, y, 0, 0, 0],
        [0.8 + i * 0.04, x, y - 10, 45, 1.2, 1],
        [0.88 + i * 0.04, x, y - 18, 90, 0, 0],
      ], BACK_OUT),
    ),
  ],
  render: () => (
    <>
      <Fx>
        <path className="gr-tag-glow" d={TAG} pathLength={1} strokeDasharray="1 1" fill="none" stroke="#e056fd" strokeWidth={46} strokeLinecap="round" strokeLinejoin="round" />
        <path className="gr-tag" d={TAG} pathLength={1} strokeDasharray="1 1" fill="none" stroke="#e056fd" strokeWidth={22} strokeLinecap="round" strokeLinejoin="round" />
        <path className="gr-tag-hi" d={TAG} transform="translate(-3 -4)" pathLength={1} strokeDasharray="1 1" fill="none" stroke="#ffd6ff" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
        <path className="gr-drip0" d="M232 350 V432" pathLength={1} strokeDasharray="1 1" stroke="#e056fd" strokeWidth={11} strokeLinecap="round" />
        <path className="gr-drip1" d="M128 350 V396" pathLength={1} strokeDasharray="1 1" stroke="#e056fd" strokeWidth={9} strokeLinecap="round" />
        <g className="pt gr-bead0"><circle r={11} fill="#e056fd" /><circle r={3.5} cx={-3} cy={-3} fill="#ffe0ff" /></g>
        <g className="pt gr-bead1"><circle r={9} fill="#e056fd" /></g>
        <path className="gr-wipe" d={TAG} pathLength={1} strokeDasharray="0.12 1.2" fill="none" stroke="#f4fbff" strokeWidth={34} strokeLinecap="round" />
        {range(3).map((i) => (
          <g key={i} className={`pt gr-star${i}`}><path d={STAR} fill="#ffffff" /></g>
        ))}
      </Fx>
      <span className="lg-rig gr-rig">
        <Layer src={`${A}graffiti_can.png`} />
        <Layer src={`${A}graffiti_mist.png`} className="gr-mist" />
      </span>
      <Fx>
        {range(12).map((i) => (
          <g key={i} className={`pt gr-p${i}`}>
            <circle r={5 + (i % 3) * 2} fill={['#c9a4ff', '#7fe8e0', '#e056fd'][i % 3]} />
          </g>
        ))}
      </Fx>
    </>
  ),
}

/* ─────────────────────────── 5 · Pavements ─────────────────────────── */

const PIECE = '262,222 300,210 434,222 434,262 352,308 326,302 306,264'
const CRACKS = [
  'M330 140 L300 112 L262 104 L232 80',
  'M330 140 L372 118 L404 92',
  'M330 140 L352 176 L396 196 L428 214',
  'M330 140 L310 178 L284 206',
  'M330 140 L366 146 L410 150',
  'M330 140 L322 100 L334 72',
  'M302 118 Q 318 104 342 108 Q 368 120 368 140 Q 360 168 336 172 Q 308 170 302 150',
  'M268 104 Q 300 84 350 92 Q 400 112 404 152 Q 396 192 352 194',
]
const crackFrames = (i: number) => {
  const t0 = i < 6 ? 0.02 + i * 0.016 : 0.13 + (i - 6) * 0.05
  return [
    { at: 0, strokeDashoffset: 1, opacity: 1 },
    { at: t0, strokeDashoffset: 1, ease: 'cubic-bezier(0.1, 0.8, 0.3, 1)' },
    { at: t0 + 0.1, strokeDashoffset: 0 },
    { at: 0.82, opacity: 1 },
    { at: 0.97, strokeDashoffset: 0, opacity: 0 },
  ]
}

const pavements: Scene = {
  ms: 1800,
  tracks: [
    {
      sel: '.pv-base',
      frames: [
        { at: 0, transform: pc(0, 0) },
        { at: 0.02, transform: pc(-0.8, 0.6), ease: 'linear' },
        { at: 0.04, transform: pc(0.7, -0.4), ease: 'linear' },
        { at: 0.06, transform: pc(-0.3, 0.2) },
        { at: 0.09, transform: pc(0, 0) },
        { at: 0.6, transform: pc(0, 0), ease: 'linear' },
        { at: 0.615, transform: pc(0, 1) },
        { at: 0.635, transform: pc(0, -0.4) },
        { at: 0.66, transform: pc(0, 0) },
      ],
    },
    ...CRACKS.map((_, i) => ({ sel: `.pv-c${i}`, frames: crackFrames(i) })),
    {
      sel: '.pv-piece',
      origin: '60% 51%',
      frames: [
        { at: 0, transform: pc(0, 0, 0), filter: 'drop-shadow(0px 0px 0px rgba(0,0,0,0))' },
        { at: 0.28, transform: pc(0, 0, 0) },
        { at: 0.31, transform: pc(0, 1, 1), ease: 'cubic-bezier(0.2, 1.2, 0.4, 1)' },
        { at: 0.42, transform: pc(1, -9, -15), filter: 'drop-shadow(0px 3px 2px rgba(0,0,0,0.45))' },
        { at: 0.48, transform: pc(1, -10, -16.5) },
        { at: 0.56, transform: pc(1, -11, -15), ease: 'cubic-bezier(0.7, 0, 1, 0.6)' },
        { at: 0.6, transform: pc(2.6, 1.2, 3.5), filter: 'drop-shadow(0px 0px 0px rgba(0,0,0,0))' },
        { at: 0.62, transform: pc(2.6, 0.3, 3.5) },
        { at: 0.64, transform: pc(2.6, 1, 3.5) },
        { at: 0.8, transform: pc(2.6, 1, 3.5), ease: 'cubic-bezier(0.5, 0, 0.3, 1.4)' },
        { at: 0.86, transform: pc(0, 0, 0) },
        { at: 0.9, transform: pc(0.25, 0, 0.3) },
        { at: 0.94, transform: pc(0, 0, 0) },
      ],
    },
    {
      sel: '.pv-gap',
      frames: [
        { at: 0, opacity: 0 },
        { at: 0.3, opacity: 0 },
        { at: 0.4, opacity: 1 },
        { at: 0.58, opacity: 1 },
        { at: 0.62, opacity: 0.55 },
        { at: 0.8, opacity: 0.55 },
        { at: 0.86, opacity: 0 },
      ],
    },
    ...range(10).map((i) => {
      const t0 = 0.4 + i * 0.016
      const x0 = 300 + (i % 5) * 32
      const y0 = 212 + (i % 2) * 18
      return flight(
        `.pv-g${i}`,
        [
          [t0, x0, y0 - 30, 0, 1, 0],
          [t0 + 0.01, x0, y0 - 28, 0, 1, 1],
          [t0 + 0.1, 350 + j(i) * 70, 262 + j(i, 4) * 20, 160, 0.6, 1],
          [t0 + 0.12, 350 + j(i) * 70, 266 + j(i, 4) * 20, 200, 0.4, 0],
        ],
        GRAVITY,
      )
    }),
    ...[
      [270, 300, -1, -0.3],
      [446, 246, 1, -0.6],
      [360, 324, 0, 1],
      [428, 296, 1, 0.5],
      [296, 226, -1, -1],
    ].map(([x, y, dx, dy], i) =>
      flight(`.pv-d${i}`, [
        [0.595, x, y, 0, 0.3, 0],
        [0.62, x + dx * 20, y + dy * 16, 0, 1, 0.75],
        [0.78, x + dx * 48, y + dy * 40 - 20, 0, 1.8, 0],
      ], 'cubic-bezier(0.1, 0.7, 0.3, 1)'),
    ),
    {
      sel: '.pv-click',
      origin: '360px 262px',
      frames: [
        { at: 0, transform: sc(0.3), opacity: 0 },
        { at: 0.855, transform: sc(0.3), opacity: 0 },
        { at: 0.875, transform: sc(0.85), opacity: 1 },
        { at: 0.97, transform: sc(1.9), opacity: 0 },
      ],
    },
  ],
  render: (uid) => (
    <>
      <span className="lg-rig pv-base">
        <Layer src={`${I}damaged_pavements.png`} />
      </span>
      <Fx>
        <defs>
          <linearGradient id={`pv-gap-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#0b0a09" />
            <stop offset="1" stopColor="#3a342d" />
          </linearGradient>
        </defs>
        <polygon className="pv-gap" points={PIECE} fill={`url(#pv-gap-${uid})`} />
      </Fx>
      <Layer src={`${A}pavement_piece.png`} className="pv-piece" />
      <Fx>
        {CRACKS.map((d, i) => (
          <g key={i}>
            <path className={`pv-c${i}`} d={d} pathLength={1} strokeDasharray="1 1" fill="none" stroke="#1d1c1a" strokeWidth={i < 6 ? 5 : 3.5} strokeLinecap="round" strokeLinejoin="round" />
          </g>
        ))}
        {range(10).map((i) => (
          <g key={i} className={`pt pv-g${i}`}>
            <polygon points="-5,-4 5,-5 6,3 -2,6 -6,2" fill={i % 2 ? '#8d8a85' : '#5f5c58'} />
          </g>
        ))}
        {range(5).map((i) => (
          <g key={i} className={`pt pv-d${i}`}>
            <circle r={30} fill="#d6d1c9" opacity={0.7} />
            <circle r={18} cx={16} cy={-6} fill="#ebe7e0" opacity={0.6} />
          </g>
        ))}
        <g className="pv-click">
          <circle cx={360} cy={262} r={44} fill="none" stroke="#ffffff" strokeWidth={6} />
          <path d="M360 196 V178 M360 328 V346 M294 262 H276 M426 262 H444" stroke="#ffffff" strokeWidth={6} strokeLinecap="round" />
        </g>
      </Fx>
    </>
  ),
}

/* ─────────────────────────── 6 · Overgrowth ─────────────────────────── */

const TENDRILS: { d: string; root: string }[] = [
  { d: 'M40 200 C 0 170 -30 130 -10 96 C 6 70 36 84 26 108 C 20 120 8 116 10 106', root: '40px 200px' },
  { d: 'M470 196 C 512 168 540 128 520 94 C 504 70 474 84 484 108 C 490 120 502 116 500 106', root: '470px 196px' },
  { d: 'M170 140 C 150 90 172 40 206 30 C 232 24 238 54 218 60 C 206 64 202 52 210 48', root: '170px 140px' },
  { d: 'M380 130 C 400 80 380 34 346 26 C 322 22 316 50 336 56 C 348 58 352 48 344 44', root: '380px 130px' },
]
const LEAF = 'M0 -15 C 11 -6 11 6 0 15 C -11 6 -11 -6 0 -15 Z'

const leafDrift = (i: number): Row[] => {
  const t0 = 0.44 + i * 0.018
  const x0 = 80 + i * 48
  const y0 = 150 + (i % 3) * 22
  const rows: Row[] = [[t0, x0, y0, 0, 1, 0], [t0 + 0.01, x0, y0, 0, 1, 1]]
  for (let k = 1; k <= 5; k++) {
    rows.push([t0 + 0.01 + k * 0.055, x0 + k * (40 + i * 6), y0 + k * 26 + Math.sin(k * 1.7 + i) * 20, (k % 2 ? 50 : -30) + k * 25, 1, k === 5 ? 0 : 1])
  }
  return rows
}

const overgrowth: Scene = {
  ms: 1900,
  tracks: [
    {
      sel: '.ov-crown',
      origin: '50% 46%',
      frames: [
        { at: 0, transform: `${sc(1, 1)} skewX(0deg)`, filter: 'brightness(1) saturate(1)' },
        { at: 0.04, transform: `${sc(0.97, 0.93)} skewX(0deg)`, ease: 'cubic-bezier(0.2, 1.5, 0.4, 1)' },
        { at: 0.15, transform: `${sc(1.3, 1.5)} skewX(0deg)`, filter: 'brightness(1.08) saturate(1.25)' },
        { at: 0.22, transform: `${sc(1.24, 1.4)} skewX(-2deg)` },
        { at: 0.3, transform: `${sc(1.28, 1.46)} skewX(2deg)` },
        { at: 0.44, transform: `${sc(1.27, 1.44)} skewX(0deg)` },
        { at: 0.52, transform: `${sc(1.25, 1.42)} skewX(7deg)` },
        { at: 0.6, transform: `${sc(1.24, 1.4)} skewX(-3deg)` },
        { at: 0.7, transform: `${sc(1.22, 1.38)} skewX(4deg)`, ease: 'cubic-bezier(0.6, 0, 0.3, 1.3)' },
        { at: 0.84, transform: `${sc(0.95, 0.9)} skewX(0deg)`, filter: 'brightness(0.8) saturate(1.4)' },
        { at: 0.9, transform: `${sc(1.04, 1.07)} skewX(0deg)`, filter: 'brightness(0.84) saturate(1.35)' },
        { at: 0.96, transform: `${sc(1, 1)} skewX(0deg)`, filter: 'brightness(0.92) saturate(1.15)' },
        { at: 1, transform: `${sc(1, 1)} skewX(0deg)`, filter: 'brightness(1) saturate(1)' },
      ],
    },
    {
      sel: '.ov-base',
      origin: '50% 75%',
      frames: [
        { at: 0, transform: sc(1) },
        { at: 0.04, transform: sc(1.02, 0.97) },
        { at: 0.15, transform: sc(1.04, 1.03) },
        { at: 0.3, transform: sc(1) },
      ],
    },
    ...TENDRILS.flatMap(({ root }, i) => [
      {
        sel: `.ov-t${i}`,
        frames: [
          { at: 0, strokeDashoffset: 1, opacity: 1 },
          { at: 0.08 + i * 0.03, strokeDashoffset: 1, ease: 'cubic-bezier(0.2, 0.8, 0.3, 1)' },
          { at: 0.3 + i * 0.03, strokeDashoffset: 0 },
          { at: 0.72, strokeDashoffset: 0, opacity: 1, ease: 'cubic-bezier(0.6, 0, 0.8, 0.4)' },
          { at: 0.86, strokeDashoffset: 1, opacity: 0 },
        ],
      },
      {
        sel: `.ov-tg${i}`,
        origin: root,
        frames: [
          { at: 0, transform: ro(0) },
          { at: 0.1 + i * 0.03, transform: ro(0) },
          { at: 0.18 + i * 0.03, transform: ro(i % 2 ? 16 : -16) },
          { at: 0.24 + i * 0.03, transform: ro(i % 2 ? -10 : 10) },
          { at: 0.3 + i * 0.03, transform: ro(i % 2 ? 6 : -6) },
          { at: 0.38 + i * 0.03, transform: ro(i % 2 ? -2 : 2) },
          { at: 0.46, transform: ro(0) },
          { at: 0.56, transform: ro(i % 2 ? 9 : 4) },
          { at: 0.66, transform: ro(0) },
        ],
      },
    ]),
    flight('.ov-bloom', [
      [0.28, 300, 112, -70, 0, 0],
      [0.285, 300, 112, -70, 0.1, 1],
      [0.34, 300, 112, 12, 1.3, 1],
      [0.38, 300, 112, -4, 0.94, 1],
      [0.42, 300, 112, 2, 1.06, 1],
      [0.46, 300, 112, 0, 1, 1],
      [0.66, 300, 112, 6, 1, 1],
      [0.78, 312, 128, 70, 0.15, 0],
    ]),
    ...range(8).map((i) => flight(`.ov-l${i}`, leafDrift(i), 'cubic-bezier(0.4, 0, 0.6, 1)')),
    ...range(3).map((i) => ({
      sel: `.ov-w${i}`,
      frames: [
        { at: 0, strokeDashoffset: 0.35, opacity: 0 },
        { at: 0.42 + i * 0.04, strokeDashoffset: 0.35, opacity: 0, ease: 'cubic-bezier(0.3, 0, 0.6, 1)' },
        { at: 0.47 + i * 0.04, opacity: 0.8 },
        { at: 0.58 + i * 0.04, opacity: 0.6 },
        { at: 0.64 + i * 0.04, strokeDashoffset: -1, opacity: 0 },
      ],
    })),
  ],
  render: () => (
    <>
      <Layer src={`${I}overgrown_vegetation.png`} className="ov-base" />
      <Fx>
        {TENDRILS.map(({ d }, i) => (
          <g key={i} className={`ov-tg${i}`}>
            <path className={`ov-t${i}`} d={d} pathLength={1} strokeDasharray="1 1" fill="none" stroke="#2f8a3e" strokeWidth={10} strokeLinecap="round" />
          </g>
        ))}
      </Fx>
      <Layer src={`${A}overgrowth_crown.png`} className="ov-crown" />
      <Fx>
        <g className="pt ov-bloom">
          {range(6).map((i) => (
            <ellipse key={i} cx={0} cy={-20} rx={13} ry={22} fill="#ff5c93" transform={`rotate(${i * 60})`} />
          ))}
          {range(5).map((i) => (
            <ellipse key={i} cx={0} cy={-11} rx={8} ry={13} fill="#ff9cc2" transform={`rotate(${i * 72 + 30})`} />
          ))}
          <circle r={8} fill="#ffd23f" />
        </g>
        {range(8).map((i) => (
          <g key={i} className={`pt ov-l${i}`}>
            <path d={LEAF} fill={['#3ddc84', '#2fae5f', '#6ccf6a', '#4bbf58'][i % 4]} />
            <path d="M0 -12 V12" stroke="#1f6b35" strokeWidth={2} />
          </g>
        ))}
        {range(3).map((i) => (
          <path key={i} className={`ov-w${i}`} d={`M-30 ${140 + i * 70} Q 120 ${110 + i * 70} 260 ${140 + i * 70} T 560 ${130 + i * 70}`} pathLength={1} strokeDasharray="0.3 1" fill="none" stroke="#ffffff" strokeWidth={5} strokeLinecap="round" />
        ))}
      </Fx>
    </>
  ),
}

/* ─────────────────────────── 7 · Vehicles ─────────────────────────── */

const SHEET =
  'M24 318 C 22 268 60 244 120 226 C 150 176 176 128 220 118 C 290 108 360 110 404 130 C 440 150 462 210 474 250 C 480 290 476 330 470 352 C 420 360 340 372 300 376 C 220 386 120 372 30 352 Z'

const vehicles: Scene = {
  ms: 1900,
  tracks: [
    {
      sel: '.av-sheet',
      origin: '470px 150px',
      frames: [
        { at: 0, transform: `translate(0px, -60px) rotate(0deg) ${sc(1, 0.6)}`, opacity: 0 },
        { at: 0.05, transform: `translate(0px, 0px) rotate(0deg) ${sc(1, 1)}`, opacity: 1 },
        { at: 0.08, transform: `translate(0px, 5px) rotate(0deg) ${sc(1.01, 0.97)}` },
        { at: 0.11, transform: `translate(-4px, 2px) rotate(-1deg) ${sc(1.02, 0.99)}` },
        { at: 0.14, transform: `translate(12px, -12px) rotate(5deg) ${sc(1, 1)}`, ease: 'cubic-bezier(0.5, 0, 0.8, 0.6)' },
        { at: 0.22, transform: `translate(150px, -170px) rotate(28deg) ${sc(0.7, 0.5)}`, opacity: 0.9 },
        { at: 0.3, transform: `translate(330px, -270px) rotate(52deg) ${sc(0.4, 0.28)}`, opacity: 0 },
      ],
    },
    ...range(6).map((i) =>
      flight(`.av-pd${i}`, [
        [0.12 + i * 0.012, 180 + i * 46, 126, 0, 0.4, 0],
        [0.14 + i * 0.012, 190 + i * 48, 106, 0, 1, 0.85],
        [0.34 + i * 0.012, 250 + i * 54, 30 + j(i) * 40, 0, 1.6, 0],
      ], 'cubic-bezier(0.1, 0.6, 0.3, 1)'),
    ),
    {
      sel: '.av-mirror',
      origin: '306px 210px',
      frames: [
        { at: 0, transform: ro(0) },
        { at: 0.34, transform: ro(0), ease: 'cubic-bezier(0.6, 0, 1, 0.5)' },
        { at: 0.37, transform: ro(96) },
        { at: 0.4, transform: ro(70) },
        { at: 0.43, transform: ro(89) },
        { at: 0.46, transform: ro(78) },
        { at: 0.5, transform: ro(84) },
        { at: 0.86, transform: ro(84), ease: BACK_OUT },
        { at: 0.93, transform: ro(0) },
      ],
    },
    flight('.av-snap', [
      [0.355, 300, 212, 0, 0, 0],
      [0.37, 300, 212, 20, 1.4, 1],
      [0.43, 300, 206, 60, 0, 0],
    ], BACK_OUT),
    {
      sel: '.av-rig',
      origin: '84% 60%',
      frames: [
        { at: 0, transform: ro(0) },
        { at: 0.4, transform: ro(0), ease: 'linear' },
        { at: 0.41, transform: ro(0.5), ease: 'linear' },
        { at: 0.42, transform: ro(-0.5) },
        { at: 0.56, transform: ro(-6.5), ease: 'cubic-bezier(0.3, 0, 0.3, 1)' },
        { at: 0.58, transform: ro(-5.8) },
        { at: 0.6, transform: ro(-6.5) },
        { at: 0.86, transform: ro(-6.5), ease: BACK_OUT },
        { at: 0.92, transform: ro(0.8) },
        { at: 0.96, transform: ro(-0.3) },
        { at: 1, transform: ro(0) },
      ],
    },
    {
      sel: '.av-flat',
      origin: '228px 386px',
      frames: [
        { at: 0, transform: sc(0.4, 1), opacity: 0 },
        { at: 0.42, transform: sc(0.4, 1), opacity: 0 },
        { at: 0.58, transform: sc(1.15, 1), opacity: 0.9 },
        { at: 0.86, transform: sc(1.15, 1), opacity: 0.9 },
        { at: 0.92, transform: sc(0.4, 1), opacity: 0 },
      ],
    },
    {
      sel: '.av-hiss',
      frames: [
        { at: 0, transform: 'translate(0px, 0px)', opacity: 0 },
        { at: 0.42, opacity: 0, ease: 'linear' },
        { at: 0.44, transform: 'translate(-4px, 0px)', opacity: 1, ease: 'linear' },
        { at: 0.46, transform: 'translate(-8px, 1px)', opacity: 0.3, ease: 'linear' },
        { at: 0.48, transform: 'translate(-12px, 0px)', opacity: 1, ease: 'linear' },
        { at: 0.5, transform: 'translate(-16px, 1px)', opacity: 0.4, ease: 'linear' },
        { at: 0.53, transform: 'translate(-20px, 0px)', opacity: 1 },
        { at: 0.6, transform: 'translate(-28px, 2px)', opacity: 0 },
      ],
    },
    flight('.av-ticket', [
      [0.52, -40, -80, -30, 1, 0],
      [0.55, 10, -40, 25, 1, 1],
      [0.6, 80, 20, -35, 1, 1],
      [0.65, 140, 80, 30, 1, 1],
      [0.7, 182, 132, -20, 1, 1],
      [0.74, 205, 168, -8, 1.18, 1],
      [0.76, 205, 170, -8, 0.95, 1],
      [0.78, 205, 170, -8, 1, 1],
      [0.93, 205, 170, -8, 1, 1],
      [1, 205, 172, -8, 0.9, 0],
    ], 'cubic-bezier(0.45, 0, 0.55, 1)'),
    ...range(8).map((i) =>
      flight(`.av-sd${i}`, [
        [0.68 + i * 0.01, 70 + i * 54, 70 + (i % 3) * 14, 0, 0.6, 0],
        [0.72 + i * 0.01, 72 + i * 54 + j(i) * 20, 110, 0, 1, 0.9],
        [0.92, 76 + i * 54 + j(i) * 40, 230 + (i % 3) * 30, 0, 0.7, 0],
      ], 'cubic-bezier(0.3, 0, 0.6, 1)'),
    ),
  ],
  render: () => (
    <>
      <span className="lg-rig av-rig">
        <Layer src={`${I}abandoned_vehicles.png`} />
        <Fx>
          <ellipse className="av-flat" cx={228} cy={388} rx={46} ry={9} fill="#1c2026" />
          <g className="av-mirror">
            <rect x={266} y={208} width={40} height={32} rx={8} fill="#56708f" stroke="#1f2b3a" strokeWidth={4} />
            <rect x={272} y={214} width={26} height={19} rx={5} fill="#c4d4e2" />
          </g>
          <g className="av-hiss" stroke="#eef7ff" strokeWidth={4} strokeLinecap="round" fill="none">
            <path d="M184 372 q -14 -6 -28 -2" />
            <path d="M180 388 q -18 0 -34 6" />
            <path d="M186 402 q -12 8 -26 12" />
          </g>
        </Fx>
      </span>
      <Fx>
        <g className="av-sheet">
          <path d={SHEET} fill="#ddd6c6" stroke="#b5ab95" strokeWidth={4} />
          <path d="M160 150 C 180 240 170 300 160 370 M300 116 C 290 200 300 300 310 372 M420 160 C 420 240 430 300 440 350" stroke="#c3b9a3" strokeWidth={5} fill="none" strokeLinecap="round" />
          <path d="M40 340 C 140 360 240 368 300 362" stroke="#b9ae97" strokeWidth={4} fill="none" />
        </g>
        {range(6).map((i) => (
          <g key={i} className={`pt av-pd${i}`}>
            <circle r={12} fill="#e9e2d1" opacity={0.85} />
          </g>
        ))}
        {range(8).map((i) => (
          <g key={i} className={`pt av-sd${i}`}>
            <circle r={5} fill="#d6cdb9" />
          </g>
        ))}
        <g className="pt av-snap"><path d={STAR} fill="#ffffff" stroke="#9fb4c8" strokeWidth={2} /></g>
        <g className="pt av-ticket">
          <rect x={-22} y={-15} width={44} height={30} rx={2} fill="#ffd23f" stroke="#c99a12" strokeWidth={2} />
          <rect x={-15} y={-8} width={30} height={5} fill="#2b2b2b" />
          <rect x={-15} y={1} width={20} height={3} fill="#7a651d" />
          <rect x={-15} y={7} width={14} height={3} fill="#7a651d" />
        </g>
      </Fx>
    </>
  ),
}

/* ─────────────────────────── 8 · Drainage ─────────────────────────── */

const SPIRAL =
  'M250 380 m -80 0 a 80 80 0 1 1 160 0 a 64 64 0 1 1 -128 0 a 48 48 0 1 1 96 0 a 32 32 0 1 1 -64 0 a 16 16 0 1 1 32 0'

const drainage: Scene = {
  ms: 1900,
  tracks: [
    ...range(5).map((i) =>
      flight(`.dr-b${i}`, [
        [0.01 + i * 0.03, 230 + i * 10 + j(i) * 30, 382, 0, 0.3, 0],
        [0.03 + i * 0.03, 230 + i * 10 + j(i) * 30, 372, 0, 1, 1],
        [0.1 + i * 0.03, 236 + i * 8, 336 - (i % 2) * 16, 0, 1.1, 1],
        [0.115 + i * 0.03, 236 + i * 8, 332 - (i % 2) * 16, 0, 1.6, 0],
      ], 'cubic-bezier(0.3, 0.4, 0.6, 1)'),
    ),
    {
      sel: '.dr-puddle',
      origin: '50% 76%',
      frames: [
        { at: 0, transform: sc(1) },
        { at: 0.05, transform: sc(1.02, 0.96) },
        { at: 0.09, transform: sc(0.99, 1.03) },
        { at: 0.13, transform: sc(1.02, 0.97) },
        { at: 0.18, transform: sc(1) },
        { at: 0.28, transform: sc(1.08, 1.06) },
        { at: 0.4, transform: sc(1.04, 1) },
        { at: 0.6, transform: sc(1.06, 1.04) },
        { at: 0.72, transform: sc(1), ease: 'cubic-bezier(0.6, 0, 0.9, 0.5)' },
        { at: 0.85, transform: sc(0.8, 0.84), ease: BACK_OUT },
        { at: 0.94, transform: sc(1.03, 1.02) },
        { at: 1, transform: sc(1) },
      ],
    },
    {
      sel: '.dr-dome',
      origin: '250px 384px',
      frames: [
        { at: 0, transform: sc(0.6, 0), opacity: 0 },
        { at: 0.16, transform: sc(0.6, 0), opacity: 0, ease: 'cubic-bezier(0.2, 1.5, 0.4, 1)' },
        { at: 0.23, transform: sc(0.9, 1.15), opacity: 1 },
        { at: 0.29, transform: sc(1, 0.95) },
        { at: 0.35, transform: sc(1.02, 1.02) },
        { at: 0.41, transform: sc(0.98, 0.98) },
        { at: 0.52, transform: sc(1, 1) },
        { at: 0.55, transform: sc(1.08, 0.86) },
        { at: 0.59, transform: sc(0.8, 0.3), ease: 'cubic-bezier(0.2, 1.5, 0.4, 1)' },
        { at: 0.635, transform: sc(0.72, 0.62) },
        { at: 0.68, transform: sc(0.8, 0.42) },
        { at: 0.73, transform: sc(0.9, 0.18) },
        { at: 0.79, transform: sc(0.6, 0), opacity: 0 },
      ],
    },
    {
      sel: '.dr-drop',
      origin: '50% 4%',
      frames: [
        { at: 0, transform: pc(0, 0, 0, 1, 1), opacity: 1 },
        { at: 0.06, transform: pc(0, 0, 0, 1.04, 0.97) },
        { at: 0.12, transform: pc(0, 0, 0, 0.98, 1.02) },
        { at: 0.18, transform: pc(0, 0, 0, 1, 1) },
        { at: 0.3, transform: pc(0, 0, 0, 1, 1), ease: 'cubic-bezier(0.5, 0, 0.6, 1)' },
        { at: 0.4, transform: pc(0, 1, 0, 0.86, 1.22) },
        { at: 0.465, transform: pc(0, 2, 0, 0.78, 1.38), ease: 'linear' },
        { at: 0.48, transform: pc(0, 3, 0, 0.86, 1.28), ease: GRAVITY },
        { at: 0.53, transform: pc(0, 22, 0, 0.92, 0.92), opacity: 1 },
        { at: 0.555, transform: pc(0, 27, 0, 0.6, 0.45), opacity: 0 },
        { at: 0.84, transform: pc(0, 0, 0, 0.2, 0.2), opacity: 0, ease: BACK_OUT },
        { at: 0.94, transform: pc(0, 0, 0, 1.06, 1.06), opacity: 1 },
        { at: 0.97, transform: pc(0, 0, 0, 0.98, 1.01) },
        { at: 1, transform: pc(0, 0, 0, 1, 1), opacity: 1 },
      ],
    },
    flight('.dr-neck', [
      [0.47, 250, 26, 0, 0, 0],
      [0.48, 250, 26, 0, 1, 1],
      [0.52, 250, 6, 0, 0.8, 1],
      [0.58, 250, 40, 0, 0.3, 0],
    ], 'cubic-bezier(0.2, 0.7, 0.4, 1)'),
    ...range(3).map((i) => ({
      sel: `.dr-r${i}`,
      origin: '250px 386px',
      frames: [
        { at: 0, transform: sc(1), opacity: 0 },
        { at: 0.54 + i * 0.045, transform: sc(1), opacity: 0, ease: 'cubic-bezier(0.1, 0.6, 0.3, 1)' },
        { at: 0.56 + i * 0.045, transform: sc(1.3), opacity: 0.95 },
        { at: 0.72 + i * 0.045, transform: sc(3.4, 3), opacity: 0 },
      ],
    })),
    {
      sel: '.dr-swirl',
      origin: '250px 380px',
      frames: [
        { at: 0, transform: `${ro(0)} ${sc(1.3)}`, opacity: 0 },
        { at: 0.7, transform: `${ro(0)} ${sc(1.3)}`, opacity: 0, ease: 'cubic-bezier(0.5, 0, 0.7, 1)' },
        { at: 0.74, transform: `${ro(-120)} ${sc(1.15)}`, opacity: 1 },
        { at: 0.92, transform: `${ro(-620)} ${sc(0.08)}`, opacity: 0.2 },
        { at: 0.94, transform: `${ro(-660)} ${sc(0.05)}`, opacity: 0 },
      ],
    },
  ],
  render: (uid) => (
    <>
      <Layer src={`${A}drainage_puddle.png`} className="dr-puddle" />
      <Fx>
        <defs>
          <linearGradient id={`dr-dome-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#c9f0ff" stopOpacity="0.95" />
            <stop offset="0.5" stopColor="#38bdf8" stopOpacity="0.8" />
            <stop offset="1" stopColor="#0a77b6" stopOpacity="0.65" />
          </linearGradient>
        </defs>
        <g transform="translate(250 380) scale(1 0.3) translate(-250 -380)">
          <g className="dr-swirl">
            <path d={SPIRAL} fill="none" stroke="#e3f7ff" strokeWidth={9} strokeLinecap="round" />
          </g>
        </g>
        {range(3).map((i) => (
          <ellipse key={i} className={`dr-r${i}`} cx={250} cy={386} rx={60} ry={16} fill="none" stroke="#eaf9ff" strokeWidth={5} />
        ))}
        <g className="dr-dome">
          <path d="M112 390 C 116 300 176 234 250 234 C 324 234 384 300 388 390 Z" fill={`url(#dr-dome-${uid})`} stroke="#e6f7ff" strokeWidth={4} />
          <path d="M162 344 C 170 300 198 268 232 256" stroke="#ffffff" strokeWidth={8} strokeLinecap="round" fill="none" opacity={0.85} />
        </g>
        {range(5).map((i) => (
          <g key={i} className={`pt dr-b${i}`}>
            <circle r={8 + (i % 3) * 3} fill="rgba(220,245,255,0.55)" stroke="#ffffff" strokeWidth={2.5} />
          </g>
        ))}
        <g className="pt dr-neck"><circle r={10} fill="#7fd3fb" stroke="#e6f7ff" strokeWidth={2} /></g>
      </Fx>
      <Layer src={`${A}drainage_drop.png`} className="dr-drop" />
    </>
  ),
}

/* ─────────────────────────── 9 · Street furniture ─────────────────────────── */

const HEX = range(6)
  .map((i) => `${Math.cos((i * Math.PI) / 3) * 14},${Math.sin((i * Math.PI) / 3) * 14}`)
  .join(' ')

const furniture: Scene = {
  ms: 1800,
  tracks: [
    {
      sel: '.sf-rig',
      origin: '12% 88%',
      frames: [
        { at: 0, transform: ro(0) },
        { at: 0.06, transform: ro(-1) },
        { at: 0.16, transform: ro(5), ease: 'cubic-bezier(0.3, 1.4, 0.5, 1)' },
        { at: 0.22, transform: ro(4.2) },
        { at: 0.36, transform: ro(4.6) },
        { at: 0.8, transform: ro(4.6), ease: BACK_OUT },
        { at: 0.9, transform: ro(-1.2) },
        { at: 0.95, transform: ro(0.4) },
        { at: 1, transform: ro(0) },
      ],
    },
    {
      sel: '.sf-seat',
      origin: '8% 54%',
      frames: [
        { at: 0, transform: pc(0, 0, 0) },
        { at: 0.36, transform: pc(0, 0, 0), ease: GRAVITY },
        { at: 0.42, transform: pc(0, 5, 7) },
        { at: 0.45, transform: pc(0, 3.8, 5.4) },
        { at: 0.48, transform: pc(0, 5, 6.6) },
        { at: 0.74, transform: pc(0, 5, 6.6), ease: BACK_OUT },
        { at: 0.83, transform: pc(0, -0.6, -1) },
        { at: 0.88, transform: pc(0, 0, 0) },
      ],
    },
    ...['.sf-crack', '.sf-crack-hi'].map((sel) => ({
      sel,
      frames: [
        { at: 0, strokeDashoffset: 1, opacity: 1 },
        { at: 0.14, strokeDashoffset: 1, ease: 'linear' },
        { at: 0.18, strokeDashoffset: 0.55, ease: 'linear' },
        { at: 0.21, strokeDashoffset: 0.5, ease: 'linear' },
        { at: 0.26, strokeDashoffset: 0.1, ease: 'linear' },
        { at: 0.28, strokeDashoffset: 0 },
        { at: 0.76, opacity: 1 },
        { at: 0.88, strokeDashoffset: 0, opacity: 0 },
      ],
    })),
    ...range(4).map((i) =>
      flight(`.sf-chip${i}`, [
        [0.25, 252, 280, 0, 1, 0],
        [0.26, 252, 280, 0, 1, 1],
        [0.33, 252 + (i - 1.5) * 50, 210 - (i % 2) * 30, 200, 1, 1],
        [0.42, 252 + (i - 1.5) * 80, 360, 420, 0.8, 0],
      ], 'cubic-bezier(0.2, 0.6, 0.5, 1)'),
    ),
    flight('.sf-bolt', [
      [0.28, 448, 270, 0, 1, 0],
      [0.3, 448, 270, 0, 1, 1],
      [0.34, 472, 262, 120, 1.15, 1],
      [0.41, 540, 160, 440, 1, 1],
      [0.49, 640, 320, 820, 1, 0],
      [0.64, 620, 110, 1180, 1, 0],
      [0.66, 600, 104, 1150, 1, 1],
      [0.74, 520, 166, 900, 1, 1],
      [0.8, 448, 270, 720, 1.25, 1],
      [0.83, 448, 270, 720, 1, 1],
      [0.88, 448, 270, 720, 1, 0],
    ], 'cubic-bezier(0.35, 0, 0.65, 1)'),
    {
      sel: '.sf-ribbon',
      origin: '256px 206px',
      frames: [
        { at: 0, transform: `${ro(-8)} ${sc(0, 1)}`, opacity: 0 },
        { at: 0.46, transform: `${ro(-8)} ${sc(0, 1)}`, opacity: 0, ease: BACK_OUT },
        { at: 0.51, transform: `${ro(-8)} ${sc(1.08, 1.08)}`, opacity: 1 },
        { at: 0.54, transform: `${ro(-8)} ${sc(1, 1)}`, ease: 'steps(1, end)' },
        { at: 0.555, opacity: 0.35, ease: 'steps(1, end)' },
        { at: 0.57, opacity: 1, ease: 'steps(1, end)' },
        { at: 0.585, opacity: 0.45, ease: 'steps(1, end)' },
        { at: 0.6, opacity: 1 },
        { at: 0.64, transform: `${ro(-8)} ${sc(1, 1)}`, opacity: 1 },
        { at: 0.69, transform: `${ro(-8)} ${sc(1.04, 0.1)}`, opacity: 0 },
      ],
    },
    ...[
      [250, 258],
      [262, 288],
      [244, 304],
    ].map(([x, y], i) =>
      flight(`.sf-star${i}`, [
        [0.76 + i * 0.03, x, y, 0, 0, 0],
        [0.8 + i * 0.03, x, y - 6, 45, 1.3, 1],
        [0.88 + i * 0.03, x, y - 12, 90, 0, 0],
      ], BACK_OUT),
    ),
  ],
  render: (uid) => (
    <>
      <span className="lg-rig sf-rig">
        <Layer src={`${A}bench_frame.png`} />
        <span className="lg-rig sf-seat">
          <Layer src={`${A}bench_seat.png`} />
          <Fx>
            <path className="sf-crack" d="M246 250 L255 265 L245 277 L259 289 L249 304" pathLength={1} strokeDasharray="1 1" fill="none" stroke="#1b0f07" strokeWidth={8} strokeLinejoin="round" />
            <path className="sf-crack-hi" d="M250 250 L259 265 L249 277 L263 289 L253 304" pathLength={1} strokeDasharray="1 1" fill="none" stroke="#f6d7a8" strokeWidth={2.5} strokeLinejoin="round" />
          </Fx>
        </span>
      </span>
      <Fx>
        <defs>
          <pattern id={`sf-tape-${uid}`} width={44} height={44} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width={22} height={44} fill="#e5484d" />
            <rect x={22} width={22} height={44} fill="#ffffff" />
          </pattern>
        </defs>
        {range(4).map((i) => (
          <g key={i} className={`pt sf-chip${i}`}>
            <rect x={-7} y={-3} width={14} height={6} rx={1} fill="#b07a45" />
          </g>
        ))}
        <g className="pt sf-bolt">
          <polygon points={HEX} fill="#8c939c" stroke="#4b5058" strokeWidth={3} />
          <circle r={5} fill="#5d636b" />
        </g>
        <g className="sf-ribbon">
          <rect x={-40} y={166} width={592} height={80} fill={`url(#sf-tape-${uid})`} stroke="#b3262b" strokeWidth={3} />
          <rect x={56} y={176} width={400} height={60} rx={6} fill="#ffffff" stroke="#c62828" strokeWidth={4} />
          <text x={256} y={224} textAnchor="middle" fontSize={50} fontWeight={900} fill="#c62828" fontFamily="system-ui, -apple-system, sans-serif" letterSpacing={1}>
            OUT OF ORDER
          </text>
        </g>
        {range(3).map((i) => (
          <g key={i} className={`pt sf-star${i}`}><path d={STAR} fill="#ffd76a" /></g>
        ))}
      </Fx>
    </>
  ),
}

/* ─────────────────────────── 10 · Noise ─────────────────────────── */

const ARC = 'M360 138 A 60 60 0 0 1 360 242'

function RingArt() {
  return (
    <>
      <path d={ARC} transform="translate(-8 0)" fill="none" stroke="#ff2d55" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinecap="round" opacity={0.75} />
      <path d={ARC} transform="translate(8 0)" fill="none" stroke="#00e5ff" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinecap="round" opacity={0.75} />
      <path d={ARC} fill="none" stroke="#ff8a1f" strokeWidth={2.6} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
    </>
  )
}

const noise: Scene = {
  ms: 1700,
  tracks: [
    {
      sel: '.nz-horn',
      origin: '12% 55%',
      frames: [
        { at: 0, transform: sc(1, 1), filter: 'brightness(1)' },
        { at: 0.13, transform: sc(0.84, 1.08), filter: 'brightness(0.94)', ease: 'cubic-bezier(0.2, 1.6, 0.4, 1)' },
        { at: 0.17, transform: sc(1.14, 0.94), filter: 'brightness(1.15)' },
        { at: 0.23, transform: sc(0.97, 1.02), filter: 'brightness(1.05)' },
        { at: 0.29, transform: sc(1.03, 0.99) },
        { at: 0.35, transform: sc(1, 1), filter: 'brightness(1)' },
        { at: 0.82, transform: sc(1, 1), ease: 'cubic-bezier(0.3, 0, 0.3, 1)' },
        { at: 0.88, transform: sc(1.05, 1.03) },
        { at: 0.95, transform: sc(0.97, 0.99) },
        { at: 1, transform: sc(1, 1) },
      ],
    },
    {
      sel: '.nz-waves',
      origin: '64% 37%',
      frames: [
        { at: 0, transform: sc(1), opacity: 1 },
        { at: 0.11, transform: sc(0.55), opacity: 0 },
        { at: 0.84, transform: sc(0.55), opacity: 0, ease: BACK_OUT },
        { at: 0.96, transform: sc(1.04), opacity: 1 },
        { at: 1, transform: sc(1), opacity: 1 },
      ],
    },
    {
      sel: '.nz-rig',
      frames: [
        { at: 0, transform: pc(0, 0, 0) },
        { at: 0.16, transform: pc(0, 0, 0), ease: 'linear' },
        { at: 0.18, transform: pc(-2, 1, -3), ease: 'linear' },
        { at: 0.2, transform: pc(2.2, -1, 3), ease: 'linear' },
        { at: 0.22, transform: pc(-1.8, 1.2, -2), ease: 'linear' },
        { at: 0.24, transform: pc(1.6, -0.8, 2), ease: 'linear' },
        { at: 0.26, transform: pc(-1, 0, -1) },
        { at: 0.28, transform: pc(0.6, 0, 0.5) },
        { at: 0.3, transform: pc(0, 0, 0) },
      ],
    },
    ...range(3).map((i) => ({
      sel: `.nz-out${i}`,
      origin: '330px 190px',
      frames: [
        { at: 0, transform: sc(0.5), opacity: 0 },
        { at: 0.15 + i * 0.06, transform: sc(0.5), opacity: 0, ease: 'cubic-bezier(0.1, 0.6, 0.3, 1)' },
        { at: 0.17 + i * 0.06, transform: sc(0.85), opacity: 1 },
        { at: 0.42 + i * 0.06, transform: sc(3.4), opacity: 0 },
      ],
    })),
    ...range(3).map((i) => ({
      sel: `.nz-in${i}`,
      origin: '330px 190px',
      frames: [
        { at: 0, transform: sc(3), opacity: 0 },
        { at: 0.62 + i * 0.05, transform: sc(3), opacity: 0, ease: 'cubic-bezier(0.6, 0, 0.8, 0.5)' },
        { at: 0.65 + i * 0.05, transform: sc(2.6), opacity: 0.85 },
        { at: 0.8 + i * 0.05, transform: sc(0.3), opacity: 0 },
      ],
    })),
    flight('.nz-glyph', [
      [0.28, 440, 92, -24, 0, 0],
      [0.285, 440, 92, -24, 0.2, 1],
      [0.33, 440, 92, -10, 1.35, 1],
      [0.37, 440, 92, -6, 0.95, 1],
      [0.4, 440, 92, -8, 1.05, 1],
      [0.49, 440, 94, -6, 1.08, 1],
      [0.5, 440, 94, -6, 1.2, 0],
    ], BACK_OUT),
    flight('.nz-wave', [
      [0.32, 424, 330, 0, 0, 0],
      [0.325, 424, 330, 0, 0.2, 1],
      [0.37, 424, 330, 0, 1.2, 1],
      [0.41, 424, 330, 0, 1, 1],
      [0.49, 424, 330, 0, 1.05, 1],
      [0.5, 424, 330, 0, 1.15, 0],
    ], BACK_OUT),
    ...range(10).map((i) => {
      const [cx, cy] = i < 5 ? [440, 92] : [424, 330]
      const a = (i % 5) * 1.26 + (i < 5 ? 0.3 : 0.9)
      const d = 90 + (i % 3) * 30
      return flight(`.nz-sh${i}`, [
        [0.495, cx, cy, 0, 1, 0],
        [0.5, cx, cy, 0, 1, 1],
        [0.6, cx + Math.cos(a) * d, cy + Math.sin(a) * d, 260 + i * 40, 0.9, 1],
        [0.68, cx + Math.cos(a) * d * 1.25, cy + Math.sin(a) * d * 1.25 + 30, 420 + i * 40, 0.5, 0],
      ], 'cubic-bezier(0.1, 0.7, 0.3, 1)')
    }),
    ...range(2).map((i) =>
      flight(`.nz-puff${i}`, [
        [0.86 + i * 0.03, 392, 176 + i * 30, 0, 0.6, 0],
        [0.89 + i * 0.03, 410, 172 + i * 30, 0, 1, 0.85],
        [0.99, 470, 160 + i * 30, 0, 1.3, 0],
      ], 'cubic-bezier(0.1, 0.6, 0.3, 1)'),
    ),
  ],
  render: () => (
    <>
      <span className="lg-rig nz-rig">
        <Layer src={`${A}noise_horn.png`} className="nz-horn" />
        <Layer src={`${A}noise_waves.png`} className="nz-waves" />
      </span>
      <Fx>
        {range(3).map((i) => (
          <g key={`o${i}`} className={`nz-out${i}`} style={{ mixBlendMode: 'normal' }}>
            <RingArt />
          </g>
        ))}
        {range(3).map((i) => (
          <g key={`i${i}`} className={`nz-in${i}`}>
            <RingArt />
          </g>
        ))}
        <g className="pt nz-glyph">
          <text x={0} y={34} textAnchor="middle" fontSize={104} fontWeight={900} fill="#ff5a1f" stroke="#ffffff" strokeWidth={10} paintOrder="stroke" fontFamily="system-ui, -apple-system, sans-serif">
            !!
          </text>
        </g>
        <g className="pt nz-wave">
          <polyline points="-74,0 -56,0 -48,-28 -38,32 -28,-46 -18,42 -8,-32 2,24 12,-16 22,10 32,0 74,0" fill="none" stroke="#ff8a1f" strokeWidth={10} strokeLinejoin="round" strokeLinecap="round" />
        </g>
        {range(10).map((i) => (
          <g key={i} className={`pt nz-sh${i}`}>
            <polygon points="0,-13 11,8 -10,9" fill={['#ff5a1f', '#ffffff', '#ffb27a', '#ff8a1f'][i % 4]} />
          </g>
        ))}
        {range(2).map((i) => (
          <g key={i} className={`pt nz-puff${i}`}>
            <path d="M-14 0 q 10 -10 22 -2 q 8 6 18 -2" fill="none" stroke="#ffffff" strokeWidth={5} strokeLinecap="round" />
          </g>
        ))}
      </Fx>
    </>
  ),
}

export const SCENES: Record<IssueCategory, Scene> = {
  fly_tipping: flyTipping,
  potholes,
  broken_street_lights: streetLights,
  graffiti,
  damaged_pavements: pavements,
  overgrown_vegetation: overgrowth,
  abandoned_vehicles: vehicles,
  flooding_drainage: drainage,
  broken_street_furniture: furniture,
  noise_antisocial: noise,
}

export const SCENE_MS: Record<IssueCategory, number> = Object.fromEntries(
  Object.entries(SCENES).map(([id, scene]) => [id, scene.ms]),
) as Record<IssueCategory, number>
