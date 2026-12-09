import { useMemo } from 'react'
import { ExpandPanel } from '@/components/wards/TrendExpand'
import { NARRATIVE_DESIGNS, NARRATIVE_IDS, OVERLAY_DESIGNS, OVERLAY_IDS, WAS_DESIGNS, WAS_IDS, NarrativePanel, type NarrativeId, type WasId } from '@/components/wards/TrendNarrative'
import type { SurfaceId } from '@/components/wards/TrendGraphs'
import { trendFor, type TrendInfo } from '@/lib/wards/trend'
import type { Ward } from '@/lib/wards/data'
import type { TimeWindowId } from '@/types/place'

/* ---------------------------------------------------------------- specimen */

const WINDOWS: TimeWindowId[] = ['today', '7d', '1m', '3m', '6m', '1y', 'all']

function forceNew(t: TrendInfo): TrendInfo {
  const first = t.cats[0]
  return {
    ...t,
    state: 'rising',
    prev: 0,
    pct: null,
    prevBuckets: t.prevBuckets.map(() => 0),
    story: { ...t.story, prev: t.story.prev.map(() => 0) },
    cats: t.cats.map((x) => ({ ...x, prev: 0, delta: x.cur })),
    mover: first ? { cat: first.cat, label: first.label, color: first.color, delta: first.cur } : t.mover,
  }
}

const PEACH = 'overflow-hidden rounded-[10px] border border-[rgba(255,122,48,0.55)] bg-[rgba(255,159,26,0.16)]'

/**
 * Lab-only specimen:
 *  - `&specimen=graph2` lays n1–n6 side by side (plus today's g5 for audit);
 *  - `&specimen=graph2scan` renders every ward × period × n1–n6 for the chosen council, still;
 *  - `&specimen=graph3` lays n6 and the n6a–n6e overlays side by side;
 *  - `&specimen=graph3scan` renders every ward × period × n6a–n6e, still;
 *  - `&specimen=graph4` lays the was-label placements (w0 Before, w1–w5) on n6a;
 *  - `&specimen=graph4scan` renders every ward × period × n6a/n6c × w1–w5, still.
 */
export function GraphSpecimen({
  night,
  boroughs,
  wardsOf,
  council,
  surface,
  scan,
  sheet = 'graph2',
}: {
  night: boolean
  boroughs: string[]
  wardsOf: (b: string) => Ward[]
  council: string
  surface: SurfaceId
  scan: boolean
  sheet?: 'graph2' | 'graph3' | 'graph4'
}) {
  const overlay = sheet === 'graph3'
  const wasSheet = sheet === 'graph4'
  const rows = useMemo(() => {
    if (scan) {
      return wardsOf(council).flatMap((w) =>
        WINDOWS.map((win) => {
          const t = trendFor(w, win)
          return { key: `${w.code}-${win}`, label: w.name, sub: win, state: t.state, t }
        }),
      )
    }
    if (wasSheet) {
      const chis = wardsOf('Bromley').find((w) => w.name === 'Chislehurst') ?? wardsOf('Bromley')[0]
      const palace = wardsOf('Bromley').find((w) => w.name === 'Crystal Palace & Anerley') ?? wardsOf('Bromley')[0]
      const out: { key: string; label: string; sub: string; state: string; t: TrendInfo }[] = []
      if (chis) out.push({ key: 'chis1m', label: chis.name, sub: '1m \u00b7 Bromley', state: trendFor(chis, '1m').state, t: trendFor(chis, '1m') })
      if (palace) out.push({ key: 'palace7d', label: palace.name, sub: '7d \u00b7 falling', state: trendFor(palace, '7d').state, t: trendFor(palace, '7d') })
      if (chis) out.push({ key: 'chis1y', label: chis.name, sub: '1y \u00b7 Bromley', state: trendFor(chis, '1y').state, t: trendFor(chis, '1y') })
      return out
    }
    const order = [...new Set(['Bromley', 'Newham', 'Ealing', 'Westminster', ...boroughs])]
    const pool = order.flatMap((b) => wardsOf(b))
    const find = (win: TimeWindowId, pred: (t: TrendInfo) => boolean, minCur: number) => {
      for (const w of pool) {
        const t = trendFor(w, win)
        if (t.cur >= minCur && pred(t)) return { w, t }
      }
      return null
    }
    const out: { key: string; label: string; sub: string; state: string; t: TrendInfo }[] = []
    if (overlay) {
      const palace = wardsOf('Bromley').find((w) => w.name === 'Crystal Palace & Anerley') ?? wardsOf('Bromley')[0]
      if (palace) {
        out.push({ key: 'palace7d', label: palace.name, sub: '7d \u00b7 Bromley', state: trendFor(palace, '7d').state, t: trendFor(palace, '7d') })
      }
      const r = find('7d', (t) => t.state === 'rising' && t.pct !== null && t.pct > 20, 4)
      const s = find('7d', (t) => t.state === 'steady' && t.cur !== t.prev, 4)
      const n = find('7d', (t) => t.pct === null, 2)
      const fake = !n ? find('7d', () => true, 4) : null
      if (r) out.push({ key: 'r7d', label: r.w.name, sub: '7d \u00b7 rising', state: 'rising', t: r.t })
      if (s) out.push({ key: 's7d', label: s.w.name, sub: '7d \u00b7 steady', state: 'steady', t: s.t })
      if (n) out.push({ key: 'n7d', label: n.w.name, sub: '7d \u00b7 new', state: 'rising', t: n.t })
      else if (fake) out.push({ key: 'n7d', label: fake.w.name, sub: '7d \u00b7 new (0 \u2192 N, simulated)', state: 'rising', t: forceNew(fake.t) })
      if (palace) out.push({ key: 'palace1y', label: palace.name, sub: '1y \u00b7 Bromley', state: trendFor(palace, '1y').state, t: trendFor(palace, '1y') })
      return out
    }
    const hayes = wardsOf('Bromley').find((w) => w.name === 'Hayes & Coney Hall') ?? wardsOf('Bromley')[0]
    if (hayes) out.push({ key: 'hayes', label: hayes.name, sub: '7d \u00b7 Bromley', state: trendFor(hayes, '7d').state, t: trendFor(hayes, '7d') })
    for (const win of ['7d', '1y'] as TimeWindowId[]) {
      const min = win === '7d' ? 4 : 60
      const r = find(win, (t) => t.state === 'rising' && t.pct !== null && t.pct > 20, min)
      const f = find(win, (t) => t.state === 'falling' && t.pct !== null && t.pct < -20, min)
      const st = find(win, (t) => t.state === 'steady' && t.cur !== t.prev, min)
      const n = find(win, (t) => t.pct === null, 2)
      const fake = !n ? find(win, () => true, min) : null
      if (r) out.push({ key: `r${win}`, label: r.w.name, sub: `${win} \u00b7 rising`, state: 'rising', t: r.t })
      if (f) out.push({ key: `f${win}`, label: f.w.name, sub: `${win} \u00b7 falling`, state: 'falling', t: f.t })
      if (st) out.push({ key: `s${win}`, label: st.w.name, sub: `${win} \u00b7 steady`, state: 'steady', t: st.t })
      if (n) out.push({ key: `n${win}`, label: n.w.name, sub: `${win} \u00b7 new`, state: 'rising', t: n.t })
      else if (fake) out.push({ key: `n${win}`, label: fake.w.name, sub: `${win} \u00b7 new (0 \u2192 N, simulated)`, state: 'rising', t: forceNew(fake.t) })
    }
    return out
  }, [scan, wardsOf, boroughs, council, overlay, wasSheet])
  const cols = wasSheet
    ? scan
      ? (['n6a', 'n6c'] as const).flatMap((d) => WAS_IDS.map((w) => `${d}:${w}`))
      : ['w0', ...WAS_IDS]
    : overlay
      ? (scan ? [...OVERLAY_IDS] : ['n6', ...OVERLAY_IDS])
      : [...(scan ? [] : ['g5']), ...NARRATIVE_IDS.filter((id) => !OVERLAY_IDS.includes(id))]
  const meta = [...NARRATIVE_DESIGNS, ...OVERLAY_DESIGNS, { id: 'w0' as const, name: 'Before (gutter)', short: 'The previous total sits in a right-hand gutter, leaving a gap' }, ...WAS_DESIGNS]
  const blurb = wasSheet
    ? scan
      ? `${council}, every ward and period \u00b7 n6a/n6c \u00b7 w1–w5`
      : 'Chislehurst at 1m, Crystal Palace & Anerley at 7d (falling), and Chislehurst at 1y \u00b7 n6a'
    : overlay
      ? scan
        ? `${council}, every ward and period \u00b7 n6a–n6e`
        : 'Crystal Palace & Anerley at 7d, then rising / steady / new at 7d, and the same ward at 1y'
      : scan
        ? `${council}, every ward and period`
        : 'Hayes & Coney Hall at 7d, then rising / falling / steady / new at 7d and 1y'
  const colW = wasSheet && scan ? 300 : 332
  return (
    <div data-specimen={scan ? `${sheet}scan` : sheet} className="fixed inset-0 z-[100] overflow-auto bg-paper p-8 text-ink">
      <div className="mb-5 flex items-baseline gap-3">
        <h1 className="font-serif text-[28px]">{wasSheet ? 'Was labels' : overlay ? 'Big number overlays' : 'Graph narrative'}</h1>
        <span className="text-[13px] text-mist">
          {night ? 'Dark' : 'Light'} {'\u00b7'} {blurb}
        </span>
      </div>
      <div className="grid items-start gap-x-4 gap-y-5" style={{ gridTemplateColumns: `150px repeat(${cols.length}, ${colW}px)` }}>
        <span />
        {cols.map((id) => {
          const wasKey = id.includes(':') ? id.split(':')[1]! : id
          const d = meta.find((x) => x.id === id || x.id === wasKey)
          return (
            <div key={id} className="px-1">
              <div className="text-[14px] font-semibold">
                <span className="mr-1.5 text-mist uppercase">{id}</span>
                {d ? d.name : 'Before (g5)'}
              </div>
              <div className="text-[11px] leading-snug text-mist">{d ? (id === 'n6' && overlay ? 'The current big number, with no previous period on the chart' : d.short) : 'The current container, for audit'}</div>
            </div>
          )
        })}
        {rows.map((r) => (
          <div key={r.key} className="contents" data-specimen-row={r.key}>
            <div className="flex flex-col justify-start border-t border-ink/10 pt-2">
              <span className="text-[13px] font-semibold">{r.label}</span>
              <span className="text-[11px] text-mist">{r.sub}</span>
            </div>
            {cols.map((id) => (
              <div
                key={id}
                className={PEACH}
                data-scan-cell
                data-s-key={r.key}
                data-s-label={r.label}
                data-s-win={r.t.windowId}
                data-s-concept={wasSheet ? (id.includes(':') ? id.split(':')[0] : 'n6a') : id}
                data-s-was={wasSheet ? (id.includes(':') ? id.split(':')[1] : id) : undefined}
                data-s-state={r.state}
              >
                {id === 'g5' ? (
                  <ExpandPanel design="e4" name={r.label} t={r.t} night={night} graph="g5" surface={surface} onMap={() => {}} onReport={() => {}} />
                ) : (
                  <div className="px-2.5 py-2.5">
                    <NarrativePanel
                      design={(wasSheet ? (id.includes(':') ? id.split(':')[0] : 'n6a') : id) as NarrativeId}
                      surface={surface}
                      t={r.t}
                      night={night}
                      still={scan}
                      was={wasSheet ? ((id.includes(':') ? id.split(':')[1] : id) as WasId) : undefined}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
