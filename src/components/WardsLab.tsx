import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import MapCanvas, { Layer, Source, type MapRef } from 'react-map-gl/mapbox'
import 'mapbox-gl/dist/mapbox-gl.css'
import type { FeatureCollection } from 'geojson'
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
  X,
} from 'lucide-react'
import { TimeWindowControl } from '@/components/TimeWindowControl'
import { TokenGate } from '@/components/TokenGate'
import { WardPin } from '@/components/WardPin'
import { BADGES, BADGE_IDS, type BadgeId } from '@/components/wards/WardBadges'
import { TrendSpecimen } from '@/components/wards/TrendCreative'
import { COUNT_DESIGNS, COUNT_IDS, type CountId } from '@/components/wards/TrendCount'
import { TREND_DESIGNS, TREND_IDS, TrendCell, type TrendDesignId } from '@/components/wards/TrendIcons'
import { DEFAULT_EXPAND, EXPAND_DESIGNS, EXPAND_IDS, ExpandPanel, Reveal, type ExpandId } from '@/components/wards/TrendExpand'
import { DEFAULT_SURFACE, GRAPH_DESIGNS, GRAPH_IDS, SURFACE_DESIGNS, SURFACE_IDS, type SurfaceId } from '@/components/wards/TrendGraphs'
import { NARRATIVE_DESIGNS, NARRATIVE_IDS, OVERLAY_DESIGNS, WAS_DESIGNS, DEFAULT_LAB_GRAPH, DEFAULT_WAS, isWas, type AnyGraphId, type WasId } from '@/components/wards/TrendNarrative'
import { GraphSpecimen } from '@/components/wards/GraphSpecimen'
import { CHIPSEL_DESIGNS, DEFAULT_CHIPSEL, isChipSel, type ChipSelId } from '@/components/wards/ChipSel'
import { ChipSelSpecimen } from '@/components/wards/ChipSelSpecimen'
import { trendFor, type TrendInfo } from '@/lib/wards/trend'
import { TIME_WINDOWS } from '@/lib/place/window'
import { SEARCH_DESIGNS, SEARCH_IDS, SearchField, type SearchId } from '@/components/wards/SearchDesigns'
import { DEFAULT_STICK, STICK_DESIGNS, StickFade, StickRowFade, isStick, useScrolled, useStuck, type StickId } from '@/components/wards/StickDesigns'
import { TAB_DESIGNS, TAB_IDS, TabSwap, WardTabs, panelId, tabId, type TabDesignId } from '@/components/wards/TabDesigns'
import { CATEGORIES } from '@/data/categories'
import { LONDON, LONDON_MAP_STYLE, LONDON_MAX_BOUNDS, basemapConfig, type BasemapLight } from '@/data/london'
import { readMapboxToken } from '@/lib/mapbox'
import { personaForBorough, personaPortrait } from '@/lib/place/personas'
import { windowById } from '@/lib/place/window'
import { cn } from '@/lib/utils'
import {
  healthFill,
  loadWards,
  neighbours,
  reportsFor,
  sortWardsAlpha,
  spark,
  svgPaths,
  wardsForBorough,
  type Ward,
  type WardGeometry,
  type WardProps,
} from '@/lib/wards/data'
import type { TimeWindowId } from '@/types/place'

/**
 * Wards lab: five ways to add a council's wards to the left panel. Separate page,
 * `?page=wards-lab&concept=a..e|a1..a6&council=Camden&ward=Belsize&light=day|night`
 * (A variants also take `q=`, `chip=attention|improving|rising`, `all=1`, `darkfix=0`).
 * The selected ward is drawn exactly like a selected council on the main map
 * (same fill and outline); the parent council's outline sits faintly behind it.
 * Nothing here touches the main prototype.
 */

const LAB_TITLE = 'Citizenry V3 · Wards lab · London'

/* Same paint as MapView's borough highlight, so a ward reads exactly like a council. */
const SEL_FILL = 'rgba(255, 159, 26, 0.14)'
const SEL_LINE = 'rgba(255, 122, 48, 0.75)'

type VariantId = 'a1' | 'a2' | 'a3' | 'a4' | 'a5' | 'a6' | 'a7'
type ConceptId = 'a' | 'b' | 'c' | 'd' | 'e' | VariantId

const CONCEPTS: { id: ConceptId; name: string; short: string }[] = [
  { id: 'a', name: 'Wards tab', short: 'Overview | Wards tab with a ranked, searchable list' },
  { id: 'b', name: 'Breadcrumb switcher', short: 'London › Camden › ward, with a dropdown' },
  { id: 'c', name: 'Ward map', short: 'A tiny health choropleth you can click' },
  { id: 'd', name: 'Ward cards', short: 'Small multiples, ranked by reports' },
  { id: 'e', name: 'Drill-in ward report', short: 'The panel becomes the ward, Back to Camden' },
]

/* Iterations on A (Rohan liked the Wards tab). */
const VARIANTS: { id: VariantId; name: string; short: string }[] = [
  { id: 'a1', name: 'Underline · rich rows', short: 'Underline tabs, legend icon + health bar rows, pinned selected card, sort menu' },
  { id: 'a2', name: 'Header badge · table', short: 'Wards badge in the header, dense sortable table, selected row expands inline' },
  { id: 'a3', name: 'Triage chips', short: 'Needs attention / Improving / Rising chips, sparklines, sticky ward bar with back and clear' },
  { id: 'a4', name: 'Health bands', short: 'Tabs in the eyebrow, wards grouped by health band, pinned compare card' },
  { id: 'a5', name: 'Search-first', short: 'No tab: one search for Camden or any London ward, did-you-mean, A–Z browse' },
  { id: 'a6', name: 'Inline section', short: 'No tab: a Wards section inside Overview; picking a ward re-titles the panel' },
  { id: 'a7', name: 'Tabbed list', short: 'Overview | Wards pill tab; the Wards tab is A6’s list, full height' },
]
const ALL_IDS: string[] = [...CONCEPTS.map((c) => c.id), ...VARIANTS.map((v) => v.id)]

function readParams() {
  const q = new URLSearchParams(window.location.search)
  const c = (q.get('concept') ?? 'a').toLowerCase()
  const light = q.get('light')
  return {
    concept: (ALL_IDS.includes(c) ? c : 'a') as ConceptId,
    council: q.get('council') ?? 'Camden',
    ward: q.get('ward') ?? '',
    light: (light === 'night' ? 'night' : 'day') as BasemapLight,
    open: q.get('open') === '1',
    hover: q.get('hover') ?? '',
    q: q.get('q') ?? '',
    chip: q.get('chip') ?? '',
    all: q.get('all') === '1',
    tab: q.get('tab') === 'wards' ? ('wards' as const) : ('overview' as const),
    tabs: (TAB_IDS.includes(q.get('tabs') ?? '') ? q.get('tabs') : 't5') as TabDesignId,
    trend: (TREND_IDS.includes(q.get('trend') ?? '') ? q.get('trend') : 'c1') as TrendDesignId,
    count: (COUNT_IDS.includes(q.get('count') ?? '') ? q.get('count') : 'n2') as CountId,
    expand: (EXPAND_IDS.includes(q.get('expand') ?? '') ? q.get('expand') : DEFAULT_EXPAND) as ExpandId,
    graph: (GRAPH_IDS.includes(q.get('graph') ?? '') || NARRATIVE_IDS.includes(q.get('graph') ?? '') ? q.get('graph') : DEFAULT_LAB_GRAPH) as AnyGraphId,
    surface: (SURFACE_IDS.includes(q.get('surface') ?? '') ? q.get('surface') : DEFAULT_SURFACE) as SurfaceId,
    /** Lab-only: previous-total placement on n6a / n6c (`was=w1..w5`). */
    was: (isWas(q.get('was') ?? '') && q.get('was') !== 'w0' ? q.get('was') : DEFAULT_WAS) as WasId,
    /** Lab-only: `specimen=trend` shows the trend-mark sheet; `graph2`/`graph3`/`graph4` (and *scan) the narrative / overlay / was-label sheets; `chipsel` the selected-chip sheet. */
    specimen: q.get('specimen') ?? '',
    /** Lab-only: start on a time window, e.g. `win=1m`. */
    win: (TIME_WINDOWS.some((t) => t.id === q.get('win')) ? q.get('win') : '6m') as TimeWindowId,
    search: (SEARCH_IDS.includes(q.get('search') ?? '') ? q.get('search') : 's2') as SearchId,
    badge: (BADGE_IDS.includes(q.get('badge') ?? '') ? q.get('badge') : 'b3g') as BadgeId,
    /** Lab-only: force the Wards count, to check 1–3 digit badges. */
    badgeN: Number(q.get('badgeN')) || null,
    /** Lab-only: draw the highlight unlit at night so it stays visible (`darkfix=0` for the main-map look). */
    darkfix: q.get('darkfix') !== '0',
    /** Lab-only: force the switcher open (`&controls=open`). Closed is the default; otherwise localStorage. */
    controls: q.get('controls') === 'open',
    /** Lab-only: search/list scroll-edge treatment (`stick=k1..k5`). */
    stick: (isStick(q.get('stick') ?? '') ? q.get('stick') : DEFAULT_STICK) as StickId,
    /** Lab-only: selected-state treatment of the n2 count+trend chip (`chipsel=p1..p5`). */
    chipsel: (isChipSel(q.get('chipsel') ?? '') ? q.get('chipsel') : DEFAULT_CHIPSEL) as ChipSelId,
  }
}

function writeParams(patch: Record<string, string | null>) {
  const q = new URLSearchParams(window.location.search)
  q.set('page', 'wards-lab')
  for (const [k, v] of Object.entries(patch)) {
    if (v === null || v === '') q.delete(k)
    else q.set(k, v)
  }
  window.history.replaceState(null, '', `${window.location.pathname}?${q.toString()}`)
}

const fmt = (n: number) => n.toLocaleString('en-GB')

const CONTROLS_STORE = 'cg-wards-lab-controls'
const CONTROLS_EASE = 'cubic-bezier(0.3, 0.7, 0.2, 1)'
const controlsReduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

function readControlsStore(): boolean {
  try {
    return window.localStorage.getItem(CONTROLS_STORE) === 'open'
  } catch {
    return false
  }
}

function writeControlsStore(open: boolean) {
  try {
    window.localStorage.setItem(CONTROLS_STORE, open ? 'open' : 'closed')
  } catch {
    /* private mode */
  }
}

function controlsSummary(concept: ConceptId, graph: AnyGraphId, was: WasId, surface: SurfaceId, stick: StickId, chipsel: ChipSelId) {
  const parts = [concept.toUpperCase()]
  if (concept === 'a7') {
    parts.push(graph.toUpperCase())
    if (graph === 'n6a' || graph === 'n6c') parts.push(was.toUpperCase())
    if (surface !== DEFAULT_SURFACE) parts.push(surface.toUpperCase())
    parts.push(stick.toUpperCase())
    parts.push(chipsel.toUpperCase())
  }
  return parts.join(' · ')
}

/** Measured-height fold: interpolates in Safari, caps at 60vh, respects reduced motion. */
function LabControlsFold({ open, id, cap, children }: { open: boolean; id: string; cap?: boolean; children: ReactNode }) {
  const [shown, setShown] = useState(open)
  const still = controlsReduced()
  const inner = useRef<HTMLDivElement>(null)
  const [h, setH] = useState(0)
  const limit = () => Math.round(window.innerHeight * 0.6)
  useEffect(() => {
    if (open) setShown(true)
    else if (still) setShown(false)
  }, [open, still])
  useLayoutEffect(() => {
    if (!shown || !inner.current) return
    const el = inner.current
    const read = () => setH(cap ? Math.min(el.scrollHeight, limit()) : el.scrollHeight)
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    window.addEventListener('resize', read)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', read)
    }
  }, [shown, cap])
  useLayoutEffect(() => {
    if (!open || !shown || still) return
    inner.current?.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], {
      duration: 280,
      easing: CONTROLS_EASE,
    })
  }, [open, shown, still])
  return (
    <div
      id={id}
      role="region"
      aria-hidden={!open}
      data-lab-controls-body={open ? 'open' : 'closed'}
      className="overflow-hidden transition-[height] duration-300 motion-reduce:transition-none"
      style={{ height: open && shown ? h : 0, transitionTimingFunction: CONTROLS_EASE }}
      onTransitionEnd={(e) => {
        if (e.target === e.currentTarget && !open && e.propertyName === 'height') setShown(false)
      }}
    >
      {shown && (
        <div ref={inner} className={cap ? 'max-h-[60vh] overflow-y-auto overscroll-contain' : undefined}>
          {children}
        </div>
      )}
    </div>
  )
}

export function WardsLab() {
  const token = readMapboxToken()
  const initial = useMemo(readParams, [])
  const [concept, setConcept] = useState<ConceptId>(initial.concept)
  const [council, setCouncil] = useState(initial.council)
  const [light, setLight] = useState<BasemapLight>(initial.light)
  const [all, setAll] = useState<FeatureCollection<WardGeometry, WardProps> | null>(null)
  const [wardCode, setWardCode] = useState<string | null>(null)
  const [hoverCode, setHoverCode] = useState<string | null>(null)
  const [windowId, setWindowId] = useState<TimeWindowId>(initial.win)
  const [failed, setFailed] = useState(false)
  const mapRef = useRef<MapRef>(null)
  const [ready, setReady] = useState(false)
  const pickedUpFrame = useRef(false)
  // Map level for breadcrumb navigation: London (nothing highlighted, the main map's opening
  // view) or the council/ward framing. `frame` re-runs the framing when a crumb is clicked.
  const [atLondon, setAtLondon] = useState(false)
  const [frame, setFrame] = useState(0)
  const [tabs, setTabs] = useState<TabDesignId>(initial.tabs)
  const [badge, setBadge] = useState<BadgeId>(initial.badge)
  const [search, setSearch] = useState<SearchId>(initial.search)
  const [trend, setTrend] = useState<TrendDesignId>(initial.trend)
  const [count, setCount] = useState<CountId>(initial.count)
  const [expand, setExpand] = useState<ExpandId>(initial.expand)
  const [graph, setGraph] = useState<AnyGraphId>(initial.graph)
  const [surface, setSurface] = useState<SurfaceId>(initial.surface)
  const [was, setWas] = useState<WasId>(initial.was === 'w0' ? DEFAULT_WAS : initial.was)
  const [stick, setStick] = useState<StickId>(initial.stick)
  const [chipsel, setChipsel] = useState<ChipSelId>(initial.chipsel)
  const [controlsOpen, setControlsOpen] = useState(() => initial.controls || readControlsStore())
  const [a7BitsOpen, setA7BitsOpen] = useState(true)

  useLayoutEffect(() => {
    document.documentElement.dataset.uiTheme = light
  }, [light])

  useEffect(() => {
    const previous = document.title
    document.title = LAB_TITLE
    return () => {
      document.title = previous
    }
  }, [])

  useEffect(() => {
    loadWards().then(setAll, () => setFailed(true))
  }, [])

  const councils = useMemo(
    () => (all ? [...new Set(all.features.map((f) => f.properties.borough))].sort() : []),
    [all],
  )
  const wards = useMemo(() => (all ? wardsForBorough(all, council) : []), [all, council])
  const adjacency = useMemo(() => neighbours(wards), [wards])
  const ward = wards.find((w) => w.code === wardCode) ?? null
  const hover = wards.find((w) => w.code === hoverCode) ?? null
  const days = windowById(windowId).days

  // First load: pick up ?ward= (name or code) and ?hover= for review links.
  const pickedUp = useRef(false)
  useEffect(() => {
    if (pickedUp.current || !wards.length) return
    pickedUp.current = true
    const find = (v: string) =>
      wards.find((w) => w.code === v || w.name.toLowerCase() === v.toLowerCase()) ?? null
    if (initial.ward) setWardCode(find(initial.ward)?.code ?? null)
    if (initial.hover) setHoverCode(find(initial.hover)?.code ?? null)
  }, [wards, initial.ward, initial.hover])

  useEffect(() => {
    writeControlsStore(controlsOpen)
  }, [controlsOpen])

  useEffect(() => {
    if (!controlsOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA') return
      e.preventDefault()
      e.stopPropagation()
      setControlsOpen(false)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [controlsOpen])

  useEffect(() => {
    writeParams({
      concept,
      council,
      ward: ward?.name ?? null,
      light,
      controls: controlsOpen ? 'open' : null,
      tabs: concept === 'a7' && tabs !== 't5' ? tabs : null,
      badge: concept === 'a7' && tabs === 't5' && badge !== 'b3g' ? badge : null,
      search: concept === 'a7' && search !== 's2' ? search : null,
      trend: concept === 'a7' && trend !== 'c1' ? trend : null,
      count: concept === 'a7' && count !== 'n2' ? count : null,
      expand: concept === 'a7' && expand !== DEFAULT_EXPAND ? expand : null,
      graph: concept === 'a7' && graph !== DEFAULT_LAB_GRAPH ? graph : null,
      surface: concept === 'a7' && surface !== DEFAULT_SURFACE ? surface : null,
      was: concept === 'a7' && was !== DEFAULT_WAS ? was : null,
      stick: concept === 'a7' && stick !== DEFAULT_STICK ? stick : null,
      chipsel: concept === 'a7' && chipsel !== DEFAULT_CHIPSEL ? chipsel : null,
    })
  }, [concept, council, ward, light, tabs, badge, search, trend, count, expand, graph, surface, was, stick, chipsel, controlsOpen])

  const councilBox = useMemo(() => {
    if (!wards.length) return null
    return wards.reduce<[number, number, number, number]>(
      (b, w) => [Math.min(b[0], w.bbox[0]), Math.min(b[1], w.bbox[1]), Math.max(b[2], w.bbox[2]), Math.max(b[3], w.bbox[3])],
      [Infinity, Infinity, -Infinity, -Infinity],
    )
  }, [wards])

  // Frame the ward (or the council) to the right of the panel.
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (atLondon) {
      // Same opening view as the main prototype (LONDON in data/london.ts).
      map.flyTo({
        center: [LONDON.longitude, LONDON.latitude],
        zoom: LONDON.zoom,
        pitch: LONDON.pitch,
        bearing: LONDON.bearing,
        duration: reduce ? 0 : 1400,
        essential: true,
      })
      pickedUpFrame.current = true
      return
    }
    const box = ward?.bbox ?? councilBox
    if (!box) return
    map.fitBounds(
      [
        [box[0], box[1]],
        [box[2], box[3]],
      ],
      {
        // Leave room around a ward so its neighbours and the faint council edge stay in view.
        padding: ward ? { left: 520, right: 220, top: 190, bottom: 170 } : { left: 420, right: 80, top: 110, bottom: 90 },
        maxZoom: ward ? 13.6 : 13.2,
        duration: pickedUpFrame.current && !reduce ? 900 : 0,
        pitch: 0,
        bearing: 0,
        essential: true,
      },
    )
    pickedUpFrame.current = true
  }, [ready, ward, councilBox, atLondon, frame])

  const select = (code: string | null) => {
    setWardCode(code)
    setHoverCode(null)
    if (code) setAtLondon(false)
  }
  const navigate = (level: 'ward' | 'council' | 'london') => {
    setHoverCode(null)
    if (level === 'ward') setAtLondon(false)
    if (level === 'council') {
      setWardCode(null)
      setAtLondon(false)
    }
    if (level === 'london') {
      setWardCode(null)
      setAtLondon(true)
    }
    setFrame((n) => n + 1)
  }
  const londonIndex = useMemo(
    () => (all ? all.features.map((f) => ({ code: f.properties.code, name: f.properties.name, borough: f.properties.borough })) : []),
    [all],
  )
  const jump = (name: string, code: string) => {
    setCouncil(name)
    setWardCode(code)
    setHoverCode(null)
    pickedUp.current = true
  }
  const chooseCouncil = (name: string) => {
    setCouncil(name)
    setWardCode(null)
    setHoverCode(null)
    setAtLondon(false)
    setFrame((n) => n + 1)
    pickedUp.current = true
  }
  const councilCounts = useMemo(() => {
    const m = new Map<string, number>()
    for (const f of all?.features ?? []) m.set(f.properties.borough, (m.get(f.properties.borough) ?? 0) + 1)
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([name, n]) => ({ name, wards: n }))
  }, [all])

  if (!token) return <TokenGate reason="missing" />

  const night = light === 'night'
  const gridLine = night ? 'rgba(240, 235, 227, 0.16)' : 'rgba(28, 25, 21, 0.16)'
  const engaged = !atLondon && Boolean(ward || hover || concept !== 'e')
  // Mapbox Standard dims custom layers under the night light preset; unlit (emissive) keeps the
  // exact same colours readable. Lab only: the main map still draws them lit.
  const glow = night && initial.darkfix ? 1 : 0
  const fillGlow = { 'fill-emissive-strength': glow }
  const lineGlow = { 'line-emissive-strength': glow }

  const panelProps: PanelProps = {
    concept,
    council,
    wards,
    ward,
    hover,
    adjacency,
    days,
    night,
    open: initial.open,
    windowId,
    onWindow: setWindowId,
    onSelect: select,
    onHover: setHoverCode,
    london: londonIndex,
    onJump: jump,
    initialQ: initial.q,
    initialChip: initial.chip,
    initialAll: initial.all,
    initialTab: initial.tab,
    tabDesign: tabs,
    badge,
    badgeN: initial.badgeN,
    search,
    trend,
    count,
    expand,
    graph,
    surface,
    was,
    stick,
    chipsel,
    atLondon,
    onNavigate: navigate,
    councils: councilCounts,
    onCouncil: chooseCouncil,
  }

  return (
    <main className="map-shell relative h-dvh w-full overflow-hidden bg-[#0c0e12]">
      {initial.specimen === 'trend' && <TrendSpecimen night={night} />}
      {initial.specimen === 'chipsel' && <ChipSelSpecimen night={night} />}
      {(initial.specimen === 'graph2' || initial.specimen === 'graph2scan' || initial.specimen === 'graph3' || initial.specimen === 'graph3scan' || initial.specimen === 'graph4' || initial.specimen === 'graph4scan') && all && (
        <GraphSpecimen
          night={night}
          boroughs={councils}
          wardsOf={(b) => wardsForBorough(all, b)}
          council={council}
          surface={surface}
          scan={initial.specimen.endsWith('scan')}
          sheet={initial.specimen.startsWith('graph4') ? 'graph4' : initial.specimen.startsWith('graph3') ? 'graph3' : 'graph2'}
        />
      )}
      <div className="absolute inset-0 isolate">
        <MapCanvas
          ref={mapRef}
          mapboxAccessToken={token}
          mapStyle={LONDON_MAP_STYLE}
          config={basemapConfig(light)}
          initialViewState={{ longitude: -0.155, latitude: 51.545, zoom: 12.2, pitch: 0, bearing: 0 }}
          minZoom={9.2}
          maxZoom={18}
          maxBounds={LONDON_MAX_BOUNDS}
          projection="mercator"
          attributionControl
          style={{ width: '100%', height: '100%' }}
          interactiveLayerIds={atLondon ? ['borough-fill'] : ['ward-hit']}
          onLoad={(e) => {
            setReady(true)
            // Lab only: lets the screenshot script project ward centres for click tests.
            Object.assign(window, { __wardsMap: e.target })
          }}
          onMouseMove={(e) => {
            if (atLondon) {
              e.target.getCanvas().style.cursor = e.features?.length ? 'pointer' : ''
              return
            }
            const code = e.features?.[0]?.properties?.code
            setHoverCode(typeof code === 'string' ? code : null)
            e.target.getCanvas().style.cursor = typeof code === 'string' ? 'pointer' : ''
          }}
          onMouseLeave={() => setHoverCode(null)}
          onClick={(e) => {
            if (atLondon) {
              const name = e.features?.[0]?.properties?.name
              if (typeof name === 'string' && councils.includes(name)) chooseCouncil(name)
              return
            }
            const code = e.features?.[0]?.properties?.code
            if (typeof code === 'string') select(code)
          }}
        >
          <Source id="london-boroughs" type="geojson" data="/geo/london-boroughs.geojson">
            <Layer id="borough-fill" type="fill" slot="bottom" paint={{ 'fill-color': 'rgba(28, 25, 21, 0.05)', 'fill-opacity': 1 }} />
            <Layer id="borough-line" type="line" slot="bottom" paint={{ 'line-color': 'rgba(28, 25, 21, 0.28)', 'line-width': 1, 'line-opacity': 0.9 }} />
            {/* No ward: the council exactly as on the main map. With a ward: its outline, faintly. */}
            <Layer
              id="council-fill"
              type="fill"
              slot="bottom"
              filter={['==', ['get', 'name'], ward || atLondon ? '' : council] as never}
              paint={{ 'fill-color': SEL_FILL, 'fill-opacity': 1, ...fillGlow }}
            />
            <Layer
              id="council-line"
              type="line"
              slot="middle"
              filter={['==', ['get', 'name'], atLondon ? '' : council] as never}
              paint={{
                'line-color': ward ? 'rgba(255, 122, 48, 0.42)' : SEL_LINE,
                'line-width': ward ? 1.2 : 1.6,
                'line-opacity': 0.95,
                ...lineGlow,
              }}
            />
          </Source>
          <Source id="london-wards" type="geojson" data="/geo/london-wards.geojson">
            <Layer id="ward-hit" type="fill" slot="bottom" filter={['==', ['get', 'borough'], council] as never} paint={{ 'fill-color': 'rgba(0,0,0,0)' }} />
            <Layer
              id="ward-grid"
              type="line"
              slot="bottom"
              filter={['==', ['get', 'borough'], council] as never}
              paint={{ 'line-color': gridLine, 'line-width': 0.8, 'line-opacity': engaged ? 1 : 0 }}
            />
            <Layer
              id="ward-hover-fill"
              type="fill"
              slot="bottom"
              filter={['==', ['get', 'code'], hover && hover.code !== ward?.code ? hover.code : ''] as never}
              paint={{ 'fill-color': 'rgba(255, 159, 26, 0.08)', ...fillGlow }}
            />
            <Layer
              id="ward-hover-line"
              type="line"
              slot="middle"
              filter={['==', ['get', 'code'], hover && hover.code !== ward?.code ? hover.code : ''] as never}
              paint={{ 'line-color': 'rgba(255, 122, 48, 0.6)', 'line-width': 1.4, 'line-dasharray': [2, 1.5], ...lineGlow }}
            />
            <Layer
              id="ward-highlight-fill"
              type="fill"
              slot="bottom"
              filter={['==', ['get', 'code'], ward?.code ?? ''] as never}
              paint={{ 'fill-color': SEL_FILL, 'fill-opacity': 1, ...fillGlow }}
            />
            <Layer
              id="ward-highlight-line"
              type="line"
              slot="middle"
              filter={['==', ['get', 'code'], ward?.code ?? ''] as never}
              paint={{ 'line-color': SEL_LINE, 'line-width': 1.6, 'line-opacity': 0.95, ...lineGlow }}
            />
          </Source>
        </MapCanvas>
      </div>
      <div className="vignette pointer-events-none absolute inset-0 z-10" />

      {/* Lab chrome: a compact pill by default, so the map stays visible. */}
      <div className="pointer-events-none absolute top-3 left-[24.5rem] right-4 z-30 flex justify-center md:top-4">
        <div
          className={cn('map-ui pointer-events-auto max-w-full text-ink', controlsOpen && 'w-full')}
          data-lab-switcher
          data-lab-controls={controlsOpen ? 'open' : 'closed'}
        >
          <div className="rounded-[10px] border border-glass bg-paper/95 shadow-panel">
            <div className="flex max-w-full flex-wrap items-center gap-1.5 p-1.5">
            <button
              type="button"
              data-lab-controls-toggle
              aria-expanded={controlsOpen}
              aria-controls="lab-controls-panel"
              title={controlsOpen ? 'Hide lab controls (Esc)' : 'Show lab controls'}
              onClick={() => setControlsOpen((o) => !o)}
              className="flex h-8 items-center gap-2 rounded-[7px] px-2.5 text-[13px] hover:bg-ink/6"
            >
              <span className="font-medium">Lab controls</span>
              <ChevronDown className={cn('size-3.5 shrink-0 opacity-70 transition-transform duration-300 motion-reduce:transition-none', controlsOpen && 'rotate-180')} />
              <span className="min-w-0 truncate text-[11.5px] font-medium tracking-[0.08em] text-mist uppercase">
                {controlsSummary(concept, graph, was, surface, stick, chipsel)}
              </span>
            </button>
            <span className="mx-0.5 h-5 w-px bg-ink/12" />
          <select
            aria-label="Council"
            value={council}
            onChange={(e) => chooseCouncil(e.target.value)}
            className="h-8 rounded-[7px] border border-ink/12 bg-paper px-2 text-[13px]"
          >
            {councils.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setLight(night ? 'day' : 'night')}
            className="h-8 rounded-[7px] px-2.5 text-[13px] hover:bg-ink/6"
          >
            {night ? 'Light' : 'Dark'}
          </button>
            {controlsOpen && (
              <span className="ml-auto hidden pr-1 text-[10.5px] tracking-wide text-mist/80 sm:inline">Esc to close</span>
            )}
            </div>
            <LabControlsFold open={controlsOpen} id="lab-controls-panel" cap>
              <div className="flex flex-col px-1.5 pb-1.5">
              <div className="flex flex-wrap items-center gap-1.5 border-t border-ink/8 pt-1.5">
          <span className="px-2 text-[11px] font-medium tracking-[0.16em] text-mist uppercase">Wards lab</span>
          {CONCEPTS.map((c) => (
            <button
              key={c.id}
              type="button"
              data-concept={c.id}
              aria-pressed={concept === c.id}
              title={c.short}
              onClick={() => {
                setConcept(c.id)
                setAtLondon(false)
              }}
              className={cn(
                'h-8 rounded-[7px] px-2.5 text-[13px] whitespace-nowrap transition-colors',
                concept === c.id ? 'bg-ink font-semibold text-paper' : 'hover:bg-ink/6',
              )}
            >
              <span className="mr-1 uppercase opacity-60">{c.id}</span>
              {c.name}
            </button>
          ))}
              </div>
          <div className="flex basis-full flex-wrap items-center gap-1.5 border-t border-ink/8 pt-1.5" data-variant-row>
            <span className="px-2 text-[11px] font-medium tracking-[0.16em] text-mist uppercase">A variants</span>
            {VARIANTS.map((v) => (
              <button
                key={v.id}
                type="button"
                data-concept={v.id}
                aria-pressed={concept === v.id}
                title={v.short}
                onClick={() => {
                  setConcept(v.id)
                  setAtLondon(false)
                }}
                className={cn(
                  'h-7 rounded-[7px] px-2 text-[12.5px] whitespace-nowrap transition-colors',
                  concept === v.id ? 'bg-ink font-semibold text-paper' : 'hover:bg-ink/6',
                )}
              >
                <span className="mr-1 uppercase opacity-60">{v.id}</span>
                {v.name}
              </button>
            ))}
          </div>
              {concept === 'a7' && (
                <div className="flex basis-full flex-col" data-a7-bits>
                  <button
                    type="button"
                    data-a7-bits-toggle
                    aria-expanded={a7BitsOpen}
                    aria-controls="lab-a7-bits"
                    onClick={() => setA7BitsOpen((o) => !o)}
                    className="flex h-7 items-center gap-1.5 self-start rounded-[7px] px-2 text-[11px] font-medium tracking-[0.16em] text-mist uppercase hover:bg-ink/6"
                  >
                    A7 components
                    <ChevronDown className={cn('size-3 opacity-70 transition-transform duration-300 motion-reduce:transition-none', a7BitsOpen && 'rotate-180')} />
                  </button>
                  <LabControlsFold open={a7BitsOpen} id="lab-a7-bits">
                    <div className="flex flex-col">
          {concept === 'a7' && (
            <div className="flex basis-full flex-wrap items-center gap-1.5 border-t border-ink/8 pt-1.5" data-tabs-row>
              <span className="px-2 text-[11px] font-medium tracking-[0.16em] text-mist uppercase">A7 tabs</span>
              {TAB_DESIGNS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  data-tabs-design={t.id}
                  aria-pressed={tabs === t.id}
                  title={t.short}
                  onClick={() => setTabs(t.id)}
                  className={cn('h-7 rounded-[7px] px-2 text-[12.5px] whitespace-nowrap transition-colors', tabs === t.id ? 'bg-ink font-semibold text-paper' : 'hover:bg-ink/6')}
                >
                  <span className="mr-1 uppercase opacity-60">{t.id}</span>
                  {t.name}
                </button>
              ))}
            </div>
          )}
          {concept === 'a7' && tabs === 't5' && (
            <div className="flex basis-full flex-wrap items-center gap-1.5 border-t border-ink/8 pt-1.5" data-badge-row>
              <span className="px-2 text-[11px] font-medium tracking-[0.16em] text-mist uppercase">T5 badge</span>
              {BADGES.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  data-badge-design={x.id}
                  aria-pressed={badge === x.id}
                  title={x.short}
                  onClick={() => setBadge(x.id)}
                  className={cn('h-7 rounded-[7px] px-2 text-[12.5px] whitespace-nowrap transition-colors', badge === x.id ? 'bg-ink font-semibold text-paper' : 'hover:bg-ink/6')}
                >
                  <span className="mr-1 uppercase opacity-60">{x.id}</span>
                  {x.name}
                </button>
              ))}
            </div>
          )}
          {concept === 'a7' && (
            <div className="flex basis-full flex-wrap items-center gap-1.5 border-t border-ink/8 pt-1.5" data-search-row>
              <span className="px-2 text-[11px] font-medium tracking-[0.16em] text-mist uppercase">A7 search</span>
              {SEARCH_DESIGNS.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  data-search-design={x.id}
                  aria-pressed={search === x.id}
                  title={x.short}
                  onClick={() => setSearch(x.id)}
                  className={cn('h-7 rounded-[7px] px-2 text-[12.5px] whitespace-nowrap transition-colors', search === x.id ? 'bg-ink font-semibold text-paper' : 'hover:bg-ink/6')}
                >
                  <span className="mr-1 uppercase opacity-60">{x.id}</span>
                  {x.name}
                </button>
              ))}
            </div>
          )}
          {concept === 'a7' && (
            <div className="flex basis-full flex-wrap items-center gap-1.5 border-t border-ink/8 pt-1.5" data-trend-row>
              <span className="px-2 text-[11px] font-medium tracking-[0.16em] text-mist uppercase">A7 trend</span>
              {TREND_DESIGNS.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  data-trend-switch={x.id}
                  aria-pressed={trend === x.id}
                  title={x.short}
                  onClick={() => setTrend(x.id)}
                  className={cn('h-7 rounded-[7px] px-2 text-[12.5px] whitespace-nowrap transition-colors', trend === x.id ? 'bg-ink font-semibold text-paper' : 'hover:bg-ink/6')}
                >
                  <span className="mr-1 uppercase opacity-60">{x.id}</span>
                  {x.name}
                </button>
              ))}
            </div>
          )}
          {concept === 'a7' && (
            <div className="flex basis-full flex-wrap items-center gap-1.5 border-t border-ink/8 pt-1.5" data-count-row>
              <span className="px-2 text-[11px] font-medium tracking-[0.16em] text-mist uppercase">A7 count</span>
              {COUNT_DESIGNS.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  data-count-switch={x.id}
                  aria-pressed={count === x.id}
                  title={x.short}
                  onClick={() => setCount(x.id)}
                  className={cn('h-7 rounded-[7px] px-2 text-[12.5px] whitespace-nowrap transition-colors', count === x.id ? 'bg-ink font-semibold text-paper' : 'hover:bg-ink/6')}
                >
                  <span className="mr-1 uppercase opacity-60">{x.id}</span>
                  {x.name}
                </button>
              ))}
            </div>
          )}
          {concept === 'a7' && (
            <div className="flex basis-full flex-wrap items-center gap-1.5 border-t border-ink/8 pt-1.5" data-expand-row>
              <span className="px-2 text-[11px] font-medium tracking-[0.16em] text-mist uppercase">A7 expand</span>
              {EXPAND_DESIGNS.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  data-expand-switch={x.id}
                  aria-pressed={expand === x.id}
                  title={x.short}
                  onClick={() => setExpand(x.id)}
                  className={cn('h-7 rounded-[7px] px-2 text-[12.5px] whitespace-nowrap transition-colors', expand === x.id ? 'bg-ink font-semibold text-paper' : 'hover:bg-ink/6')}
                >
                  <span className="mr-1 uppercase opacity-60">{x.id}</span>
                  {x.name}
                </button>
              ))}
            </div>
          )}
          {concept === 'a7' && (
            <div className="flex basis-full flex-wrap items-center gap-1.5 border-t border-ink/8 pt-1.5" data-graph-row>
              <span className="px-2 text-[11px] font-medium tracking-[0.16em] text-mist uppercase">A7 graph</span>
              {GRAPH_DESIGNS.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  data-graph-switch={x.id}
                  aria-pressed={graph === x.id}
                  title={x.short}
                  onClick={() => setGraph(x.id)}
                  className={cn('h-7 rounded-[7px] px-2 text-[12.5px] whitespace-nowrap transition-colors', graph === x.id ? 'bg-ink font-semibold text-paper' : 'hover:bg-ink/6')}
                >
                  <span className="mr-1 uppercase opacity-60">{x.id}</span>
                  {x.name}
                </button>
              ))}
            </div>
          )}
          {concept === 'a7' && (
            <div className="flex basis-full flex-wrap items-center gap-1.5 border-t border-ink/8 pt-1.5" data-story-row>
              <span className="px-2 text-[11px] font-medium tracking-[0.16em] text-mist uppercase">A7 story</span>
              {NARRATIVE_DESIGNS.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  data-graph-switch={x.id}
                  aria-pressed={graph === x.id}
                  title={x.short}
                  onClick={() => setGraph(x.id)}
                  className={cn('h-7 rounded-[7px] px-2 text-[12.5px] whitespace-nowrap transition-colors', graph === x.id ? 'bg-ink font-semibold text-paper' : 'hover:bg-ink/6')}
                >
                  <span className="mr-1 uppercase opacity-60">{x.id}</span>
                  {x.name}
                </button>
              ))}
            </div>
          )}
          {concept === 'a7' && (
            <div className="flex basis-full flex-wrap items-center gap-1.5 border-t border-ink/8 pt-1.5" data-overlay-row>
              <span className="px-2 text-[11px] font-medium tracking-[0.16em] text-mist uppercase">A7 overlay</span>
              {OVERLAY_DESIGNS.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  data-graph-switch={x.id}
                  aria-pressed={graph === x.id}
                  title={x.short}
                  onClick={() => setGraph(x.id)}
                  className={cn('h-7 rounded-[7px] px-2 text-[12.5px] whitespace-nowrap transition-colors', graph === x.id ? 'bg-ink font-semibold text-paper' : 'hover:bg-ink/6')}
                >
                  <span className="mr-1 uppercase opacity-60">{x.id}</span>
                  {x.name}
                </button>
              ))}
            </div>
          )}
          {concept === 'a7' && (
            <div className="flex basis-full flex-wrap items-center gap-1.5 border-t border-ink/8 pt-1.5" data-was-row>
              <span className="px-2 text-[11px] font-medium tracking-[0.16em] text-mist uppercase">A7 was</span>
              {WAS_DESIGNS.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  data-was-switch={x.id}
                  aria-pressed={was === x.id}
                  title={x.short}
                  onClick={() => setWas(x.id)}
                  className={cn('h-7 rounded-[7px] px-2 text-[12.5px] whitespace-nowrap transition-colors', was === x.id ? 'bg-ink font-semibold text-paper' : 'hover:bg-ink/6')}
                >
                  <span className="mr-1 uppercase opacity-60">{x.id}</span>
                  {x.name}
                </button>
              ))}
            </div>
          )}
          {concept === 'a7' && (
            <div className="flex basis-full flex-wrap items-center gap-1.5 border-t border-ink/8 pt-1.5" data-surface-row>
              <span className="px-2 text-[11px] font-medium tracking-[0.16em] text-mist uppercase">A7 surface</span>
              {SURFACE_DESIGNS.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  data-surface-switch={x.id}
                  aria-pressed={surface === x.id}
                  title={x.short}
                  onClick={() => setSurface(x.id)}
                  className={cn('h-7 rounded-[7px] px-2 text-[12.5px] whitespace-nowrap transition-colors', surface === x.id ? 'bg-ink font-semibold text-paper' : 'hover:bg-ink/6')}
                >
                  <span className="mr-1 uppercase opacity-60">{x.id}</span>
                  {x.name}
                </button>
              ))}
            </div>
          )}
          {concept === 'a7' && (
            <div className="flex basis-full flex-wrap items-center gap-1.5 border-t border-ink/8 pt-1.5" data-stick-row>
              <span className="px-2 text-[11px] font-medium tracking-[0.16em] text-mist uppercase">A7 list</span>
              {STICK_DESIGNS.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  data-stick-switch={x.id}
                  aria-pressed={stick === x.id}
                  title={x.short}
                  onClick={() => setStick(x.id)}
                  className={cn('h-7 rounded-[7px] px-2 text-[12.5px] whitespace-nowrap transition-colors', stick === x.id ? 'bg-ink font-semibold text-paper' : 'hover:bg-ink/6')}
                >
                  <span className="mr-1 uppercase opacity-60">{x.id}</span>
                  {x.name}
                </button>
              ))}
            </div>
          )}
          {concept === 'a7' && (
            <div className="flex basis-full flex-wrap items-center gap-1.5 border-t border-ink/8 pt-1.5" data-chipsel-row>
              <span className="px-2 text-[11px] font-medium tracking-[0.16em] text-mist uppercase">A7 chip</span>
              {CHIPSEL_DESIGNS.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  data-chipsel-switch={x.id}
                  aria-pressed={chipsel === x.id}
                  title={x.note}
                  onClick={() => setChipsel(x.id)}
                  className={cn('h-7 rounded-[7px] px-2 text-[12.5px] whitespace-nowrap transition-colors', chipsel === x.id ? 'bg-ink font-semibold text-paper' : 'hover:bg-ink/6')}
                >
                  <span className="mr-1 uppercase opacity-60">{x.id}</span>
                  {x.name}
                </button>
              ))}
            </div>
          )}
                    </div>
                  </LabControlsFold>
                </div>
              )}
              </div>
            </LabControlsFold>
          </div>
        </div>
      </div>

      <div className="pointer-events-none absolute inset-y-0 left-0 z-20 flex w-[22.75rem] flex-col p-4">
        <div className="map-ui pointer-events-auto h-full min-h-0">
          {failed ? (
            <PanelShell eyebrow="Place report" title={council} subtitle="Ward boundaries failed to load">
              <p className="text-sm text-mist">Reload to try again.</p>
            </PanelShell>
          ) : (
            <ConceptPanel {...panelProps} />
          )}
        </div>
      </div>

      <p className="pointer-events-none absolute right-4 bottom-8 z-20 max-w-[26rem] rounded-[8px] bg-paper/90 px-2.5 py-1.5 text-right text-[11px] leading-snug text-mist shadow-panel">
        Ward boundaries: ONS, Wards (December 2025) BGC · OGL v3.0 · contains OS data © Crown copyright 2025.
        Issue counts and health scores are simulated.
      </p>
    </main>
  )
}

/* ---------------------------------------------------------------- panel ---- */

interface PanelProps {
  concept: ConceptId
  council: string
  wards: Ward[]
  ward: Ward | null
  hover: Ward | null
  adjacency: Map<string, string[]>
  days: number
  night: boolean
  open: boolean
  windowId: TimeWindowId
  onWindow: (id: TimeWindowId) => void
  onSelect: (code: string | null) => void
  onHover: (code: string | null) => void
  london: { code: string; name: string; borough: string }[]
  onJump: (council: string, code: string) => void
  initialQ: string
  initialChip: string
  initialAll: boolean
  initialTab: 'overview' | 'wards'
  tabDesign: TabDesignId
  badge: BadgeId
  badgeN: number | null
  search: SearchId
  trend: TrendDesignId
  count: CountId
  expand: ExpandId
  graph: AnyGraphId
  surface: SurfaceId
  was: WasId
  /** Lab-only: how the scrolling list meets the search header. */
  stick: StickId
  /** Lab-only: selected-state treatment of the n2 count+trend chip. */
  chipsel: ChipSelId
  /** Map is at the Greater London level (A7 breadcrumb). */
  atLondon: boolean
  onNavigate: (level: 'ward' | 'council' | 'london') => void
  councils: { name: string; wards: number }[]
  onCouncil: (name: string) => void
}

function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('text-[11px] font-medium tracking-[0.16em] text-mist uppercase', className)}>{children}</p>
}

function PanelShell({
  eyebrow,
  title,
  subtitle,
  above,
  aside,
  afterTitle,
  children,
  time,
  noAside,
  scrollerRef,
  edge,
  well,
  wellScrolled,
  night,
}: {
  eyebrow: ReactNode
  title: ReactNode
  subtitle: ReactNode
  above?: ReactNode
  aside?: ReactNode
  afterTitle?: ReactNode
  children: ReactNode
  time?: ReactNode
  /** Drop the chevron beside the title so it gets the full width (A7). */
  noAside?: boolean
  /** Lab stick: observe this scroller and (optionally) render an edge fade over it. */
  scrollerRef?: RefObject<HTMLDivElement | null>
  edge?: ReactNode
  well?: boolean
  wellScrolled?: boolean
  night?: boolean
}) {
  const scroller = (
    <div
      ref={scrollerRef}
      className={cn(
        'panel-scroll flex min-h-0 flex-1 flex-col overflow-y-auto',
        well
          ? cn(
              'mx-3 mb-3 rounded-[10px] rounded-t-[12px] bg-ink/[0.06] px-3 pt-2 pb-3 transition-[box-shadow] duration-300 motion-reduce:transition-none',
              wellScrolled && (night ? 'shadow-[inset_0_10px_12px_-8px_rgb(0_0_0/0.55)]' : 'shadow-[inset_0_10px_12px_-8px_rgb(28_25_21/0.22)]'),
            )
          : scrollerRef
            ? 'px-4 pb-4'
            : 'px-4 pt-3 pb-4',
      )}
      data-stick-well={well ? (wellScrolled ? 'scrolled' : 'top') : undefined}
    >
      {scrollerRef && <div data-stick-sentinel className="h-px w-full shrink-0" aria-hidden />}
      {scrollerRef && !well && <div className="h-3 shrink-0" aria-hidden />}
      {children}
    </div>
  )
  return (
    <section
      data-panel-shell
      className="flex h-full min-h-0 flex-col overflow-hidden rounded-[10px] border border-glass bg-paper/92 text-ink shadow-panel backdrop-blur-xl"
      aria-label="Place report"
      data-wards-panel
    >
      {above}
      <header className="flex items-start gap-3 px-4 pt-4">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-medium tracking-[0.16em] text-mist uppercase">{eyebrow}</div>
          <h2 className="mt-1 font-serif text-[1.45rem] leading-[1.12] tracking-tight text-balance">{title}</h2>
          <div className="mt-1 text-sm leading-snug text-mist">{subtitle}</div>
        </div>
        {noAside ? null : aside ?? (
          <span className="grid size-9 place-items-center text-ink/70" aria-hidden>
            <ChevronRight className="size-4" />
          </span>
        )}
      </header>
      {afterTitle}
      {time}
      {edge || well || scrollerRef ? (
        <div className="relative flex min-h-0 flex-1 flex-col">
          {scroller}
          {edge}
        </div>
      ) : (
        scroller
      )}
    </section>
  )
}

function ConceptPanel(props: PanelProps) {
  switch (props.concept) {
    case 'a':
      return <ConceptTab {...props} />
    case 'b':
      return <ConceptBreadcrumb {...props} />
    case 'c':
      return <ConceptMap {...props} />
    case 'd':
      return <ConceptCards {...props} />
    case 'e':
      return <ConceptDrill {...props} />
    case 'a1':
      return <VariantA1 {...props} />
    case 'a2':
      return <VariantA2 {...props} />
    case 'a3':
      return <VariantA3 {...props} />
    case 'a4':
      return <VariantA4 {...props} />
    case 'a5':
      return <VariantA5 {...props} />
    case 'a6':
      return <VariantA6 {...props} />
    case 'a7':
      return <VariantA7 {...props} />
  }
}

const Time = ({ value, onChange }: { value: TimeWindowId; onChange: (id: TimeWindowId) => void }) => (
  <div className="mt-3 px-4">
    <TimeWindowControl value={value} onChange={onChange} />
  </div>
)

/** Lab bands: 80+ good, 70–79 fair, under 70 needs attention (simulated scores). */
function healthWord(h: number) {
  return h >= 80 ? 'Good' : h >= 70 ? 'Fair' : 'Needs attention'
}

function HealthPip({ health, night, className }: { health: number; night: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 tabular-nums', className)} title={`Health ${health} · ${healthWord(health)}`}>
      <span className="size-2 rounded-full" style={{ background: healthFill(health, night) }} />
      {health}
    </span>
  )
}

function Trend({ value }: { value: number }) {
  const up = value > 0
  const Icon = up ? ArrowUpRight : ArrowDownRight
  return (
    <span className={cn('inline-flex items-center gap-0.5 tabular-nums', up ? 'text-[#c2541f]' : 'text-sea')}>
      <Icon className="size-3" />
      {Math.abs(value)}%
    </span>
  )
}

/** Shared ward list row: hover previews the outline on the map, click selects. */
function WardRow({
  w,
  p,
  rank,
}: {
  w: Ward
  p: PanelProps
  rank?: number
}) {
  const selected = p.ward?.code === w.code
  return (
    <button
      type="button"
      data-ward={w.code}
      onClick={() => p.onSelect(selected ? null : w.code)}
      onMouseEnter={() => p.onHover(w.code)}
      onMouseLeave={() => p.onHover(null)}
      onFocus={() => p.onHover(w.code)}
      onBlur={() => p.onHover(null)}
      className={cn(
        'flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left transition-colors',
        selected ? 'bg-[rgba(255,159,26,0.16)] ring-1 ring-[rgba(255,122,48,0.55)]' : p.hover?.code === w.code ? 'bg-ink/6' : 'hover:bg-ink/5',
      )}
    >
      {rank !== undefined && <span className="w-4 text-right text-[11px] text-mist tabular-nums">{rank}</span>}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] leading-tight">{w.name}</span>
        <span className="mt-0.5 block truncate text-[11.5px] text-mist">
          {CATEGORIES[w.stats.top].label} most reported
        </span>
      </span>
      <span className="text-right text-[12px] leading-tight">
        <span className="block font-medium tabular-nums">{fmt(reportsFor(w.stats, p.days))}</span>
        <span className="block text-[11px]"><Trend value={w.stats.trend} /></span>
      </span>
      <HealthPip health={w.stats.health} night={p.night} className="w-9 justify-end text-[12px] text-ink/80" />
    </button>
  )
}

/** The expert part of today's panel, as a compact static stand-in for context. */
function ExpertStub({ place, council }: { place: string; council: string }) {
  const persona = personaForBorough(council)
  const team = [
    { n: persona.avatar.name, t: 'Lead', src: personaPortrait(persona) },
    { n: 'Daniel', t: 'Council', src: '/experts/team/council.jpg' },
    { n: 'Desmond', t: 'Safety', src: '/experts/team/safety.jpg' },
    { n: 'Priya', t: 'Transport', src: '/experts/team/transport.jpg' },
  ]
  return (
    <div className="mt-4 flex flex-col gap-3" data-expert-stub>
      <div className="flex items-center gap-3 rounded-[10px] bg-[#16171a] px-3 py-3 text-[#f0ebe3]">
        <img src={personaPortrait(persona)} alt="" className="size-11 rounded-full object-cover ring-2 ring-white/70" />
        <div className="min-w-0">
          <p className="text-[13px] font-medium">{persona.avatar.name}</p>
          <p className="text-[10.5px] tracking-[0.14em] text-white/55 uppercase">Lead expert · for {place}</p>
        </div>
        <span className="ml-auto text-[11px] text-white/55">Tap to talk</span>
      </div>
      <div className="flex justify-between px-1">
        {team.map((m) => (
          <span key={m.n} className="flex flex-col items-center text-center">
            <img src={m.src} alt="" className="size-10 rounded-full object-cover ring-1 ring-ink/15" />
            <span className="mt-1 text-[11px] font-medium">{m.n}</span>
            <span className="text-[10px] text-mist">{m.t}</span>
          </span>
        ))}
      </div>
      <div className="rounded-[10px] border border-ink/8 bg-paper-2/60 px-3 py-2.5">
        <Eyebrow>Begin with</Eyebrow>
        {[`Tell me about ${place}`, `What has changed in ${place}?`, `Is ${place} improving?`].map((q) => (
          <p key={q} className="mt-1.5 flex items-center justify-between text-[13.5px]">
            {q} <ChevronRight className="size-3.5 text-mist" />
          </p>
        ))}
      </div>
    </div>
  )
}

function SearchBox({ value, onChange, placeholder, className }: { value: string; onChange: (v: string) => void; placeholder: string; className?: string }) {
  return (
    <label className={cn("flex h-9 items-center gap-2 rounded-[8px] border border-ink/10 bg-paper px-2.5 text-[13.5px]", className)}>
      <Search className="size-3.5 text-mist" />
      <input
        data-ward-search
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-mist"
      />
      {value && (
        <button type="button" aria-label="Clear" onClick={() => onChange('')}>
          <X className="size-3.5 text-mist" />
        </button>
      )}
    </label>
  )
}

type SortId = 'reports' | 'health' | 'az'
function sorted(wards: Ward[], by: SortId) {
  const list = [...wards]
  if (by === 'reports') list.sort((a, b) => b.stats.reports6m - a.stats.reports6m)
  else if (by === 'health') list.sort((a, b) => a.stats.health - b.stats.health)
  else list.sort((a, b) => a.name.localeCompare(b.name))
  return list
}

function Segmented<T extends string>({ value, options, onChange, className }: { value: T; options: { id: T; label: ReactNode }[]; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={cn('flex rounded-[9px] bg-ink/6 p-0.5', className)} role="tablist">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="tab"
          aria-selected={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            'h-8 flex-1 rounded-[7px] text-[13px] transition-colors',
            value === o.id ? 'bg-paper font-semibold text-ink shadow-[0_1px_3px_rgb(0_0_0/0.12)]' : 'text-ink/70 hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------- concept A ---- */
function ConceptTab(p: PanelProps) {
  const [tab, setTab] = useState<'overview' | 'wards'>('wards')
  const [q, setQ] = useState('')
  const [by, setBy] = useState<SortId>('reports')
  const list = sorted(p.wards, by).filter((w) => w.name.toLowerCase().includes(q.toLowerCase()))
  const total = p.wards.reduce((n, w) => n + reportsFor(w.stats, p.days), 0)
  return (
    <PanelShell
      eyebrow="Place report"
      title={p.council}
      subtitle={p.ward ? <>Ward: <span className="text-ink">{p.ward.name}</span> · {p.council} · London</> : `${p.council} · London · United Kingdom`}
      afterTitle={
        <div className="mt-3 px-4">
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { id: 'overview', label: 'Overview' },
              { id: 'wards', label: <>Wards <span className="ml-1 rounded-full bg-ink/8 px-1.5 text-[11px] tabular-nums">{p.wards.length}</span></> },
            ]}
          />
        </div>
      }
      time={<Time value={p.windowId} onChange={p.onWindow} />}
    >
      {tab === 'overview' ? (
        <ExpertStub place={p.ward?.name ?? p.council} council={p.council} />
      ) : (
        <>
          {p.ward && (
            <div className="mb-3 rounded-[10px] border border-[rgba(255,122,48,0.45)] bg-[rgba(255,159,26,0.10)] px-3 py-2.5" data-selected-card>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <Eyebrow>Selected ward</Eyebrow>
                  <p className="mt-0.5 font-serif text-[1.1rem] leading-tight">{p.ward.name}</p>
                </div>
                <button type="button" aria-label="Clear ward" onClick={() => p.onSelect(null)} className="grid size-7 place-items-center rounded-full hover:bg-ink/6">
                  <X className="size-3.5" />
                </button>
              </div>
              <p className="mt-1.5 text-[12.5px] text-ink/80">
                {fmt(reportsFor(p.ward.stats, p.days))} reports · health {p.ward.stats.health} ({healthWord(p.ward.stats.health).toLowerCase()}) · {CATEGORIES[p.ward.stats.top].label.toLowerCase()} leads
              </p>
              <button type="button" onClick={() => setTab('overview')} className="mt-2 text-[12.5px] font-medium text-sea hover:underline">
                Open {p.ward.name} report →
              </button>
            </div>
          )}
          <SearchBox value={q} onChange={setQ} placeholder={`Search ${p.wards.length} wards in ${p.council}`} />
          <div className="mt-2 flex items-center justify-between text-[11.5px] text-mist">
            <span>{fmt(total)} reports across {p.council}</span>
            <span className="flex gap-1">
              {(['reports', 'health', 'az'] as SortId[]).map((s) => (
                <button key={s} type="button" onClick={() => setBy(s)} className={cn('rounded-full px-2 py-0.5', by === s ? 'bg-ink text-paper' : 'hover:bg-ink/6')}>
                  {s === 'reports' ? 'Most reports' : s === 'health' ? 'Health' : 'A–Z'}
                </button>
              ))}
            </span>
          </div>
          <div className="mt-1.5 -mx-1 flex flex-col gap-0.5" data-ward-list>
            {list.map((w, i) => (
              <WardRow key={w.code} w={w} p={p} rank={by === 'az' ? undefined : i + 1} />
            ))}
          </div>
        </>
      )}
    </PanelShell>
  )
}

/* ------------------------------------------------------------- concept B ---- */
function ConceptBreadcrumb(p: PanelProps) {
  const [open, setOpen] = useState(p.open)
  const [q, setQ] = useState('')
  const list = sorted(p.wards, 'az').filter((w) => w.name.toLowerCase().includes(q.toLowerCase()))
  const groups = new Map<string, Ward[]>()
  for (const w of list) {
    const k = w.name[0]!.toUpperCase()
    groups.set(k, [...(groups.get(k) ?? []), w])
  }
  const index = p.ward ? p.wards.findIndex((w) => w.code === p.ward!.code) : -1
  const crumb = (
    <span className="relative flex flex-wrap items-center gap-1 normal-case tracking-normal">
      <span className="text-[12px] text-mist">London</span>
      <ChevronRight className="size-3 text-mist/70" />
      <button type="button" onClick={() => p.onSelect(null)} className={cn('text-[12px] hover:underline', p.ward ? 'text-sea' : 'font-medium text-ink')}>
        {p.council}
      </button>
      <ChevronRight className="size-3 text-mist/70" />
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        data-ward-picker
        className="inline-flex h-6 items-center gap-1 rounded-full border border-ink/12 bg-paper px-2 text-[12px] font-medium text-ink hover:bg-elevated"
      >
        {p.ward?.name ?? `All ${p.wards.length} wards`}
        <ChevronDown className="size-3" />
      </button>
    </span>
  )
  return (
    <PanelShell
      eyebrow={crumb}
      title={p.ward?.name ?? p.council}
      subtitle={p.ward ? `Ward ${index + 1} of ${p.wards.length} in ${p.council}` : `${p.council} · London · United Kingdom`}
      afterTitle={
        open ? (
          <div className="relative z-10 mx-4 mt-2 rounded-[10px] border border-ink/10 bg-paper p-2 shadow-panel" data-ward-popover>
            <SearchBox value={q} onChange={setQ} placeholder="Find a ward" />
            <div className="panel-scroll mt-1.5 max-h-[19rem] overflow-y-auto">
              <button
                type="button"
                onClick={() => {
                  p.onSelect(null)
                  setOpen(false)
                }}
                className="flex w-full items-center justify-between rounded-[7px] px-2 py-1.5 text-left text-[13.5px] hover:bg-ink/5"
              >
                All of {p.council} {!p.ward && <Check className="size-3.5 text-sea" />}
              </button>
              {[...groups.entries()].map(([k, ws]) => (
                <div key={k}>
                  <p className="px-2 pt-1.5 text-[10.5px] font-medium tracking-[0.14em] text-mist">{k}</p>
                  {ws.map((w) => (
                    <button
                      key={w.code}
                      type="button"
                      data-ward={w.code}
                      onMouseEnter={() => p.onHover(w.code)}
                      onMouseLeave={() => p.onHover(null)}
                      onClick={() => {
                        p.onSelect(w.code)
                        setOpen(false)
                      }}
                      className={cn('flex w-full items-center gap-2 rounded-[7px] px-2 py-1.5 text-left text-[13.5px]', p.ward?.code === w.code ? 'bg-[rgba(255,159,26,0.16)]' : 'hover:bg-ink/5')}
                    >
                      <span className="flex-1 truncate">{w.name}</span>
                      <span className="text-[11.5px] text-mist tabular-nums">{fmt(reportsFor(w.stats, p.days))}</span>
                      <HealthPip health={w.stats.health} night={p.night} className="w-8 justify-end text-[11.5px] text-ink/70" />
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        ) : null
      }
      aside={
        p.ward ? (
          <span className="flex gap-0.5">
            <button type="button" aria-label="Previous ward" onClick={() => p.onSelect(p.wards[(index - 1 + p.wards.length) % p.wards.length]!.code)} className="grid size-8 place-items-center rounded-full hover:bg-ink/6">
              <ChevronLeft className="size-4" />
            </button>
            <button type="button" aria-label="Next ward" onClick={() => p.onSelect(p.wards[(index + 1) % p.wards.length]!.code)} className="grid size-8 place-items-center rounded-full hover:bg-ink/6">
              <ChevronRight className="size-4" />
            </button>
          </span>
        ) : undefined
      }
      time={<Time value={p.windowId} onChange={p.onWindow} />}
    >
      {p.ward && <StatStrip w={p.ward} p={p} />}
      <ExpertStub place={p.ward?.name ?? p.council} council={p.council} />
    </PanelShell>
  )
}

function StatStrip({ w, p }: { w: Ward; p: PanelProps }) {
  const avg = p.wards.reduce((n, x) => n + x.stats.health, 0) / Math.max(1, p.wards.length)
  const diff = Math.round(w.stats.health - avg)
  return (
    <div className="grid grid-cols-3 gap-2" data-stat-strip>
      {[
        { k: 'Reports', v: fmt(reportsFor(w.stats, p.days)), s: <Trend value={w.stats.trend} /> },
        { k: 'Health', v: String(w.stats.health), s: <span className="text-mist">{healthWord(w.stats.health)}</span> },
        { k: `vs ${p.council}`, v: `${diff > 0 ? '+' : ''}${diff}`, s: <span className="text-mist">health pts</span> },
      ].map((c) => (
        <div key={c.k} className="rounded-[9px] border border-ink/8 bg-paper-2/60 px-2.5 py-2">
          <p className="truncate text-[10.5px] tracking-[0.12em] text-mist uppercase">{c.k}</p>
          <p className="mt-0.5 font-serif text-[1.15rem] leading-none tabular-nums">{c.v}</p>
          <p className="mt-1 text-[11px]">{c.s}</p>
        </div>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------- concept C ---- */
function ConceptMap(p: PanelProps) {
  const W = 300, H = 210
  const { paths, project } = useMemo(() => svgPaths(p.wards, W, H, 6), [p.wards])
  const focus = p.hover ?? p.ward
  const top = sorted(p.wards, 'reports').slice(0, 3)
  return (
    <PanelShell
      eyebrow="Place report"
      title={p.ward ? <>{p.ward.name}<span className="ml-1.5 font-sans text-[13px] tracking-normal text-mist">ward</span></> : p.council}
      subtitle={p.ward ? <><button type="button" className="text-sea hover:underline" onClick={() => p.onSelect(null)}>{p.council}</button> · London · United Kingdom</> : `${p.council} · London · United Kingdom`}
      time={<Time value={p.windowId} onChange={p.onWindow} />}
    >
      <div className="rounded-[10px] border border-ink/8 bg-paper-2/60 p-2.5" data-ward-thumb>
        <div className="flex items-center justify-between">
          <Eyebrow>Wards in {p.council}</Eyebrow>
          <span className="text-[11px] text-mist">{p.wards.length} wards · health</span>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 block h-auto w-full" role="img" aria-label={`Ward health map of ${p.council}`}>
          {p.wards.map((w) => (
            <path
              key={w.code}
              d={paths.get(w.code)}
              data-ward={w.code}
              fill={healthFill(w.stats.health, p.night)}
              stroke={p.night ? 'rgb(20 23 29)' : 'rgb(255 255 255)'}
              strokeWidth={1}
              strokeLinejoin="round"
              className="cursor-pointer"
              style={{ opacity: focus && focus.code !== w.code ? 0.55 : 1, transition: 'opacity 140ms' }}
              onMouseEnter={() => p.onHover(w.code)}
              onMouseLeave={() => p.onHover(null)}
              onClick={() => p.onSelect(p.ward?.code === w.code ? null : w.code)}
            >
              <title>{w.name}</title>
            </path>
          ))}
          {p.ward && (
            <path d={paths.get(p.ward.code)} fill="none" stroke="rgb(255 122 48)" strokeWidth={2.2} strokeLinejoin="round" pointerEvents="none" />
          )}
          {focus && (() => {
            const [x, y] = project(focus.center)
            const label = focus.name
            const w = Math.min(160, label.length * 6.4 + 14)
            const lx = Math.max(2, Math.min(W - w - 2, x - w / 2))
            const ly = Math.max(2, y - 26)
            return (
              <g pointerEvents="none">
                <rect x={lx} y={ly} width={w} height={18} rx={5} fill={p.night ? 'rgb(37 42 51)' : 'rgb(28 25 21)'} opacity={0.92} />
                <text x={lx + w / 2} y={ly + 12.5} textAnchor="middle" fontSize={10.5} fill="#f0ebe3">{label}</text>
              </g>
            )
          })()}
        </svg>
        <div className="mt-1.5 flex items-center gap-2 text-[10.5px] text-mist">
          <span>Needs attention</span>
          <span className="h-1.5 flex-1 rounded-full" style={{ background: `linear-gradient(90deg, ${healthFill(40, p.night)}, ${healthFill(65, p.night)}, ${healthFill(90, p.night)})` }} />
          <span>Good</span>
        </div>
      </div>
      {p.ward ? (
        <div className="mt-3"><StatStrip w={p.ward} p={p} /></div>
      ) : (
        <div className="mt-3">
          <Eyebrow>Most reports</Eyebrow>
          <div className="mt-1 -mx-1 flex flex-col gap-0.5">{top.map((w, i) => <WardRow key={w.code} w={w} p={p} rank={i + 1} />)}</div>
        </div>
      )}
      <ExpertStub place={p.ward?.name ?? p.council} council={p.council} />
    </PanelShell>
  )
}

/* ------------------------------------------------------------- concept D ---- */
function ConceptCards(p: PanelProps) {
  const [all, setAll] = useState(false)
  const ranked = sorted(p.wards, 'reports')
  const shown = all ? ranked : ranked.slice(0, 9)
  const thumbs = useMemo(() => {
    const m = new Map<string, string>()
    for (const w of p.wards) m.set(w.code, svgPaths([w], 44, 34, 2).paths.get(w.code) ?? '')
    return m
  }, [p.wards])
  return (
    <PanelShell
      eyebrow="Place report"
      title={p.council}
      subtitle={`${p.council} · London · United Kingdom`}
      time={<Time value={p.windowId} onChange={p.onWindow} />}
    >
      <div className="flex items-center justify-between">
        <Eyebrow>Wards · most reports first</Eyebrow>
        {p.ward && (
          <button type="button" onClick={() => p.onSelect(null)} className="text-[11.5px] text-sea hover:underline">
            Clear
          </button>
        )}
      </div>
      <div className="mt-2 grid grid-cols-3 gap-1.5" data-ward-cards>
        {shown.map((w) => {
          const selected = p.ward?.code === w.code
          return (
            <button
              key={w.code}
              type="button"
              data-ward={w.code}
              onClick={() => p.onSelect(selected ? null : w.code)}
              onMouseEnter={() => p.onHover(w.code)}
              onMouseLeave={() => p.onHover(null)}
              className={cn(
                'flex flex-col items-start rounded-[9px] border px-2 pt-1.5 pb-2 text-left transition-colors',
                selected ? 'border-[rgba(255,122,48,0.7)] bg-[rgba(255,159,26,0.14)]' : 'border-ink/8 bg-paper-2/50 hover:bg-ink/5',
              )}
            >
              <svg viewBox="0 0 44 34" className="h-[34px] w-[44px] self-center">
                <path
                  d={thumbs.get(w.code)}
                  fill={selected ? 'rgba(255,159,26,0.30)' : healthFill(w.stats.health, p.night)}
                  stroke={selected ? 'rgb(255 122 48)' : 'none'}
                  strokeWidth={1.2}
                />
              </svg>
              <span className="mt-1 line-clamp-2 min-h-[2.2em] text-[11.5px] leading-[1.1]">{w.name}</span>
              <span className="mt-0.5 flex w-full items-center justify-between text-[11px]">
                <span className="font-medium tabular-nums">{fmt(reportsFor(w.stats, p.days))}</span>
                <HealthPip health={w.stats.health} night={p.night} className="text-[10.5px] text-mist" />
              </span>
            </button>
          )
        })}
      </div>
      {!all && ranked.length > 9 && (
        <button type="button" onClick={() => setAll(true)} className="mt-2 h-8 rounded-[8px] border border-ink/10 text-[12.5px] hover:bg-ink/5">
          Show all {ranked.length} wards
        </button>
      )}
      {p.ward && (
        <div className="mt-3 rounded-[10px] border border-[rgba(255,122,48,0.45)] bg-[rgba(255,159,26,0.08)] px-3 py-2.5">
          <p className="font-serif text-[1.05rem]">{p.ward.name}</p>
          <p className="mt-0.5 text-[12.5px] text-ink/80">
            {fmt(reportsFor(p.ward.stats, p.days))} reports · health {p.ward.stats.health} · {CATEGORIES[p.ward.stats.top].label.toLowerCase()} leads
          </p>
        </div>
      )}
      <ExpertStub place={p.ward?.name ?? p.council} council={p.council} />
    </PanelShell>
  )
}

/* ------------------------------------------------------------- concept E ---- */
function ConceptDrill(p: PanelProps) {
  const [q, setQ] = useState('')
  if (!p.ward) {
    const attention = sorted(p.wards, 'health').slice(0, 3)
    const hits = q ? p.wards.filter((w) => w.name.toLowerCase().includes(q.toLowerCase())).slice(0, 6) : []
    return (
      <PanelShell eyebrow="Place report" title={p.council} subtitle={`${p.council} · London · United Kingdom`} time={<Time value={p.windowId} onChange={p.onWindow} />}>
        <div className="rounded-[10px] border border-ink/8 bg-paper-2/60 p-3" data-ward-entry>
          <Eyebrow>Explore {p.council} by ward</Eyebrow>
          <div className="mt-2"><SearchBox value={q} onChange={setQ} placeholder={`${p.wards.length} wards · type a name`} /></div>
          <div className="mt-1.5 -mx-1 flex flex-col gap-0.5">
            {(hits.length ? hits : attention).map((w) => <WardRow key={w.code} w={w} p={p} />)}
          </div>
          {!hits.length && <p className="mt-1 text-[11.5px] text-mist">Lowest health first. Or click any ward on the map.</p>}
        </div>
        <ExpertStub place={p.council} council={p.council} />
      </PanelShell>
    )
  }
  const w = p.ward
  const index = p.wards.findIndex((x) => x.code === w.code)
  const near = (p.adjacency.get(w.code) ?? []).map((c) => p.wards.find((x) => x.code === c)).filter((x): x is Ward => Boolean(x))
  return (
    <PanelShell
      above={
        <div className="flex items-center justify-between px-3 pt-3">
          <button
            type="button"
            onClick={() => p.onSelect(null)}
            data-back
            className="inline-flex h-7 items-center gap-1 rounded-full border border-ink/10 bg-paper px-2.5 text-[12px] font-medium hover:bg-elevated"
          >
            <ArrowLeft className="size-3.5" /> Back to {p.council}
          </button>
          <span className="flex items-center gap-0.5 text-[11.5px] text-mist">
            <button type="button" aria-label="Previous ward" onClick={() => p.onSelect(p.wards[(index - 1 + p.wards.length) % p.wards.length]!.code)} className="grid size-7 place-items-center rounded-full hover:bg-ink/6">
              <ChevronLeft className="size-4" />
            </button>
            <span className="tabular-nums">{index + 1} / {p.wards.length}</span>
            <button type="button" aria-label="Next ward" onClick={() => p.onSelect(p.wards[(index + 1) % p.wards.length]!.code)} className="grid size-7 place-items-center rounded-full hover:bg-ink/6">
              <ChevronRight className="size-4" />
            </button>
          </span>
        </div>
      }
      eyebrow="Ward report"
      title={w.name}
      subtitle={<>Ward in <button type="button" className="text-sea hover:underline" onClick={() => p.onSelect(null)}>{p.council}</button> · London</>}
      time={<Time value={p.windowId} onChange={p.onWindow} />}
    >
      <StatStrip w={w} p={p} />
      {near.length > 0 && (
        <div className="mt-3">
          <Eyebrow>Next to {w.name}</Eyebrow>
          <div className="mt-1.5 flex flex-wrap gap-1.5" data-neighbours>
            {near.map((n) => (
              <button
                key={n.code}
                type="button"
                data-ward={n.code}
                onMouseEnter={() => p.onHover(n.code)}
                onMouseLeave={() => p.onHover(null)}
                onClick={() => p.onSelect(n.code)}
                className="inline-flex h-7 items-center gap-1.5 rounded-full border border-ink/10 bg-paper px-2.5 text-[12px] hover:bg-elevated"
              >
                <span className="size-1.5 rounded-full" style={{ background: healthFill(n.stats.health, p.night) }} />
                {n.name}
              </button>
            ))}
          </div>
        </div>
      )}
      <ExpertStub place={w.name} council={p.council} />
    </PanelShell>
  )
}

/* ======================================================= A variants (A1–A6) ==== */
/* Six iterations on concept A. Shared behaviour in every one: hovering a row previews
   the ward's dashed outline on the map, clicking a ward on the map selects it and
   scrolls its row into view, ↑/↓ step through the visible list (also from the search
   box), Enter in search picks the first match, Esc clears the ward. */

type Chip = 'all' | 'attention' | 'improving' | 'rising'
const CHIPS: Chip[] = ['all', 'attention', 'improving', 'rising']
const CHIP_LABEL: Record<Chip, string> = { all: 'All', attention: 'Needs attention', improving: 'Improving', rising: 'Rising' }
const chipMatch = (w: Ward, c: Chip) =>
  c === 'all' ? true : c === 'attention' ? w.stats.health < 70 : c === 'improving' ? w.stats.trend < 0 : w.stats.trend >= 10

type Sort2 = 'reports' | 'rising' | 'health' | 'az'
const SORT_LABEL: Record<Sort2, string> = { reports: 'Most reports', rising: 'Biggest rise', health: 'Lowest health', az: 'A–Z' }
const SORT_SHORT: Record<Sort2, string> = { reports: 'Reports', rising: 'Rise', health: 'Health', az: 'A–Z' }
function sortBy(wards: Ward[], by: Sort2) {
  const list = [...wards]
  if (by === 'reports') list.sort((a, b) => b.stats.reports6m - a.stats.reports6m)
  else if (by === 'rising') list.sort((a, b) => b.stats.trend - a.stats.trend)
  else if (by === 'health') list.sort((a, b) => a.stats.health - b.stats.health)
  else list.sort((a, b) => a.name.localeCompare(b.name))
  return list
}
const matches = (q: string) => (w: { name: string }) => w.name.toLowerCase().includes(q.trim().toLowerCase())

function useListNav(list: Ward[], p: PanelProps, enabled = true) {
  const listRef = useRef(list)
  const pRef = useRef(p)
  listRef.current = list
  pRef.current = p
  useEffect(() => {
    if (!enabled) return
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      const inSearch = t?.dataset?.wardSearch !== undefined
      const typing = t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)
      if (typing && !inSearch) return
      const items = listRef.current
      const cur = pRef.current
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (!items.length) return
        e.preventDefault()
        const i = cur.ward ? items.findIndex((w) => w.code === cur.ward!.code) : -1
        const next = e.key === 'ArrowDown' ? Math.min(items.length - 1, i + 1) : Math.max(0, i - 1)
        cur.onSelect(items[next]!.code)
      } else if (e.key === 'Enter' && inSearch && items[0]) {
        e.preventDefault()
        cur.onSelect(items[0].code)
      } else if (e.key === 'Escape' && cur.ward) {
        cur.onSelect(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [enabled])
  // A ward picked on the map (or with the keys) brings its row into view.
  const code = p.ward?.code
  useEffect(() => {
    if (!code || !enabled) return
    const row = document.querySelector<HTMLElement>(`[data-wards-panel] [data-ward="${code}"]`)
    row?.scrollIntoView({ block: 'nearest' })
  }, [code, enabled])
}

function rowBind(w: Ward, p: PanelProps) {
  const selected = p.ward?.code === w.code
  return {
    type: 'button' as const,
    'data-ward': w.code,
    'aria-current': selected ? ('true' as const) : undefined,
    onClick: () => p.onSelect(selected ? null : w.code),
    onMouseEnter: () => p.onHover(w.code),
    onMouseLeave: () => p.onHover(null),
  }
}
function rowTone(w: Ward, p: PanelProps) {
  if (p.ward?.code === w.code) return 'bg-[rgba(255,159,26,0.16)] ring-1 ring-inset ring-[rgba(255,122,48,0.55)]'
  if (p.hover?.code === w.code) return 'bg-ink/6'
  return 'hover:bg-ink/5'
}

const Count = ({ n, on }: { n: number; on?: boolean }) => (
  <span className={cn('ml-1 rounded-full px-1.5 text-[11px] tabular-nums', on ? 'bg-[rgba(255,122,48,0.18)] text-[#b5521c]' : 'bg-ink/8')}>{n}</span>
)

function HealthBar({ health, night, className }: { health: number; night: boolean; className?: string }) {
  return (
    <span className={cn('block h-1 overflow-hidden rounded-full bg-ink/8', className)} title={`Health ${health} · ${healthWord(health)}`}>
      <span className="block h-full rounded-full" style={{ width: `${health}%`, background: healthFill(health, night) }} />
    </span>
  )
}

function Spark({ w, className }: { w: Ward; className?: string }) {
  const v = spark(w.code, w.stats)
  const max = Math.max(...v)
  const min = Math.min(...v)
  const W = 56
  const H = 18
  const pts = v.map((y, i) => `${((i / (v.length - 1)) * (W - 2) + 1).toFixed(1)},${(H - 2 - ((y - min) / (max - min || 1)) * (H - 4)).toFixed(1)}`)
  const up = w.stats.trend > 0
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className={className} aria-hidden>
      <polyline points={pts.join(' ')} fill="none" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" stroke={up ? '#d0642a' : 'var(--color-sea, #1f6f6a)'} />
      <circle cx={pts.at(-1)!.split(',')[0]} cy={pts.at(-1)!.split(',')[1]} r={2} fill={up ? '#d0642a' : 'var(--color-sea, #1f6f6a)'} />
    </svg>
  )
}

function NoResults({ q, council, onClear, hint }: { q: string; council: string; onClear: () => void; hint?: ReactNode }) {
  return (
    <div className="mt-3 rounded-[10px] border border-dashed border-ink/15 px-4 py-5 text-center" data-empty>
      <Search className="mx-auto size-5 text-mist" />
      <p className="mt-2 text-[14px]">No ward in {council} matches “{q}”</p>
      <p className="mt-1 text-[12px] text-mist">{hint ?? 'Ward names follow the 2022 boundary review, so some older names have gone.'}</p>
      <button type="button" onClick={onClear} className="mt-3 rounded-full border border-ink/15 px-3 py-1 text-[12.5px] hover:bg-ink/5">
        Clear search
      </button>
    </div>
  )
}

function SortMenu({ value, onChange }: { value: Sort2; onChange: (v: Sort2) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="inline-flex h-9 items-center gap-1 rounded-[8px] border border-ink/10 bg-paper px-2.5 text-[12.5px] whitespace-nowrap"
        data-sort-menu
      >
        <span className="text-mist">Sort</span> {SORT_SHORT[value]} <ChevronDown className="size-3.5 text-mist" />
      </button>
      {open && (
        <div className="absolute top-full right-0 z-30 mt-1 w-44 rounded-[9px] border border-ink/10 bg-paper p-1 shadow-panel">
          {(Object.keys(SORT_LABEL) as Sort2[]).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                onChange(s)
                setOpen(false)
              }}
              className="flex w-full items-center justify-between rounded-[6px] px-2 py-1.5 text-left text-[13px] hover:bg-ink/5"
            >
              {SORT_LABEL[s]}
              {value === s && <Check className="size-3.5" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function UnderlineTabs<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div className="mt-3 flex gap-5 border-b border-ink/10 px-4" role="tablist">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="tab"
          aria-selected={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            '-mb-px border-b-2 pb-2 text-[13.5px] transition-colors',
            value === o.id ? 'border-[#ff7a30] font-semibold text-ink' : 'border-transparent text-ink/60 hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

const sumReports = (wards: Ward[], days: number) => wards.reduce((n, w) => n + reportsFor(w.stats, days), 0)

/* ---------------------------------------------------------------- A1 ---- */
/* Underline tabs, richer rows (legend icon, health bar, delta), pinned selected card, sort menu. */
function VariantA1(p: PanelProps) {
  const [tab, setTab] = useState<'overview' | 'wards'>('wards')
  const [q, setQ] = useState(p.initialQ)
  const [by, setBy] = useState<Sort2>('reports')
  const list = sortBy(p.wards, by).filter(matches(q))
  useListNav(list, p, tab === 'wards')
  const w = p.ward
  const pinned =
    tab === 'wards' && w ? (
      <div className="mx-4 mt-3 flex items-center gap-3 rounded-[10px] border border-[rgba(255,122,48,0.45)] bg-[rgba(255,159,26,0.10)] px-3 py-2.5" data-selected-card>
        <WardPin selected className="size-10" />
        <div className="min-w-0 flex-1">
          <Eyebrow>Selected ward</Eyebrow>
          <p className="font-serif text-[1.1rem] leading-tight">{w.name}</p>
          <p className="mt-0.5 text-[12px] text-ink/75">
            {fmt(reportsFor(w.stats, p.days))} reports · <Trend value={w.stats.trend} /> · health {w.stats.health}
          </p>
          <button type="button" onClick={() => setTab('overview')} className="mt-1 text-[12.5px] font-medium text-sea hover:underline">
            Open ward report →
          </button>
        </div>
        <button type="button" aria-label="Clear ward" onClick={() => p.onSelect(null)} className="grid size-7 self-start place-items-center rounded-full hover:bg-ink/6">
          <X className="size-3.5" />
        </button>
      </div>
    ) : null
  return (
    <PanelShell
      eyebrow="Place report"
      title={tab === 'overview' && w ? w.name : p.council}
      subtitle={tab === 'overview' && w ? `Ward in ${p.council} · London` : `${p.council} · London · United Kingdom`}
      afterTitle={
        <UnderlineTabs
          value={tab}
          onChange={setTab}
          options={[
            { id: 'overview', label: 'Overview' },
            { id: 'wards', label: <>Wards <Count n={p.wards.length} on={tab === 'wards'} /></> },
          ]}
        />
      }
      time={
        <>
          <Time value={p.windowId} onChange={p.onWindow} />
          {pinned}
        </>
      }
    >
      {tab === 'overview' ? (
        <ExpertStub place={w?.name ?? p.council} council={p.council} />
      ) : (
        <>
          <div className="flex items-center gap-2">
            <SearchBox className="min-w-0 flex-1" value={q} onChange={setQ} placeholder={`Search ${p.wards.length} wards`} />
            <SortMenu value={by} onChange={setBy} />
          </div>
          <p className="mt-2 text-[11.5px] text-mist">
            {list.length === p.wards.length ? `${p.wards.length} wards` : `${list.length} of ${p.wards.length} wards`} · {fmt(sumReports(p.wards, p.days))} reports · ↑↓ to step
          </p>
          <div className="mt-1 -mx-1 flex flex-col gap-0.5" data-ward-list>
            {list.map((x) => (
              <button key={x.code} {...rowBind(x, p)} className={cn('flex w-full items-center gap-3 rounded-[9px] px-2 py-2 text-left transition-colors', rowTone(x, p))}>
                <WardPin selected={p.ward?.code === x.code} className="size-8" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[14px] leading-tight">{x.name}</span>
                    <span className="text-[13px] font-medium tabular-nums">{fmt(reportsFor(x.stats, p.days))}</span>
                  </span>
                  <span className="mt-0.5 flex items-center justify-between gap-2 text-[11.5px] text-mist">
                    <span className="truncate">{CATEGORIES[x.stats.top].label} leads · health {x.stats.health}</span>
                    <span className="text-[11px]"><Trend value={x.stats.trend} /></span>
                  </span>
                  <HealthBar health={x.stats.health} night={p.night} className="mt-1.5" />
                </span>
              </button>
            ))}
          </div>
          {!list.length && <NoResults q={q} council={p.council} onClear={() => setQ('')} />}
        </>
      )}
    </PanelShell>
  )
}

/* ---------------------------------------------------------------- A2 ---- */
/* Wards badge in the header (no tab row), dense sortable table, selected row expands inline. */
function VariantA2(p: PanelProps) {
  const [on, setOn] = useState(true)
  const [q, setQ] = useState(p.initialQ)
  const [by, setBy] = useState<Sort2>('reports')
  const list = sortBy(p.wards, by).filter(matches(q))
  useListNav(list, p, on)
  const near = p.ward ? (p.adjacency.get(p.ward.code) ?? []).map((c) => p.wards.find((x) => x.code === c)).filter(Boolean) as Ward[] : []
  const cols = 'grid grid-cols-[1.1rem_minmax(0,1fr)_3rem_3rem_2.6rem] items-center gap-x-2'
  const Head = ({ id, children, right }: { id: Sort2; children: ReactNode; right?: boolean }) => (
    <button type="button" onClick={() => setBy(id)} className={cn('inline-flex items-center gap-0.5', right && 'justify-end', by === id ? 'font-semibold text-ink' : 'hover:text-ink')}>
      {children}
      {by === id && <ChevronDown className="size-3" />}
    </button>
  )
  return (
    <PanelShell
      eyebrow="Place report"
      title={p.council}
      subtitle={p.ward ? <>Ward: <span className="text-ink">{p.ward.name}</span></> : `${p.council} · London · United Kingdom`}
      aside={
        <button
          type="button"
          onClick={() => setOn((v) => !v)}
          aria-pressed={on}
          data-wards-toggle
          className={cn('mt-1 inline-flex h-8 items-center rounded-full border px-3 text-[12.5px] whitespace-nowrap transition-colors', on ? 'border-ink bg-ink text-paper' : 'border-ink/15 hover:bg-ink/5')}
        >
          Wards <span className={cn('ml-1.5 rounded-full px-1.5 text-[11px] tabular-nums', on ? 'bg-paper/20' : 'bg-ink/8')}>{p.wards.length}</span>
        </button>
      }
      time={<Time value={p.windowId} onChange={p.onWindow} />}
    >
      {!on ? (
        <ExpertStub place={p.ward?.name ?? p.council} council={p.council} />
      ) : (
        <>
          <SearchBox value={q} onChange={setQ} placeholder={`Filter ${p.wards.length} wards`} />
          <div className={cn(cols, 'mt-3 border-b border-ink/10 px-1.5 pb-1.5 text-[11px] text-mist')}>
            <span>#</span>
            <Head id="az">Ward</Head>
            <Head id="reports" right>Reports</Head>
            <Head id="rising" right>Δ</Head>
            <Head id="health" right>Health</Head>
          </div>
          <div className="flex flex-col" data-ward-list>
            {list.map((x, i) => {
              const sel = p.ward?.code === x.code
              return (
                <div key={x.code} className={cn('border-b border-ink/6', sel && 'border-transparent')}>
                  <button {...rowBind(x, p)} className={cn(cols, 'h-8 w-full rounded-[6px] px-1.5 text-left text-[13px] transition-colors', rowTone(x, p))}>
                    <span className="text-[11px] text-mist tabular-nums">{by === 'az' ? '' : i + 1}</span>
                    <span className="truncate">{x.name}</span>
                    <span className="text-right tabular-nums">{fmt(reportsFor(x.stats, p.days))}</span>
                    <span className="text-right text-[11.5px]"><Trend value={x.stats.trend} /></span>
                    <HealthPip health={x.stats.health} night={p.night} className="justify-end text-[12px]" />
                  </button>
                  {sel && (
                    <div className="mb-1.5 rounded-b-[8px] bg-[rgba(255,159,26,0.08)] px-2.5 pt-2 pb-2.5" data-expanded>
                      <div className="flex items-center gap-2.5">
                        <WardPin selected className="size-8" />
                        <p className="text-[12.5px] leading-snug text-ink/80">
                          {CATEGORIES[x.stats.top].label} leads · {Math.round(x.stats.open * 100)}% still open · {x.stats.areaKm2.toFixed(1)} km²
                        </p>
                      </div>
                      {near.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {near.map((n) => (
                            <button key={n.code} type="button" onClick={() => p.onSelect(n.code)} onMouseEnter={() => p.onHover(n.code)} onMouseLeave={() => p.onHover(null)} className="rounded-full border border-ink/12 bg-paper px-2 py-0.5 text-[11.5px] hover:bg-ink/5">
                              {n.name}
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="mt-2 flex items-center justify-between text-[12.5px]">
                        <button type="button" onClick={() => setOn(false)} className="font-medium text-sea hover:underline">Open {x.name} report →</button>
                        <button type="button" onClick={() => p.onSelect(null)} className="text-mist hover:text-ink">Clear</button>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
          {!list.length && <NoResults q={q} council={p.council} onClear={() => setQ('')} />}
          <p className="mt-2 text-[11px] text-mist">Tap a column to sort · ↑↓ to step · Esc to clear</p>
        </>
      )}
    </PanelShell>
  )
}

/* ---------------------------------------------------------------- A3 ---- */
/* Triage chips, sparkline rows, a sticky ward bar at the top of the panel with back and clear. */
function VariantA3(p: PanelProps) {
  const [tab, setTab] = useState<'overview' | 'wards'>('wards')
  const [q, setQ] = useState(p.initialQ)
  const [chip, setChip] = useState<Chip>(CHIPS.includes(p.initialChip as Chip) ? (p.initialChip as Chip) : 'all')
  const list = sortBy(p.wards, chip === 'improving' ? 'rising' : chip === 'attention' ? 'health' : 'reports')
    .filter((w) => chipMatch(w, chip))
    .filter(matches(q))
  if (chip === 'improving') list.reverse()
  useListNav(list, p, tab === 'wards')
  // Back walks the wards you picked, most recent first; clear goes back to the council.
  const trail = useRef<string[]>([])
  const last = useRef<string | null>(null)
  const code = p.ward?.code ?? null
  useEffect(() => {
    if (last.current && code && last.current !== code) trail.current = [...trail.current, last.current].slice(-12)
    if (!code) trail.current = []
    last.current = code
  }, [code])
  const back = () => {
    const prev = trail.current.pop()
    last.current = null
    p.onSelect(prev ?? null)
  }
  const idx = p.ward ? list.findIndex((x) => x.code === p.ward!.code) : -1
  const bar = p.ward ? (
    <div className="flex items-center gap-1.5 border-b border-[rgba(255,122,48,0.35)] bg-[rgba(255,159,26,0.12)] px-2.5 py-2" data-ward-bar>
      <button type="button" onClick={back} className="inline-flex h-7 items-center gap-1 rounded-full px-2 text-[12.5px] hover:bg-ink/6">
        <ArrowLeft className="size-3.5" /> {trail.current.length ? 'Back' : p.council}
      </button>
      <span className="min-w-0 flex-1 truncate font-serif text-[15px]">{p.ward.name}</span>
      {idx >= 0 && <span className="text-[11px] text-mist tabular-nums">{idx + 1}/{list.length}</span>}
      <button type="button" aria-label="Previous ward" disabled={idx <= 0} onClick={() => p.onSelect(list[idx - 1]!.code)} className="grid size-7 place-items-center rounded-full hover:bg-ink/6 disabled:opacity-30">
        <ChevronLeft className="size-3.5" />
      </button>
      <button type="button" aria-label="Next ward" disabled={idx < 0 || idx >= list.length - 1} onClick={() => p.onSelect(list[idx + 1]!.code)} className="grid size-7 place-items-center rounded-full hover:bg-ink/6 disabled:opacity-30">
        <ChevronRight className="size-3.5" />
      </button>
      <button type="button" aria-label="Clear ward" onClick={() => p.onSelect(null)} className="grid size-7 place-items-center rounded-full hover:bg-ink/6">
        <X className="size-3.5" />
      </button>
    </div>
  ) : null
  return (
    <PanelShell
      above={bar}
      eyebrow="Place report"
      title={p.council}
      subtitle={`${p.council} · London · United Kingdom`}
      afterTitle={
        <div className="mt-3 px-4">
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { id: 'overview', label: 'Overview' },
              { id: 'wards', label: <>Wards <Count n={p.wards.length} /></> },
            ]}
          />
        </div>
      }
      time={<Time value={p.windowId} onChange={p.onWindow} />}
    >
      {tab === 'overview' ? (
        <ExpertStub place={p.ward?.name ?? p.council} council={p.council} />
      ) : (
        <>
          <SearchBox value={q} onChange={setQ} placeholder={`Search ${p.wards.length} wards`} />
          <div className="mt-2 flex flex-wrap gap-1.5" data-chips>
            {CHIPS.map((c) => {
              const n = p.wards.filter((w) => chipMatch(w, c)).length
              return (
                <button
                  key={c}
                  type="button"
                  data-chip={c}
                  aria-pressed={chip === c}
                  onClick={() => setChip(c)}
                  className={cn('inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[12px] transition-colors', chip === c ? 'border-ink bg-ink text-paper' : 'border-ink/12 hover:bg-ink/5')}
                >
                  {c === 'attention' && <span className="size-1.5 rounded-full" style={{ background: healthFill(45, p.night) }} />}
                  {c === 'improving' && <ArrowDownRight className="size-3" />}
                  {c === 'rising' && <ArrowUpRight className="size-3" />}
                  {CHIP_LABEL[c]} <span className="tabular-nums opacity-60">{n}</span>
                </button>
              )
            })}
          </div>
          <div className="mt-2 -mx-1 flex flex-col gap-0.5" data-ward-list>
            {list.map((x) => (
              <button key={x.code} {...rowBind(x, p)} className={cn('flex w-full items-center gap-3 rounded-[8px] px-2.5 py-2 text-left transition-colors', rowTone(x, p))}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] leading-tight">{x.name}</span>
                  <span className="mt-0.5 flex items-center gap-1.5 truncate text-[11.5px] text-mist">
                    <span className="size-1.5 shrink-0 rounded-full" style={{ background: healthFill(x.stats.health, p.night) }} />
                    {healthWord(x.stats.health)} · {CATEGORIES[x.stats.top].label}
                  </span>
                </span>
                <Spark w={x} className="shrink-0" />
                <span className="w-11 text-right text-[12px] leading-tight">
                  <span className="block font-medium tabular-nums">{fmt(reportsFor(x.stats, p.days))}</span>
                  <span className="block text-[11px]"><Trend value={x.stats.trend} /></span>
                </span>
              </button>
            ))}
          </div>
          {!list.length &&
            (q ? (
              <NoResults q={q} council={p.council} onClear={() => setQ('')} hint={chip !== 'all' ? `Only searching ${CHIP_LABEL[chip].toLowerCase()} wards.` : undefined} />
            ) : (
              <div className="mt-3 rounded-[10px] border border-dashed border-ink/15 px-4 py-5 text-center" data-empty>
                <p className="text-[14px]">No {CHIP_LABEL[chip].toLowerCase()} wards in {p.council}</p>
                <button type="button" onClick={() => setChip('all')} className="mt-3 rounded-full border border-ink/15 px-3 py-1 text-[12.5px] hover:bg-ink/5">Show all wards</button>
              </div>
            ))}
          <p className="mt-2 text-[11px] text-mist">Improving and rising compare reports with the previous period.</p>
        </>
      )}
    </PanelShell>
  )
}

/* ---------------------------------------------------------------- A4 ---- */
/* Tabs live in the eyebrow line; wards grouped by health band; pinned compare card. */
function VariantA4(p: PanelProps) {
  const [tab, setTab] = useState<'overview' | 'wards'>('wards')
  const [q, setQ] = useState(p.initialQ)
  const [shut, setShut] = useState<Record<string, boolean>>({})
  const visible = sortBy(p.wards, 'health').filter(matches(q))
  const bands = [
    { id: 'attention', label: 'Needs attention', test: (h: number) => h < 70, tone: 45 },
    { id: 'fair', label: 'Fair', test: (h: number) => h >= 70 && h < 80, tone: 67 },
    { id: 'good', label: 'Good', test: (h: number) => h >= 80, tone: 88 },
  ].map((b) => ({ ...b, wards: visible.filter((w) => b.test(w.stats.health)) }))
  const navList = bands.flatMap((b) => (shut[b.id] ? [] : b.wards))
  useListNav(navList, p, tab === 'wards')
  const avgHealth = Math.round(p.wards.reduce((n, w) => n + w.stats.health, 0) / Math.max(1, p.wards.length))
  const avgReports = Math.round(sumReports(p.wards, p.days) / Math.max(1, p.wards.length))
  const w = p.ward
  const tabBtn = (id: 'overview' | 'wards', label: ReactNode) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === id}
      onClick={() => setTab(id)}
      className={cn('tracking-[0.16em] uppercase transition-colors', tab === id ? 'text-ink' : 'text-mist hover:text-ink')}
    >
      {tab === id && <span className="mr-1.5 inline-block size-1.5 -translate-y-px rounded-full bg-[#ff7a30]" />}
      {label}
    </button>
  )
  const Compare = ({ label, a, b, max }: { label: string; a: number; b: number; max: number }) => (
    <div className="grid grid-cols-[4.2rem_1fr_2rem] items-center gap-2 text-[11.5px]">
      <span className="text-mist">{label}</span>
      <span className="flex flex-col gap-0.5">
        <span className="block h-1.5 rounded-full bg-[rgba(255,122,48,0.75)]" style={{ width: `${Math.min(100, (a / max) * 100)}%` }} />
        <span className="block h-1.5 rounded-full bg-ink/20" style={{ width: `${Math.min(100, (b / max) * 100)}%` }} />
      </span>
      <span className="text-right tabular-nums">{a}</span>
    </div>
  )
  return (
    <PanelShell
      eyebrow={
        <span className="flex items-center gap-4" role="tablist">
          {tabBtn('overview', 'Place report')}
          {tabBtn('wards', <>Wards · {p.wards.length}</>)}
        </span>
      }
      title={p.council}
      subtitle={`${p.council} · London · United Kingdom`}
      time={
        <>
          <Time value={p.windowId} onChange={p.onWindow} />
          {tab === 'wards' && w && (
            <div className="mx-4 mt-3 rounded-[10px] border border-[rgba(255,122,48,0.45)] bg-[rgba(255,159,26,0.10)] px-3 py-2.5" data-selected-card>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-serif text-[1.1rem] leading-tight">{w.name}</p>
                  <p className="text-[11.5px] text-mist">{healthWord(w.stats.health)} · {CATEGORIES[w.stats.top].label} leads</p>
                </div>
                <button type="button" aria-label="Clear ward" onClick={() => p.onSelect(null)} className="grid size-7 place-items-center rounded-full hover:bg-ink/6">
                  <X className="size-3.5" />
                </button>
              </div>
              <div className="mt-2 flex flex-col gap-1.5">
                <Compare label="Health" a={w.stats.health} b={avgHealth} max={100} />
                <Compare label="Reports" a={reportsFor(w.stats, p.days)} b={avgReports} max={Math.max(reportsFor(w.stats, p.days), avgReports) * 1.15} />
              </div>
              <p className="mt-1.5 flex items-center gap-3 text-[10.5px] text-mist">
                <span className="inline-flex items-center gap-1"><span className="h-1.5 w-3 rounded-full bg-[rgba(255,122,48,0.75)]" />{w.name}</span>
                <span className="inline-flex items-center gap-1"><span className="h-1.5 w-3 rounded-full bg-ink/20" />{p.council} ward average</span>
              </p>
            </div>
          )}
        </>
      }
    >
      {tab === 'overview' ? (
        <ExpertStub place={w?.name ?? p.council} council={p.council} />
      ) : (
        <>
          <SearchBox value={q} onChange={setQ} placeholder={`Search ${p.wards.length} wards`} />
          <div className="mt-2 flex flex-col gap-2" data-ward-list>
            {bands.map((b) =>
              b.wards.length === 0 ? null : (
                <div key={b.id} data-band={b.id}>
                  <button type="button" onClick={() => setShut((s) => ({ ...s, [b.id]: !s[b.id] }))} className="flex w-full items-center gap-2 px-1 py-1 text-left">
                    <span className="size-2 rounded-full" style={{ background: healthFill(b.tone, p.night) }} />
                    <span className="text-[11px] font-medium tracking-[0.14em] text-mist uppercase">{b.label}</span>
                    <span className="text-[11px] text-mist tabular-nums">{b.wards.length}</span>
                    <ChevronDown className={cn('ml-auto size-3.5 text-mist transition-transform', shut[b.id] && '-rotate-90')} />
                  </button>
                  {!shut[b.id] && (
                    <div className="-mx-1 flex flex-col">
                      {b.wards.map((x) => (
                        <button key={x.code} {...rowBind(x, p)} className={cn('grid w-full grid-cols-[minmax(0,1fr)_2.6rem_3.6rem] items-center gap-2 rounded-[7px] px-2 py-1.5 text-left text-[13.5px] transition-colors', rowTone(x, p))}>
                          <span className="truncate">{x.name}</span>
                          <span className="text-right text-[12px] text-mist tabular-nums">{fmt(reportsFor(x.stats, p.days))}</span>
                          <span className="flex items-center gap-1.5">
                            <HealthBar health={x.stats.health} night={p.night} className="flex-1" />
                            <span className="w-5 text-right text-[11.5px] tabular-nums">{x.stats.health}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ),
            )}
          </div>
          {!visible.length && <NoResults q={q} council={p.council} onClear={() => setQ('')} />}
          <p className="mt-2 text-[11px] text-mist">Bands: under 70 needs attention, 70–79 fair, 80+ good.</p>
        </>
      )}
    </PanelShell>
  )
}

/* ---------------------------------------------------------------- A5 ---- */
/* No tab: one search for this council's wards or any London ward, with did-you-mean. */
function editDistance(a: string, b: string) {
  const m = a.length
  const n = b.length
  const row = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= m; i++) {
    let prev = row[0]!
    row[0] = i
    for (let j = 1; j <= n; j++) {
      const cur = row[j]!
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = cur
    }
  }
  return row[n]!
}

function Highlight({ text, q }: { text: string; q: string }) {
  const i = q ? text.toLowerCase().indexOf(q.trim().toLowerCase()) : -1
  if (i < 0) return <>{text}</>
  const n = q.trim().length
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded-[3px] bg-[rgba(255,159,26,0.28)] text-inherit">{text.slice(i, i + n)}</mark>
      {text.slice(i + n)}
    </>
  )
}

function VariantA5(p: PanelProps) {
  const [q, setQ] = useState(p.initialQ)
  const term = q.trim()
  const here = term ? sortBy(p.wards, 'az').filter(matches(term)) : sortBy(p.wards, 'reports').slice(0, 5)
  const elsewhere = term.length >= 2 ? p.london.filter((x) => x.borough !== p.council && matches(term)(x)).slice(0, 5) : []
  const suggestions =
    term.length >= 3 && !here.length && !elsewhere.length
      ? [...p.london]
          .map((x) => ({ ...x, d: Math.min(editDistance(term.toLowerCase(), x.name.toLowerCase()), ...x.name.toLowerCase().split(/[\s&,-]+/).map((part) => editDistance(term.toLowerCase(), part))) }))
          .sort((a, b) => a.d - b.d)
          .slice(0, 3)
      : []
  const az = sortBy(p.wards, 'az')
  useListNav(term ? here : az, p)
  const pick = (x: { code: string; borough: string }) => (x.borough === p.council ? p.onSelect(x.code) : p.onJump(x.borough, x.code))
  return (
    <PanelShell
      eyebrow="Place report"
      title={p.council}
      subtitle={p.ward ? <>Ward: <span className="text-ink">{p.ward.name}</span> · {p.council}</> : `${p.council} · London · United Kingdom`}
      afterTitle={
        <div className="mt-3 px-4">
          <label className="flex min-h-11 flex-wrap items-center gap-2 rounded-[10px] border border-ink/15 bg-paper px-3 py-1.5 text-[14px] shadow-[0_1px_2px_rgb(0_0_0/0.06)] focus-within:border-[rgba(255,122,48,0.7)]" data-ward-picker>
            <Search className="size-4 text-mist" />
            {p.ward && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[rgba(255,159,26,0.18)] py-0.5 pr-1 pl-2.5 text-[12.5px] ring-1 ring-[rgba(255,122,48,0.5)]" data-selected-card>
                {p.ward.name}
                <button type="button" aria-label="Clear ward" onClick={() => p.onSelect(null)} className="grid size-5 place-items-center rounded-full hover:bg-ink/8">
                  <X className="size-3" />
                </button>
              </span>
            )}
            <input
              data-ward-search
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={p.ward ? 'Another ward…' : `Find a ward in ${p.council} or anywhere in London`}
              className="min-w-[8rem] flex-1 bg-transparent outline-none placeholder:text-mist"
            />
            {q && (
              <button type="button" aria-label="Clear search" onClick={() => setQ('')}>
                <X className="size-3.5 text-mist" />
              </button>
            )}
          </label>
        </div>
      }
      time={<Time value={p.windowId} onChange={p.onWindow} />}
    >
      {term ? (
        <>
          {here.length > 0 && (
            <>
              <Eyebrow>In {p.council} · {here.length}</Eyebrow>
              <div className="mt-1 -mx-1 flex flex-col" data-ward-list>
                {here.map((x) => (
                  <button key={x.code} {...rowBind(x, p)} className={cn('flex w-full items-center gap-2 rounded-[7px] px-2 py-2 text-left text-[14px] transition-colors', rowTone(x, p))}>
                    <span className="min-w-0 flex-1 truncate"><Highlight text={x.name} q={term} /></span>
                    <span className="text-[12px] text-mist tabular-nums">{fmt(reportsFor(x.stats, p.days))}</span>
                    <HealthPip health={x.stats.health} night={p.night} className="w-9 justify-end text-[12px]" />
                  </button>
                ))}
              </div>
            </>
          )}
          {elsewhere.length > 0 && (
            <div className="mt-3">
              <Eyebrow>Elsewhere in London</Eyebrow>
              <div className="mt-1 -mx-1 flex flex-col">
                {elsewhere.map((x) => (
                  <button key={x.code} type="button" onClick={() => pick(x)} className="flex w-full items-center gap-2 rounded-[7px] px-2 py-2 text-left text-[14px] hover:bg-ink/5" data-elsewhere>
                    <span className="min-w-0 flex-1 truncate"><Highlight text={x.name} q={term} /></span>
                    <span className="text-[12px] text-mist">{x.borough}</span>
                    <ChevronRight className="size-3.5 text-mist" />
                  </button>
                ))}
              </div>
            </div>
          )}
          {!here.length && !elsewhere.length && (
            <div className="rounded-[10px] border border-dashed border-ink/15 px-4 py-5 text-center" data-empty>
              <Search className="mx-auto size-5 text-mist" />
              <p className="mt-2 text-[14px]">No London ward matches “{term}”</p>
              {suggestions.length > 0 && (
                <div className="mt-3">
                  <p className="text-[12px] text-mist">Did you mean</p>
                  <div className="mt-1.5 flex flex-wrap justify-center gap-1.5">
                    {suggestions.map((x) => (
                      <button key={x.code} type="button" onClick={() => { setQ(''); pick(x) }} className="rounded-full border border-ink/15 px-2.5 py-1 text-[12.5px] hover:bg-ink/5" data-suggestion>
                        {x.name} <span className="text-mist">· {x.borough}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <p className="mt-3 text-[11.5px] text-mist">Names follow the 2022 ward boundary review.</p>
            </div>
          )}
        </>
      ) : (
        <>
          <Eyebrow>Most reports</Eyebrow>
          <div className="mt-1 -mx-1 flex flex-col" data-ward-list>
            {here.map((x, i) => (
              <button key={x.code} {...rowBind(x, p)} className={cn('flex w-full items-center gap-2.5 rounded-[7px] px-2 py-1.5 text-left text-[14px] transition-colors', rowTone(x, p))}>
                <span className="w-3 text-[11px] text-mist tabular-nums">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate">{x.name}</span>
                <span className="text-[12px] tabular-nums">{fmt(reportsFor(x.stats, p.days))}</span>
                <span className="w-10 text-right text-[11px]"><Trend value={x.stats.trend} /></span>
              </button>
            ))}
          </div>
          <div className="mt-3">
            <Eyebrow>All {p.wards.length} wards · A–Z</Eyebrow>
            <div className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-0.5">
              {az.map((x) => (
                <button key={x.code} {...rowBind(x, p)} className={cn('truncate rounded-[6px] px-2 py-1 text-left text-[12.5px] transition-colors', rowTone(x, p))}>
                  {x.name}
                </button>
              ))}
            </div>
          </div>
          <ExpertStub place={p.ward?.name ?? p.council} council={p.council} />
        </>
      )}
    </PanelShell>
  )
}

/* ---------------------------------------------------------------- A6 ---- */
/* No tab: a Wards section inside Overview; picking a ward re-titles the panel with back. */
function VariantA6(p: PanelProps) {
  const [all, setAll] = useState(p.initialAll)
  const [q, setQ] = useState(p.initialQ)
  const [by, setBy] = useState<'reports' | 'health'>('reports')
  const ranked = sortBy(p.wards, by)
  const list = all ? ranked.filter(matches(q)) : ranked.slice(0, 5)
  useListNav(all ? list : ranked, p)
  const w = p.ward
  const idx = w ? ranked.findIndex((x) => x.code === w.code) : -1
  const near = w ? ((p.adjacency.get(w.code) ?? []).map((c) => p.wards.find((x) => x.code === c)).filter(Boolean) as Ward[]) : []
  const shown = w && !all && !list.some((x) => x.code === w.code) ? [...list, w] : list
  return (
    <PanelShell
      above={
        w ? (
          <div className="flex items-center gap-1 px-3 pt-3" data-back>
            <button type="button" onClick={() => p.onSelect(null)} className="inline-flex h-7 items-center gap-1 rounded-full border border-ink/12 px-2.5 text-[12.5px] hover:bg-ink/5">
              <ArrowLeft className="size-3.5" /> {p.council}
            </button>
            <span className="ml-auto text-[11px] text-mist tabular-nums">{idx + 1} of {ranked.length}</span>
            <button type="button" aria-label="Previous ward" disabled={idx <= 0} onClick={() => p.onSelect(ranked[idx - 1]!.code)} className="grid size-7 place-items-center rounded-full hover:bg-ink/6 disabled:opacity-30">
              <ChevronLeft className="size-3.5" />
            </button>
            <button type="button" aria-label="Next ward" disabled={idx >= ranked.length - 1} onClick={() => p.onSelect(ranked[idx + 1]!.code)} className="grid size-7 place-items-center rounded-full hover:bg-ink/6 disabled:opacity-30">
              <ChevronRight className="size-3.5" />
            </button>
          </div>
        ) : null
      }
      eyebrow={w ? 'Ward report' : 'Place report'}
      title={w ? w.name : p.council}
      subtitle={w ? <>Ward in <span className="text-sea">{p.council}</span> · {fmt(reportsFor(w.stats, p.days))} reports · health {w.stats.health}</> : `${p.council} · London · United Kingdom`}
      time={<Time value={p.windowId} onChange={p.onWindow} />}
    >
      <section className="rounded-[10px] border border-ink/8 bg-paper-2/60 px-3 pt-2.5 pb-2" data-ward-section>
        <div className="flex items-center justify-between">
          <Eyebrow className="truncate">Wards · {p.wards.length}</Eyebrow>
          <span className="flex gap-0.5 text-[11.5px]">
            {(['reports', 'health'] as const).map((s) => (
              <button key={s} type="button" onClick={() => setBy(s)} className={cn('rounded-full px-2 py-0.5', by === s ? 'bg-ink text-paper' : 'text-mist hover:bg-ink/6')}>
                {s === 'reports' ? 'Busiest' : 'Health'}
              </button>
            ))}
          </span>
        </div>
        {all && <SearchBox className="mt-2" value={q} onChange={setQ} placeholder={`Search ${p.wards.length} wards`} />}
        <div className={cn('mt-1.5 -mx-1 flex flex-col', all && 'max-h-[22rem] overflow-y-auto')} data-ward-list>
          {shown.map((x) => (
            <button key={x.code} {...rowBind(x, p)} className={cn('flex w-full items-center gap-2.5 rounded-[7px] px-2 py-1.5 text-left transition-colors', rowTone(x, p))}>
              <WardPin selected={p.ward?.code === x.code} className="size-7" />
              <span className="min-w-0 flex-1 truncate text-[13.5px]">{x.name}</span>
              <span className="text-[12px] tabular-nums">{fmt(reportsFor(x.stats, p.days))}</span>
              <HealthPip health={x.stats.health} night={p.night} className="w-9 justify-end text-[12px] text-ink/80" />
            </button>
          ))}
        </div>
        {all && !list.length && <NoResults q={q} council={p.council} onClear={() => setQ('')} />}
        <button type="button" onClick={() => setAll((v) => !v)} className="mt-1 w-full rounded-[7px] py-1.5 text-[12.5px] font-medium text-sea hover:bg-ink/5" data-show-all>
          {all ? 'Show top 5' : `Show all ${p.wards.length} wards`}
        </button>
      </section>
      {w && near.length > 0 && (
        <div className="mt-3" data-neighbours>
          <Eyebrow>Next to {w.name}</Eyebrow>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {near.map((n) => (
              <button key={n.code} type="button" onClick={() => p.onSelect(n.code)} onMouseEnter={() => p.onHover(n.code)} onMouseLeave={() => p.onHover(null)} className="rounded-full border border-ink/12 px-2.5 py-1 text-[12px] hover:bg-ink/5">
                {n.name}
              </button>
            ))}
          </div>
        </div>
      )}
      <ExpertStub place={w?.name ?? p.council} council={p.council} />
    </PanelShell>
  )
}

/* ---------------------------------------------------------------- A7 ---- */
/* Rohan's pick: A's segmented Overview | Wards pill under the title; the Wards tab is
   A6's list made full height (all wards, search and Busiest/Health fixed above a
   scrolling list). A chosen ward shows in the subtitle with a small × (Esc also
   clears); Overview then speaks for that ward. */

function WardExpandRow({
  w: x,
  p,
  t,
  intro,
  expanded,
  onReport,
}: {
  w: Ward
  i: number
  p: PanelProps
  t: TrendInfo
  intro: { token: number; delay: number; inView: boolean }
  expanded: boolean
  onReport: () => void
}) {
  const selected = p.ward?.code === x.code
  const joined = p.expand === 'e4'
  const wrapJoin = joined && selected && expanded
  const panelId = `a7-expand-${x.code}`
  const ref = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLDivElement>(null)
  const stickyHead = p.stick === 'k5' && expanded
  const stuck = useStuck(headRef, stickyHead)
  useLayoutEffect(() => {
    if (!expanded) return
    const el = ref.current
    const scroller = el?.closest('.panel-scroll') as HTMLElement | null
    if (!el || !scroller) return
    const go = () => {
      const er = el.getBoundingClientRect()
      const pr = scroller.getBoundingClientRect()
      const pad = 10
      if (er.bottom > pr.bottom - pad) scroller.scrollTo({ top: scroller.scrollTop + (er.bottom - pr.bottom) + pad, behavior: reducedMotion() ? 'auto' : 'smooth' })
      else if (er.top < pr.top + pad) scroller.scrollTo({ top: scroller.scrollTop + (er.top - pr.top) - pad, behavior: reducedMotion() ? 'auto' : 'smooth' })
    }
    go()
    const timer = window.setTimeout(go, 440)
    return () => window.clearTimeout(timer)
  }, [expanded, p.expand, p.windowId])
  const peach = 'border-[rgba(255,122,48,0.55)] bg-[rgba(255,159,26,0.16)]'
  return (
    <div
      ref={ref}
      data-ward={x.code}
      data-ward-item
      data-expanded={expanded ? 'true' : undefined}
      aria-current={selected ? 'true' : undefined}
      aria-expanded={expanded}
      aria-controls={panelId}
      onClick={() => p.onSelect(selected ? null : x.code)}
      onMouseEnter={() => p.onHover(x.code)}
      onMouseLeave={() => p.onHover(null)}
      className={cn('group/ward relative cursor-pointer overflow-visible', wrapJoin && `rounded-[8px] border ${peach}`)}
    >
      <div
        ref={headRef}
        data-stick-row={stickyHead ? (stuck ? 'stuck' : 'ready') : undefined}
        className={cn(
          // One real 1px border on every row (transparent until selected) on a whole-pixel
          // 40px row, so all four sides of the selected outline paint the same.
          'flex h-10 w-full items-center gap-2.5 border px-2 text-left transition-colors',
          stickyHead && 'sticky top-0 z-[2]',
          wrapJoin
            ? cn('rounded-t-[7px] rounded-b-none border-transparent', stickyHead ? 'bg-paper' : 'bg-transparent')
            : cn(
                'rounded-[7px]',
                selected
                  ? peach
                  : p.hover?.code === x.code
                    ? 'border-transparent bg-ink/6'
                    : 'border-transparent hover:bg-ink/5',
                stickyHead && 'bg-paper',
              ),
        )}
        style={
          stickyHead
            ? {
                background: selected
                  ? 'color-mix(in srgb, var(--color-paper) 88%, rgb(255 159 26) 12%)'
                  : 'var(--color-paper)',
              }
            : undefined
        }
      >
        {stickyHead && <StickRowFade on={stuck} />}
        <WardPin animate selected={selected} className="size-7" />
        <span className="min-w-0 flex-1 truncate text-[13.5px]">{x.name}</span>
        <span className="-my-1 -mr-1 flex items-center self-stretch overflow-visible pr-1 pl-1" data-trend-cell>
          <TrendCell design={p.trend} count={p.count} t={t} night={p.night} intro={intro} selected={expanded} chipsel={p.chipsel} surface={p.surface} />
        </span>
      </div>
      <div onClick={(e) => e.stopPropagation()}>
        <Reveal open={expanded} id={panelId}>
          <ExpandPanel design={p.expand} name={x.name} t={t} night={p.night} graph={p.graph} surface={p.surface} was={p.was} onMap={() => p.onNavigate('ward')} onReport={onReport} />
        </Reveal>
      </div>
    </div>
  )
}

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

function VariantA7(p: PanelProps) {
  const [tab, setTab] = useState<'overview' | 'wards'>(p.initialTab)
  const [q, setQ] = useState(p.initialQ)
  // one trend per ward for the selected window (today vs yesterday … last 12m vs the 12 before)
  const trends = useMemo(() => new Map<string, TrendInfo>(p.wards.map((x) => [x.code, trendFor(x, p.windowId)])), [p.wards, p.windowId])
  // Alphabetical in every window, council and variant; search and ↑↓ follow this order.
  const list = sortWardsAlpha(p.wards.filter(matches(q)))
  useListNav(list, p, tab === 'wards' && !p.atLondon)
  // Accordion: selecting a ward expands it. Esc, Enter or Space collapses without
  // deselecting. A new selection (list or map) re-opens. Esc again clears the ward.
  const [collapsed, setCollapsed] = useState(false)
  useLayoutEffect(() => {
    setCollapsed(false)
  }, [p.ward?.code])
  const expanded = !!p.ward && !collapsed
  const expandedRef = useRef(expanded)
  expandedRef.current = expanded
  // Trend intro: a new token each time the Wards list appears (tab entry, arriving on
  // tab=wards, council change). Rows in view stagger top-to-bottom; the rest render final.
  const showWards = tab === 'wards' && !p.atLondon
  const [intro, setIntro] = useState(0)
  useLayoutEffect(() => {
    if (showWards) setIntro((n) => n + 1)
  }, [showWards, p.council])
  const INTRO_ROWS = 16
  // ≤32ms per row, last row starts by 375ms, so the longest entrance (520ms) ends by ~900ms
  const introStep = Math.min(32, 375 / Math.max(1, Math.min(INTRO_ROWS, list.length) - 1))
  const w = p.ward
  const london = p.atLondon
  const councils = p.councils.filter(matches(q))
  // Esc clears the ward from either tab (the list hook covers it only on Wards).
  const pRef = useRef(p)
  pRef.current = p
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t?.closest?.('[data-search]')) return
      if (t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) return
      if (!pRef.current.ward) return
      if (e.key === 'Enter' || e.key === ' ') {
        // Don't steal Space/Enter from buttons inside the expanded card.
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
      pRef.current.onSelect(null)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])
  const count = london ? p.councils.length : p.wards.length
  const noun = london ? 'councils' : 'wards'
  const scrollerRef = useRef<HTMLDivElement>(null)
  const watchScroll = tab === 'wards'
  const scrolled = useScrolled(scrollerRef, watchScroll)
  const compact = p.stick === 'k3' && scrolled
  const fadeOn = (p.stick === 'k1' || p.stick === 'k5') && scrolled
  return (
    <PanelShell
      noAside
      scrollerRef={scrollerRef}
      edge={fadeOn ? <StickFade on /> : undefined}
      well={p.stick === 'k4'}
      wellScrolled={p.stick === 'k4' && scrolled}
      night={p.night}
      eyebrow="Place report"
      title={london ? 'London' : p.council}
      subtitle={
        <Crumbs
          parts={
            p.atLondon
              ? [
                  { id: 'london', label: 'London', go: () => p.onNavigate('london'), hint: 'Show all of London' },
                  { id: 'uk', label: 'United Kingdom' },
                ]
              : w
                ? [
                    { id: 'ward', label: w.name, go: () => p.onNavigate('ward'), hint: `Zoom to ${w.name}`, grow: true },
                    { id: 'council', label: p.council, go: () => p.onNavigate('council'), hint: `Show all of ${p.council}` },
                    { id: 'london', label: 'London', go: () => p.onNavigate('london'), hint: 'Show all of London' },
                  ]
                : [
                    { id: 'council', label: p.council, go: () => p.onNavigate('council'), hint: `Show all of ${p.council}`, grow: true },
                    { id: 'london', label: 'London', go: () => p.onNavigate('london'), hint: 'Show all of London' },
                    { id: 'uk', label: 'United Kingdom' },
                  ]
          }
        />
      }
      afterTitle={
        <div className="mt-3 px-4">
          {/* key: a new design mounts fresh, so it never animates from another design's state */}
          <WardTabs key={p.tabDesign} design={p.tabDesign} badge={p.badge} value={tab} onChange={setTab} label={london ? 'Councils' : 'Wards'} count={p.badgeN ?? count} idBase="a7" night={p.night} />
        </div>
      }
      time={
        <>
          <Time value={p.windowId} onChange={p.onWindow} />
          {tab === 'wards' && (
            <TabSwap design={p.tabDesign} tab={tab}>
            <div
              className={cn(
                'mt-3 px-4 transition-[box-shadow,padding,background-color] duration-300 motion-reduce:transition-none',
                p.stick === 'k2' && scrolled && (p.night
                  ? 'border-b border-ink/15 pb-3 shadow-[0_8px_18px_-12px_rgb(0_0_0/0.7)]'
                  : 'border-b border-ink/10 pb-3 shadow-[0_8px_18px_-12px_rgb(28_25_21/0.35)]'),
                p.stick === 'k3' && scrolled && 'border-b border-ink/10 pb-2',
              )}
              data-ward-tools
              data-stick={p.stick}
              data-scrolled={scrolled ? 'true' : 'false'}
            >
              <div className={cn('flex', compact ? 'flex-row items-center gap-2' : 'flex-col')}>
                <Eyebrow className={compact ? 'shrink-0' : undefined}>{london ? 'Councils' : 'Wards'} · {count}</Eyebrow>
                <SearchField
                  design={p.search}
                  className={compact ? 'min-w-0 flex-1' : 'mt-2'}
                  compact={compact}
                  value={q}
                  onChange={setQ}
                  placeholder={`Search ${count} ${noun}`}
                />
              </div>
            </div>
            </TabSwap>
          )}
        </>
      }
    >
      <TabSwap design={p.tabDesign} tab={tab} panel={{ id: panelId('a7'), labelledBy: tabId('a7', tab) }}>
      {tab === 'overview' ? (
        <ExpertStub place={london ? 'London' : (w?.name ?? p.council)} council={london ? 'London' : p.council} />
      ) : london ? (
        <>
          <div className="-mx-1 flex flex-col" data-council-list>
            {councils.map((c) => (
              <button
                key={c.name}
                type="button"
                data-council={c.name}
                onClick={() => p.onCouncil(c.name)}
                className="flex w-full items-center gap-2.5 rounded-[7px] px-2 py-1.5 text-left transition-colors hover:bg-ink/5"
              >
                <WardPin className="size-7" />
                <span className="min-w-0 flex-1 truncate text-[13.5px]">{c.name}</span>
                <span className="text-[12px] text-mist tabular-nums">{c.wards} wards</span>
              </button>
            ))}
          </div>
          {!councils.length && (
            <p className="mt-3 text-center text-[13px] text-mist" data-empty>No London council matches “{q}”</p>
          )}
          <p className="mt-2 px-1 text-[11px] text-mist">Pick a council here or on the map to see its wards.</p>
        </>
      ) : (
        <>
          <div className="-mx-1 flex flex-col" data-ward-list>
            {list.map((x, i) => (
              <WardExpandRow
                key={x.code}
                w={x}
                i={i}
                p={p}
                t={trends.get(x.code)!}
                intro={{ token: intro, delay: Math.round(i * introStep), inView: i < INTRO_ROWS }}
                expanded={expanded && p.ward?.code === x.code}
                onReport={() => setTab('overview')}
              />
            ))}
          </div>
          {!list.length && <NoResults q={q} council={p.council} onClear={() => setQ('')} />}
          {list.length > 0 && <p className="mt-2 px-1 text-[11px] text-mist">Click a row to expand · ↑↓ to step · Enter/Space or Esc to collapse, Esc again to clear</p>}
        </>
      )}
      </TabSwap>
    </PanelShell>
  )
}

/** A7 subtitle as a breadcrumb: same type as the main subtitle (inherits `text-sm leading-snug
 * text-mist`), each place a link with a thin offset underline that darkens on hover. One line
 * that scrolls sideways (native touch/trackpad, hidden scrollbar) so every part shows in full;
 * the edge fades only where there is more to see. A new trail scrolls back to its start. */
function Crumbs({ parts }: { parts: { id: string; label: string; go?: () => void; hint?: string; grow?: boolean }[] }) {
  const ref = useRef<HTMLElement>(null)
  const [edges, setEdges] = useState({ left: false, right: false })
  const trail = parts.map((c) => c.label).join('|')
  const measure = () => {
    const el = ref.current
    if (!el) return
    const max = el.scrollWidth - el.clientWidth
    const left = el.scrollLeft > 1
    const right = el.scrollLeft < max - 1
    setEdges((e) => (e.left === left && e.right === right ? e : { left, right }))
  }
  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollLeft = 0
    measure()
  }, [trail])
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const fade = 18
  const mask = `linear-gradient(to right, ${edges.left ? 'transparent' : '#000'} 0, #000 ${edges.left ? fade : 0}px, #000 calc(100% - ${edges.right ? fade : 0}px), ${edges.right ? 'transparent' : '#000'} 100%)`
  return (
    <nav
      ref={ref}
      aria-label="Breadcrumb"
      onScroll={measure}
      className="-mx-1 -my-1 flex min-w-0 items-baseline overflow-x-auto overflow-y-hidden overscroll-x-contain px-1 py-1 whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      style={{ WebkitMaskImage: mask, maskImage: mask }}
      data-breadcrumb
      data-fade={`${edges.left ? 'L' : ''}${edges.right ? 'R' : ''}`}
    >
      {parts.map((c, i) => (
        <Fragment key={c.id}>
          {i > 0 && (
            <span aria-hidden className="shrink-0 whitespace-pre">
              {' · '}
            </span>
          )}
          {c.go ? (
            <button
              type="button"
              onClick={c.go}
              title={c.hint}
              data-crumb={c.id}
              className="shrink-0 rounded-[3px] text-left underline decoration-ink/25 decoration-1 underline-offset-[3px] transition-colors hover:text-ink hover:decoration-ink/60 focus-visible:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[rgba(255,122,48,0.7)]"
            >
              {c.label}
            </button>
          ) : (
            <span className="shrink-0" data-crumb={c.id}>
              {c.label}
            </span>
          )}
        </Fragment>
      ))}
    </nav>
  )
}
