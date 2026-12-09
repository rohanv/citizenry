import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { WardPin } from '@/components/WardPin'
import { SearchField } from '@/components/wards/SearchDesigns'
import { StickDock, useScrolled } from '@/components/wards/StickDesigns'
import { WardTabs, panelId, reduced, tabId, type TabId } from '@/components/wards/TabDesigns'
import { DEFAULT_CHIPSEL } from '@/components/wards/ChipSel'
import { DEFAULT_EXPAND, ExpandPanel, Reveal } from '@/components/wards/TrendExpand'
import { DEFAULT_SURFACE } from '@/components/wards/TrendGraphs'
import { DEFAULT_LAB_GRAPH, DEFAULT_WAS } from '@/components/wards/TrendNarrative'
import { TrendCell } from '@/components/wards/TrendIcons'
import { cn } from '@/lib/utils'
import { sortWardsAlpha, type Ward } from '@/lib/wards/data'
import { trendFor } from '@/lib/wards/trend'
import type { TimeWindowId } from '@/types/place'

/**
 * Main-prototype Wards tab: the locked A7 list, hard-wired (no lab switchers).
 * See src/lib/wards/LOCKED_DEFAULTS.md.
 */

const TABS = 't5' as const
const BADGE = 'b3g' as const
const SEARCH = 's2' as const
const TREND = 'c1' as const
const COUNT = 'n2' as const
export type WardsPlaceState = {
  night: boolean
  council: string | null
  wards: Ward[]
  ward: Ward | null
  hover: Ward | null
  councils: { name: string; wards: number }[]
  onSelect: (code: string | null) => void
  onHover: (code: string | null) => void
  onNavigate: (level: 'ward' | 'council' | 'london') => void
  onCouncil: (name: string) => void
  tab: TabId
  onTab: (tab: TabId) => void
  windowId: TimeWindowId
  /** Bumped when a selected issue resolves (or changes) its ward, so the row re-expands. */
  openToken?: number
}

const matches = (q: string) => (w: { name: string }) => w.name.toLowerCase().includes(q.trim().toLowerCase())

function useListNav(list: Ward[], selected: Ward | null, onSelect: (code: string | null) => void, enabled: boolean) {
  const listRef = useRef(list)
  const selectedRef = useRef(selected)
  const onSelectRef = useRef(onSelect)
  listRef.current = list
  selectedRef.current = selected
  onSelectRef.current = onSelect
  useEffect(() => {
    if (!enabled) return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      const inSearch = t?.dataset?.wardSearch !== undefined
      const typing = t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)
      if (typing && !inSearch) return
      const items = listRef.current
      const cur = selectedRef.current
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (!items.length) return
        e.preventDefault()
        const i = cur ? items.findIndex((w) => w.code === cur.code) : -1
        const next = e.key === 'ArrowDown' ? Math.min(items.length - 1, i + 1) : Math.max(0, i - 1)
        onSelectRef.current(items[next]!.code)
      } else if (e.key === 'Enter' && inSearch && items[0]) {
        e.preventDefault()
        onSelectRef.current(items[0].code)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [enabled])
  const code = selected?.code
  const scrolledCodeRef = useRef<string | null>(null)
  useEffect(() => {
    if (!code) {
      scrolledCodeRef.current = null
      return
    }
    // Do not re-dock the row merely because the Wards tab became active again —
    // that would throw away the list's own scroll position.
    if (!enabled || scrolledCodeRef.current === code) return
    scrolledCodeRef.current = code
    const row = document.querySelector<HTMLElement>(`[data-wards-panel] [data-ward="${code}"]`)
    row?.scrollIntoView({ block: 'nearest' })
  }, [code, enabled])
}

function WardRow({
  w: x,
  t,
  night,
  selected,
  hovered,
  expanded,
  onSelect,
  onHover,
  onMap,
  onReport,
  intro,
  windowId,
}: {
  w: Ward
  t: ReturnType<typeof trendFor>
  night: boolean
  selected: boolean
  hovered: boolean
  expanded: boolean
  onSelect: (code: string | null) => void
  onHover: (code: string | null) => void
  onMap: () => void
  onReport: () => void
  intro: { token: number; delay: number; inView: boolean }
  windowId: TimeWindowId
}) {
  const panel = `place-expand-${x.code}`
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!expanded) return
    const el = ref.current
    const scroller = el?.closest('.panel-scroll') as HTMLElement | null
    if (!el || !scroller) return
    const go = () => {
      const er = el.getBoundingClientRect()
      const pr = scroller.getBoundingClientRect()
      const pad = 10
      if (er.bottom > pr.bottom - pad) scroller.scrollTo({ top: scroller.scrollTop + (er.bottom - pr.bottom) + pad, behavior: reduced() ? 'auto' : 'smooth' })
      else if (er.top < pr.top + pad) scroller.scrollTo({ top: scroller.scrollTop + (er.top - pr.top) - pad, behavior: reduced() ? 'auto' : 'smooth' })
    }
    go()
    const timer = window.setTimeout(go, 440)
    return () => window.clearTimeout(timer)
  }, [expanded, windowId])
  const peach = 'border-[rgba(255,122,48,0.55)] bg-[rgba(255,159,26,0.16)]'
  const wrapJoin = selected && expanded
  return (
    <div
      ref={ref}
      data-ward={x.code}
      data-ward-item
      data-expanded={expanded ? 'true' : undefined}
      aria-current={selected ? 'true' : undefined}
      aria-expanded={expanded}
      aria-controls={panel}
      onClick={() => onSelect(selected ? null : x.code)}
      onMouseEnter={() => onHover(x.code)}
      onMouseLeave={() => onHover(null)}
      className={cn('group/ward relative cursor-pointer overflow-visible', wrapJoin && `rounded-[8px] border ${peach}`)}
    >
      <div
        className={cn(
          'flex h-10 w-full items-center gap-2.5 border px-2 text-left transition-colors',
          wrapJoin
            ? 'rounded-t-[7px] rounded-b-none border-transparent bg-transparent'
            : cn(
                'rounded-[7px]',
                selected ? peach : hovered ? 'border-transparent bg-ink/6' : 'border-transparent hover:bg-ink/5',
              ),
        )}
      >
        <WardPin animate selected={selected} className="size-7" />
        <span className="min-w-0 flex-1 truncate text-[13.5px]">{x.name}</span>
        <span className="-my-1 -mr-1 flex items-center self-stretch overflow-visible pr-1 pl-1" data-trend-cell>
          <TrendCell
            design={TREND}
            count={COUNT}
            t={t}
            night={night}
            intro={intro}
            selected={expanded}
            chipsel={DEFAULT_CHIPSEL}
            surface={DEFAULT_SURFACE}
          />
        </span>
      </div>
      <div onClick={(e) => e.stopPropagation()}>
        <Reveal open={expanded} id={panel}>
          <ExpandPanel
            design={DEFAULT_EXPAND}
            name={x.name}
            t={t}
            night={night}
            graph={DEFAULT_LAB_GRAPH}
            surface={DEFAULT_SURFACE}
            was={DEFAULT_WAS}
            onMap={onMap}
            onReport={onReport}
          />
        </Reveal>
      </div>
    </div>
  )
}

export function WardsPlaceSection({
  state,
  scrollerRef,
  overview,
  time,
  overviewResetKey = '',
}: {
  state: WardsPlaceState
  scrollerRef: RefObject<HTMLDivElement | null>
  overview: ReactNode
  time: ReactNode
  /** Changes when the selected ward or issue changes, so Overview is reset to the top. */
  overviewResetKey?: string
}) {
  const { tab, onTab, council, wards, ward, hover, night, windowId, onSelect, onHover, onNavigate, onCouncil, councils, openToken } = state
  const overviewPaneRef = useRef<HTMLDivElement>(null)
  const london = !council
  const [q, setQ] = useState('')
  const [collapsed, setCollapsed] = useState(false)
  useLayoutEffect(() => {
    setCollapsed(false)
  }, [ward?.code, openToken])
  useLayoutEffect(() => {
    if (tab === 'wards' && ward) setCollapsed(false)
  }, [tab, ward])
  // Instant, pre-paint reset: Overview must open at the top (avatar, team, path, Begin with)
  // and after the ward or issue changes. Do not animate. The Wards scroller is a separate
  // element, so its scroll position and expanded row are kept when returning.
  useLayoutEffect(() => {
    if (tab !== 'overview') return
    const pane = overviewPaneRef.current
    if (!pane) return
    for (const el of pane.querySelectorAll<HTMLElement>('[data-overview-scroll], .panel-scroll')) el.scrollTop = 0
  }, [tab, overviewResetKey])
  const expanded = !!ward && !collapsed
  const expandedRef = useRef(expanded)
  expandedRef.current = expanded
  const [intro, setIntro] = useState(0)
  useLayoutEffect(() => {
    // Only re-run list intro when the council changes, not when returning from Overview
    // (the Wards list stays mounted so its scroll position and expanded row are kept).
    if (council) setIntro((n) => n + 1)
  }, [council])
  // New council or area (map click, search, list pick, etc.): show the ward list from the top.
  // Do not run this on Overview/Wards tab switches — those keep the list's own scroll.
  useLayoutEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    el.scrollTop = 0
  }, [council, scrollerRef])
  const trends = useMemo(() => new Map(wards.map((x) => [x.code, trendFor(x, windowId)])), [wards, windowId])
  const list = useMemo(() => sortWardsAlpha(wards.filter(matches(q))), [wards, q])
  const councilList = useMemo(() => councils.filter(matches(q)), [councils, q])
  useListNav(list, ward, onSelect, tab === 'wards' && !london)

  const stateRef = useRef(state)
  stateRef.current = state
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t?.closest?.('[data-search]')) return
      if (t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) return
      if (!stateRef.current.ward) return
      if (e.key === 'Enter' || e.key === ' ') {
        if (t && (t.closest('button, a, [role="button"]') || t.isContentEditable)) return
        e.stopPropagation()
        e.preventDefault()
        setCollapsed((c) => !c)
        return
      }
      if (e.key !== 'Escape') return
      if (expandedRef.current) {
        e.stopPropagation()
        e.preventDefault()
        setCollapsed(true)
        return
      }
      e.stopPropagation()
      e.preventDefault()
      stateRef.current.onSelect(null)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  const count = london ? councils.length : wards.length
  const noun = london ? 'councils' : 'wards'
  // Keep listening while the Wards scroller stays mounted (including while Overview is shown),
  // so the tools header's scrolled padding does not collapse and clamp the saved scroll position.
  const scrolled = useScrolled(scrollerRef, true, council)
  const INTRO_ROWS = 16
  const introStep = Math.min(32, 375 / Math.max(1, Math.min(INTRO_ROWS, list.length) - 1))

  return (
    <>
      <div className="mt-3 px-4">
        <WardTabs
          design={TABS}
          badge={BADGE}
          value={tab}
          onChange={onTab}
          label={london ? 'Councils' : 'Wards'}
          count={count}
          idBase="place"
          night={night}
        />
      </div>
      {time}
      <div className="relative min-h-0 flex-1" data-place-scroll-stack>
        <div
          ref={overviewPaneRef}
          className={cn('absolute inset-0 flex min-h-0 flex-col', tab !== 'overview' && 'invisible pointer-events-none')}
          data-overview-pane
          role="tabpanel"
          id={panelId('place')}
          aria-labelledby={tabId('place', 'overview')}
          aria-hidden={tab !== 'overview'}
          inert={tab !== "overview"}
        >
          {overview}
        </div>
        <div
          className={cn('absolute inset-0 flex min-h-0 flex-col', tab !== 'wards' && 'invisible pointer-events-none')}
          data-wards-pane
          role="tabpanel"
          id={panelId('place') + '-wards'}
          aria-labelledby={tabId('place', 'wards')}
          aria-hidden={tab !== 'wards'}
          inert={tab !== "wards"}
        >
          <StickDock scrolled={scrolled} night={night} className="mt-3 px-4" data-ward-tools>
            <p className="text-[11px] font-medium tracking-[0.16em] text-mist uppercase">
              {london ? 'Councils' : 'Wards'} · {count}
            </p>
            <SearchField
              design={SEARCH}
              className="mt-2"
              value={q}
              onChange={setQ}
              placeholder={`Search ${count} ${noun}`}
            />
          </StickDock>
          <div
            ref={scrollerRef}
            className="panel-scroll min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-4"
            data-wards-scroll
          >
        {london ? (
            <>
              <div className="-mx-1 flex flex-col" data-council-list>
                {councilList.map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    data-council={c.name}
                    onClick={() => onCouncil(c.name)}
                    className="flex w-full items-center gap-2.5 rounded-[7px] px-2 py-1.5 text-left transition-colors hover:bg-ink/5"
                  >
                    <WardPin className="size-7" />
                    <span className="min-w-0 flex-1 truncate text-[13.5px]">{c.name}</span>
                    <span className="text-[12px] text-mist tabular-nums">{c.wards} wards</span>
                  </button>
                ))}
              </div>
              {!councilList.length && (
                <p className="mt-3 text-center text-[13px] text-mist" data-empty>
                  No London council matches “{q}”
                </p>
              )}
              <p className="mt-2 px-1 text-[11px] text-mist">Pick a council here or on the map to see its wards.</p>
            </>
          ) : (
            <>
              <div className="-mx-1 flex flex-col" data-ward-list>
                {list.map((x, i) => (
                  <WardRow
                    key={x.code}
                    w={x}
                    t={trends.get(x.code)!}
                    night={night}
                    selected={ward?.code === x.code}
                    hovered={hover?.code === x.code}
                    expanded={expanded && ward?.code === x.code}
                    onSelect={onSelect}
                    onHover={onHover}
                    onMap={() => onNavigate('ward')}
                    onReport={() => onTab('overview')}
                    intro={{ token: intro, delay: Math.round(i * introStep), inView: i < INTRO_ROWS }}
                    windowId={windowId}
                  />
                ))}
              </div>
              {!list.length && (
                <div className="mt-3 rounded-[10px] border border-dashed border-ink/15 px-4 py-5 text-center" data-empty>
                  <p className="text-[14px]">No ward in {council} matches “{q}”</p>
                  <p className="mt-1 text-[12px] text-mist">Ward names follow the 2022 boundary review, so some older names have gone.</p>
                  <button type="button" onClick={() => setQ('')} className="mt-3 rounded-full border border-ink/15 px-3 py-1 text-[12.5px] hover:bg-ink/5">
                    Clear search
                  </button>
                </div>
              )}
              {list.length > 0 && (
                <p className="mt-2 px-1 text-[11px] text-mist">Click a row to expand · ↑↓ to step · Enter/Space or Esc to collapse, Esc again to clear</p>
              )}
            </>
        )}
          </div>
        </div>
      </div>
    </>
  )
}
