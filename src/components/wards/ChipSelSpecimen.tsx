import { type CSSProperties, type ReactNode } from 'react'
import { CHIPSEL_DESIGNS, type ChipSelId } from '@/components/wards/ChipSel'
import { surfaceLook } from '@/components/wards/TrendGraphs'
import { TrendCell } from '@/components/wards/TrendIcons'
import type { TrendInfo, TrendState } from '@/lib/wards/trend'

function stub(state: TrendState, cur: number, prev: number, pct: number | null): TrendInfo {
  return {
    state,
    cur,
    prev,
    pct,
    prevBuckets: [],
    curBuckets: [],
    mover: null,
    cats: [],
    period: '7 days',
    vs: 'prev',
    range: { cur: '', prev: '' },
    curLabels: [],
    windowId: '7d',
    story: { grain: 'day', labels: [], cur: [], prev: [] },
  }
}

const CASES: { label: string; t: TrendInfo }[] = [
  { label: 'Rising', t: stub('rising', 14, 8, 75) },
  { label: 'Falling', t: stub('falling', 6, 11, -45) },
  { label: 'Steady', t: stub('steady', 3, 3, 0) },
  { label: 'New', t: stub('rising', 5, 0, null) },
]

const COLS: { label: string; id: ChipSelId | null; on: boolean }[] = [
  { label: 'Inactive', id: null, on: false },
  ...CHIPSEL_DESIGNS.map((d) => ({ label: d.name, id: d.id, on: true })),
]

function MiniRow({ t, night, chipsel, on }: { t: TrendInfo; night: boolean; chipsel: ChipSelId; on: boolean }) {
  const selectedWash: CSSProperties | undefined = on
    ? night
      ? { background: 'linear-gradient(180deg, #3a2a22, #32241e)', boxShadow: 'inset 0 0 0 1px rgba(255,186,140,0.28)' }
      : { background: 'linear-gradient(180deg, #fff3e8, #f8e0cc)', boxShadow: 'inset 0 0 0 1px rgba(255,122,48,0.35)' }
    : night
      ? { background: 'rgba(240,235,227,0.04)' }
      : { background: 'rgba(255,253,249,0.7)', boxShadow: 'inset 0 0 0 1px rgba(28,25,21,0.06)' }
  return (
    <div className="relative flex flex-col items-stretch overflow-visible" data-chipsel-demo={on ? chipsel : 'off'}>
      <div className="group/ward flex h-10 items-center justify-end overflow-visible rounded-[8px] pr-1 pl-2" style={selectedWash}>
        <span className="mr-auto truncate text-[12px] font-medium" style={{ color: night ? 'rgba(240,235,227,0.7)' : '#3f3a34' }}>
          {on ? 'Open' : 'Idle'}
        </span>
        <TrendCell design="c1" count="n2" t={t} night={night} selected={on} chipsel={chipsel} surface="s3" />
      </div>
      {on && chipsel === 'p3' && (() => {
          const s = surfaceLook('s3', night)
          return <div className="-mt-px ml-1 mr-1 h-7 rounded-b-[8px]" style={{ background: s.bg, boxShadow: s.shadow }} aria-hidden />
        })()}
    </div>
  )
}

/** Lab specimen (`&specimen=chipsel`): inactive vs p1–p5 × rising / falling / steady / New. */
export function ChipSelSpecimen({ night }: { night: boolean }): ReactNode {
  return (
    <div
      className="fixed inset-0 z-[100] overflow-auto bg-paper text-ink"
      data-specimen="chipsel"
      data-night={night ? 'true' : undefined}
    >
    <div className="mx-auto w-full max-w-[980px] px-4 py-6">
      <h1 className="text-[15px] font-semibold tracking-tight">Selected chip</h1>
      <p className="mt-1 max-w-[42rem] text-[12.5px] leading-5 text-mist">
        The count + trend chip stays the same when a row is idle. When the row is expanded, these five treatments change
        its palette or relief. Hover is a slightly stronger rim, distinct from any selected look. Motion is an opacity
        crossfade of the chrome, plus a colour fade on the number and line — no filters. Reduced motion is honoured.
      </p>
      <div className="mt-5 overflow-x-auto">
        <div
          className="grid gap-x-2.5 gap-y-4"
          style={{ gridTemplateColumns: `88px repeat(${COLS.length}, minmax(108px, 1fr))` }}
        >
          <div />
          {COLS.map((col) => (
            <div key={col.label} className="px-0.5">
              <div className="text-[11px] font-semibold tracking-wide uppercase text-mist">{col.label}</div>
              {col.id && <div className="mt-0.5 text-[10px] text-mist/80">{col.id}</div>}
            </div>
          ))}
          {CASES.map((row) => (
            <div key={row.label} className="contents">
              <div className="flex items-center text-[12px] font-medium">{row.label}</div>
              {COLS.map((col) => (
                <MiniRow key={`${row.label}-${col.label}`} t={row.t} night={night} chipsel={col.id ?? 'p1'} on={col.on} />
              ))}
            </div>
          ))}
        </div>
      </div>
      <ul className="mt-6 space-y-1 text-[11.5px] leading-5 text-mist">
        {CHIPSEL_DESIGNS.map((d) => (
          <li key={d.id}>
            <span className="font-semibold text-ink">
              {d.id.toUpperCase()} {d.name}.
            </span>{' '}
            {d.note}.
          </li>
        ))}
      </ul>
    </div>
    </div>
  )
}
