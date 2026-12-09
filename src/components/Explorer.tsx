import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { MapRef } from 'react-map-gl/mapbox'
import type { BBox, FeatureCollection } from 'geojson'
import { LONDON, type BasemapLight } from '@/data/london'
import { MapControlsPanel } from '@/components/MapControlsPanel'
import { CategoryFilter } from '@/components/CategoryFilter'
import { MapLegendBar } from '@/components/MapLegendBar'
import { IssueCard } from '@/components/IssueCard'
import { MapView } from '@/components/MapView'
import { BOROUGHS } from '@/data/boroughs'
import { PlaceReportCard } from '@/components/PlaceReportCard'
import type { TabId } from '@/components/wards/TabDesigns'
import type { WardsPlaceState } from '@/components/wards/WardsPlacePanel'
import { TimeWindowControl } from '@/components/TimeWindowControl'
import { SearchBar } from '@/components/SearchBar'
import { Button } from '@/components/ui/button'
import { useIssueCatalog } from '@/hooks/useIssueCatalog'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import type { PlaceResult } from '@/lib/geocode'
import { chromePadding, fitIssues, focusIssueCamera, issuesNear, usablePadding } from '@/lib/fitIssues'
import { haversineMeters, issuesInBounds, similarNearby } from '@/lib/geo'
import { geocodePlaces, newSearchSession, retrievePlace } from '@/lib/geocode'
import { boroughAt, loadBoroughShapes } from '@/lib/place/boroughAt'
import { bboxOf, loadWards, wardAt, wardsForBorough, type WardGeometry, type WardProps } from '@/lib/wards/data'
import { frameWardOrCouncil, restoreCitizenPadding } from '@/lib/wards/frameMap'
import { BROAD_GREEN_CODE, clearWardTilt, readVisualMode, retintWardTilt, tiltIntoWard } from '@/lib/visual3d/wardTilt'
import {
  anchorFromBorough,
  anchorFromIssue,
  anchorFromSearchAt,
  boroughFromText,
  buildPlaceUnderstanding,
  buildWardUnderstanding,
  buildSearchUnderstanding,
  buildStreetUnderstanding,
  type PlaceAnchor,
} from '@/lib/place/understanding'
import {
  flyZoomForPlace,
  placeAllowsBuildingSelect,
  placeAllowsSearchPulse,
  selectBuildingTemporarily,
} from '@/lib/highlightBuilding'
import { createChoreographer, type Choreographer } from '@/lib/map/choreographer'
import type { MapDirective } from '@/lib/map/directives'
import { planChoreography } from '@/lib/map/plan'
import { historicalObservations } from '@/lib/place/history'
import { windowById, withinWindow } from '@/lib/place/window'
import { motionDuration } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { ISSUE_CATEGORIES, type IssueCategory } from '@/types/issue'
import type { PlaceCue, PlaceUnderstanding, TimeWindowId } from '@/types/place'

/** Pitched view: the ward sits right of the Place panel, horizon kept low. */
const TILT_PADDING = { left: 440, right: 60, top: 40, bottom: 110 } as const

function categoryVisible(focus: readonly IssueCategory[] | 'all', category: IssueCategory) {
  return focus === 'all' || focus.includes(category)
}

interface EvidenceCardModel {
  id: string
  title: string
  body: string
  weeks: number[]
  observed?: string
  interpretation?: string
  uncertainty?: string
}

interface MapStage {
  highlightIds: string[]
  relatedIds: string[]
  hotspots: { id: string; longitude: number; latitude: number }[]
  cards: EvidenceCardModel[]
}

const EMPTY_STAGE: MapStage = { highlightIds: [], relatedIds: [], hotspots: [], cards: [] }

function applyDirective(
  directive: MapDirective,
  mapRef: { current: MapRef | null },
  setStage: (value: MapStage | ((current: MapStage) => MapStage)) => void,
) {
  if (directive.type === 'clear') {
    setStage(EMPTY_STAGE)
    return
  }
  if (directive.type === 'focusPlace') {
    const map = mapRef.current
    if (!map) return
    map.flyTo({
      center: [directive.longitude, directive.latitude],
      zoom: directive.zoom,
      padding: usablePadding(map),
      duration: motionDuration(1200),
      essential: true,
      curve: 1.3,
    })
    return
  }
  if (directive.type === 'fitPoints') {
    const map = mapRef.current
    if (!map || directive.points.length === 0) return
    const padding = usablePadding(map)
    if (directive.points.length === 1) {
      const only = directive.points[0]!
      map.flyTo({
        center: [only.longitude, only.latitude],
        zoom: directive.maxZoom,
        padding,
        duration: motionDuration(1200),
        essential: true,
        curve: 1.3,
      })
      return
    }
    const lng = directive.points.map((point) => point.longitude)
    const lat = directive.points.map((point) => point.latitude)
    map.fitBounds(
      [
        [Math.min(...lng) - 0.0004, Math.min(...lat) - 0.0003],
        [Math.max(...lng) + 0.0004, Math.max(...lat) + 0.0003],
      ],
      {
        padding,
        maxZoom: directive.maxZoom,
        pitch: map.getPitch(),
        bearing: map.getBearing(),
        duration: motionDuration(1300),
        essential: true,
      },
    )
    return
  }
  if (directive.type === 'compareAreas') {
    const map = mapRef.current
    if (!map) return
    const west = Math.min(directive.primary.longitude, directive.other.longitude)
    const east = Math.max(directive.primary.longitude, directive.other.longitude)
    const south = Math.min(directive.primary.latitude, directive.other.latitude)
    const north = Math.max(directive.primary.latitude, directive.other.latitude)
    map.fitBounds(
      [
        [west, south],
        [east, north],
      ],
      {
        padding: usablePadding(map),
        duration: motionDuration(1400),
        essential: true,
        maxZoom: directive.maxZoom ?? 13.5,
        pitch: map.getPitch(),
        bearing: map.getBearing(),
      },
    )
    return
  }
  if (directive.type === 'highlightObservations') {
    setStage((current) => ({ ...current, highlightIds: [...directive.ids] }))
    return
  }
  if (directive.type === 'illuminateRelatedPlaces') {
    setStage((current) => ({ ...current, relatedIds: [...directive.ids] }))
    return
  }
  if (directive.type === 'pulseHotspots') {
    setStage((current) => ({ ...current, hotspots: directive.points.map((point) => ({ ...point })) }))
    return
  }
  if (directive.type === 'showEvidenceCard') {
    setStage((current) => ({
      ...current,
      cards: [
        {
          id: directive.id,
          title: directive.title,
          body: directive.body,
          weeks: [...directive.weeks],
          observed: directive.observed,
          interpretation: directive.interpretation,
          uncertainty: directive.uncertainty,
        },
        ...current.cards.filter((card) => card.id !== directive.id),
      ].slice(0, 2),
    }))
  }
}

/** A searched place stays pinned until the map centre moves this far from it. */
const SEARCH_PIN_METERS = 1000

function resolveCouncilName(name: string | null | undefined, councils: { name: string }[]): string | null {
  if (!name) return null
  const clean = name.replace(/\s+and nearby$/i, '').trim()
  if (!clean || clean === 'Greater London' || clean === 'London') return null
  if (councils.some((c) => c.name === clean)) return clean
  if (clean === 'City of Westminster') return councils.find((c) => c.name === 'Westminster')?.name ?? null
  return null
}

export function Explorer({ token, onTokenError }: { token: string; onTokenError: () => void }) {
  const desktop = useMediaQuery('(min-width: 768px)')
  const { issues: catalog } = useIssueCatalog()
  const mapRef = useRef<MapRef | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const focusFitSkip = useRef(true)
  const buildingHighlightCleanup = useRef<(() => void) | null>(null)
  const [searchPulse, setSearchPulse] = useState<{
    longitude: number
    latitude: number
    key: string
  } | null>(null)
  const [focus, setFocus] = useState<readonly IssueCategory[] | 'all'>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selectedIdRef = useRef<string | null>(null)
  selectedIdRef.current = selectedId
  // After an explicit row collapse, do not re-pin the open issue's ward until a
  // new issue or ward is selected. The issue itself may stay open.
  const dismissedIssueWard = useRef<string | null>(null)
  const [bounds, setBounds] = useState<BBox | null>(null)
  const [anchor, setAnchor] = useState<PlaceAnchor | null>(null)
  const holdPlace = useRef(false)
  const [panelOpen, setPanelOpen] = useState(
    () => window.matchMedia('(min-width: 768px)').matches,
  )
  const [allWards, setAllWards] = useState<FeatureCollection<WardGeometry, WardProps> | null>(null)
  const [wardCode, setWardCode] = useState<string | null>(null)
  const [hoverWardCode, setHoverWardCode] = useState<string | null>(null)
  const [wardsTab, setWardsTab] = useState<TabId>(() =>
    new URLSearchParams(window.location.search).get('tab') === 'wards' ? 'wards' : 'overview',
  )
  const pickedUpWard = useRef(false)
  const framedWard = useRef<string | null>(null)
  // When the ward comes from a selected issue, keep the issue camera — do not fly.
  const holdWardFrame = useRef(false)
  const focusedIssueCam = useRef<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [basemapNote, setBasemapNote] = useState(false)
  const [heatOn, setHeatOn] = useState(true)
  const [windowId, setWindowId] = useState<TimeWindowId>('6m')
  const [lightPreset, setLightPreset] = useState<BasemapLight>(() => {
    try {
      // Review links can pin the theme: ?light=day or ?light=night.
      const linked = new URLSearchParams(window.location.search).get('light')
      if (linked === 'day' || linked === 'night') return linked
      const saved = window.localStorage.getItem('cg-basemap-light')
      return saved === 'day' || saved === 'night' ? saved : 'night'
    } catch {
      return 'night'
    }
  })

  const lightPresetRef = useRef(lightPreset)
  lightPresetRef.current = lightPreset

  useLayoutEffect(() => {
    document.documentElement.dataset.uiTheme = lightPreset
    try {
      window.localStorage.setItem('cg-basemap-light', lightPreset)
    } catch {
      // Private mode may block storage.
    }
  }, [lightPreset])

  const timeWindow = windowById(windowId)
  const record = useMemo(() => [...catalog, ...historicalObservations(catalog)], [catalog])
  const period = useMemo(
    () => record.filter((issue) => withinWindow(issue.dateReported, timeWindow)),
    [record, timeWindow],
  )

  const counts = useMemo(() => {
    const tally = {} as Record<IssueCategory, number>
    for (const category of ISSUE_CATEGORIES) tally[category] = 0
    for (const issue of period) tally[issue.category] += 1
    return tally
  }, [period])

  const forPlace = useMemo(
    () => record.filter((issue) => categoryVisible(focus, issue.category)),
    [focus, record],
  )

  const filtered = useMemo(() => {
    const visible = period.filter((issue) => categoryVisible(focus, issue.category))
    if (!selectedId || visible.some((issue) => issue.id === selectedId)) return visible
    const held = record.find((issue) => issue.id === selectedId)
    if (!held || !categoryVisible(focus, held.category)) return visible
    return [...visible, held]
  }, [focus, period, record, selectedId])

  const understanding = useMemo(
    () =>
      // A searched place reads at street level for that street, pinned to the searched point.
      (anchor?.origin === 'search' && anchor.streetHint ? buildSearchUnderstanding(forPlace, anchor, Date.now(), timeWindow) : null) ??
      buildPlaceUnderstanding(forPlace, anchor, bounds, Date.now(), timeWindow),
    [anchor, bounds, forPlace, timeWindow],
  )

  // Borough outlines, for resolving a searched point's borough from its coordinates.
  useEffect(() => {
    void loadBoroughShapes()
  }, [])

  useEffect(() => {
    void loadWards().then(setAllWards, () => {
      /* Place report still works without the ward list. */
    })
  }, [])

  const councils = useMemo(() => {
    if (!allWards) return []
    const tally = new Map<string, number>()
    for (const f of allWards.features) tally.set(f.properties.borough, (tally.get(f.properties.borough) ?? 0) + 1)
    return [...tally.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([name, n]) => ({ name, wards: n }))
  }, [allWards])

  const explicitCouncil = useMemo(() => {
    if (wardCode && allWards) {
      const hit = allWards.features.find((f) => f.properties.code === wardCode)
      if (hit) return hit.properties.borough
    }
    if (anchor?.kind === 'borough' && anchor.boroughHint) return anchor.boroughHint
    if (anchor?.boroughWide && anchor.boroughHint) return anchor.boroughHint
    if (anchor?.boroughHint && (anchor.origin === 'search' || anchor.origin === 'issue' || anchor.origin === 'borough')) {
      return anchor.boroughHint
    }
    return null
  }, [wardCode, allWards, anchor])

  const [placeFrame, setPlaceFrame] = useState(false)
  const placeFrameLock = useRef(false)
  const [wardOpenToken, setWardOpenToken] = useState(0)

  const selectedIssue = (() => {
    if (!selectedId) return null
    const issue = record.find((item) => item.id === selectedId) ?? null
    if (!issue || !categoryVisible(focus, issue.category)) return null
    return issue
  })()

  // With a report open, the panel speaks about that report's street, not the wider area.
  const streetUnderstanding = useMemo(
    () => (selectedIssue ? buildStreetUnderstanding(forPlace, selectedIssue, Date.now(), timeWindow) : null),
    [forPlace, selectedIssue, timeWindow],
  )

  // Resolve from the ONS feature so Overview can use the ward before councilWards is derived.
  const pinnedWard = useMemo(() => {
    if (!allWards || !wardCode) return null
    const hit = allWards.features.find((f) => f.properties.code === wardCode)
    if (!hit) return null
    return wardsForBorough(allWards, hit.properties.borough).find((w) => w.code === wardCode) ?? null
  }, [allWards, wardCode])

  const wardUnderstanding = useMemo(
    () => (pinnedWard ? buildWardUnderstanding(forPlace, pinnedWard, Date.now(), timeWindow) : null),
    [forPlace, pinnedWard, timeWindow],
  )

  const [stage, setStage] = useState<MapStage>(EMPTY_STAGE)
  // The place the expert is speaking about. Camera moves must not retitle it mid-sentence.
  const [spokenPlace, setSpokenPlace] = useState<PlaceUnderstanding | null>(null)
  // Street (open issue) wins; then the selected ward, never a viewport "This frame".
  const shown = spokenPlace ?? streetUnderstanding ?? wardUnderstanding ?? understanding
  const streetKey = streetUnderstanding?.place.id ?? null
  const selectedRef = useRef<string | null>(null)
  selectedRef.current = selectedIssue?.id ?? null
  const choreographer = useRef<Choreographer | null>(null)
  const understandingRef = useRef(shown)
  const filteredRef = useRef(filtered)
  understandingRef.current = shown
  filteredRef.current = filtered

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    choreographer.current = createChoreographer({
      reducedMotion: reduced,
      apply: (directive) => applyDirective(directive, mapRef, setStage),
      onDone: () => setSpokenPlace(null),
    })
    return () => choreographer.current?.stop()
  }, [mapRef])

  useEffect(() => {
    choreographer.current?.stop()
    setSpokenPlace(null)
    setStage(EMPTY_STAGE)
  }, [anchor, streetKey, wardCode])

  const onCue = useCallback((cue: PlaceCue) => {
    const place = understandingRef.current
    if (!place) return
    setSpokenPlace(place)
    choreographer.current?.play(planChoreography(cue, place, filteredRef.current))
  }, [])

  const chooseWindow = useCallback((id: TimeWindowId) => {
    setWindowId(id)
    choreographer.current?.stop()
    setSpokenPlace(null)
    setStage(EMPTY_STAGE)
  }, [])

  const similar = useMemo(
    () => (selectedIssue ? similarNearby(selectedIssue, record) : null),
    [record, selectedIssue],
  )

  const sheetOpen = !desktop && (Boolean(selectedIssue) || panelOpen)

  const highlightBorough = useMemo(() => {
    if (anchor?.boroughHint) return anchor.boroughHint
    if (selectedIssue?.borough) return selectedIssue.borough
    return shown?.place.borough ?? null
  }, [anchor, selectedIssue, shown])

  const wardsCouncil = useMemo(
    () => explicitCouncil ?? resolveCouncilName(highlightBorough, councils),
    [explicitCouncil, highlightBorough, councils],
  )
  const councilWards = useMemo(
    () => (allWards && wardsCouncil ? wardsForBorough(allWards, wardsCouncil) : []),
    [allWards, wardsCouncil],
  )
  const selectedWard = councilWards.find((w) => w.code === wardCode) ?? null
  const visualMode = useMemo(() => readVisualMode(), [])
  const tiltMode = visualMode === 'tilt' || visualMode === 'blender'
  const tiltStyle = visualMode === 'blender' ? 'blender' : 'extrude'
  const hoverWard = councilWards.find((w) => w.code === hoverWardCode) ?? null

  const releasePlaceFrame = useCallback(() => {
    placeFrameLock.current = false
    setPlaceFrame(false)
    restoreCitizenPadding(mapRef.current)
  }, [])

  const frameBox = useCallback((box: [number, number, number, number], kind: 'ward' | 'council') => {
    const map = mapRef.current
    if (!map) return false
    // Lock synchronously so Citizen-tilt / padding restore cannot cancel this flight
    // before React re-renders pinCitizenTilt.
    placeFrameLock.current = true
    setPlaceFrame(true)
    return frameWardOrCouncil(map, box, kind)
  }, [])

  /** Frame a ward: flat by default; CIT-6 `?visual=tilt` pitches Broad Green into live 3D. */
  const frameWard = useCallback(
    (code: string, box: [number, number, number, number]) => {
      if (tiltMode && code === BROAD_GREEN_CODE && mapRef.current) {
        placeFrameLock.current = true
        setPlaceFrame(true)
        return tiltIntoWard(mapRef.current, { night: lightPresetRef.current === 'night', padding: TILT_PADDING, style: tiltStyle })
      }
      return frameBox(box, 'ward')
    },
    [tiltMode, tiltStyle, frameBox],
  )

  // Review links: ?ward=Name-or-code (with optional ?area= and ?tab=overview|wards).
  useEffect(() => {
    if (pickedUpWard.current || !allWards) return
    const params = new URLSearchParams(window.location.search)
    const raw = params.get('ward')
    if (!raw) {
      pickedUpWard.current = true
      return
    }
    const hit = allWards.features.find(
      (f) => f.properties.code === raw || f.properties.name.toLowerCase() === raw.toLowerCase(),
    )
    pickedUpWard.current = true
    if (!hit) return
    setAnchor(anchorFromBorough(hit.properties.borough))
    setWardCode(hit.properties.code)
    const tab = params.get('tab')
    setWardsTab(tab === 'overview' ? 'overview' : 'wards')
  }, [allWards])

  useEffect(() => {
    if (!selectedWard) {
      if (!holdWardFrame.current) framedWard.current = null
      return
    }
    // Issue selection pins a ward for the list/highlight but must not steal the issue camera.
    if (holdWardFrame.current) {
      framedWard.current = selectedWard.code
      return
    }
    if (framedWard.current === selectedWard.code) return
    framedWard.current = selectedWard.code
    if (tiltMode && selectedWard.code === BROAD_GREEN_CODE) {
      // CIT-6 (?visual=tilt): pitch into live 3D Broad Green instead of the flat ward frame.
      placeFrameLock.current = true
      setPlaceFrame(true)
      // A ?ward= link can land before the map exists: wait for it, then tilt.
      let tries = 0
      let timer = 0
      const go = () => {
        if (framedWard.current !== BROAD_GREEN_CODE) return
        if (mapRef.current) {
          tiltIntoWard(mapRef.current, { night: lightPresetRef.current === 'night', padding: TILT_PADDING, style: tiltStyle })
          return
        }
        if (++tries < 200) timer = window.setTimeout(go, 100)
      }
      go()
      return () => window.clearTimeout(timer)
    }
    frameBox(selectedWard.bbox, 'ward')
  }, [selectedWard, frameBox, tiltMode, tiltStyle])

  // CIT-6: 3D layers live only while Broad Green is the selected ward in tilt mode.
  const tiltWardOn = tiltMode && selectedWard?.code === BROAD_GREEN_CODE
  useEffect(() => {
    if (!tiltMode) return
    const map = mapRef.current
    if (!map) return
    if (tiltWardOn) {
      tiltIntoWard(map, { night: lightPresetRef.current === 'night', camera: false, style: tiltStyle })
      return
    }
    clearWardTilt(map)
  }, [tiltMode, tiltWardOn, tiltStyle])
  useEffect(() => {
    if (tiltWardOn) retintWardTilt(mapRef.current, lightPreset === 'night')
  }, [tiltWardOn, lightPreset])

  const onSelectWard = useCallback(
    (code: string | null) => {
      holdWardFrame.current = false
      if (code && allWards) {
        dismissedIssueWard.current = null
        const hit = allWards.features.find((f) => f.properties.code === code)
        if (hit && hit.properties.borough !== wardsCouncil) setAnchor(anchorFromBorough(hit.properties.borough))
        setWardsTab('wards')
        setSelectedId(null)
        setHoverWardCode(null)
        setWardCode(code)
        if (hit) {
          framedWard.current = code
          frameWard(code, bboxOf(hit.geometry))
        }
        return
      }
      // Deselect (click the open row, or Esc after collapse): frame the council, as the lab does.
      // If an issue is still open, remember this explicit collapse so the issue-derived
      // expansion cannot re-assert itself.
      if (selectedIdRef.current) dismissedIssueWard.current = selectedIdRef.current
      setWardCode(null)
      framedWard.current = null
      if (wardsCouncil) setAnchor(anchorFromBorough(wardsCouncil))
      if (!councilWards.length) return
      const box = councilWards.reduce<[number, number, number, number]>(
        (acc, w) => [
          Math.min(acc[0], w.bbox[0]),
          Math.min(acc[1], w.bbox[1]),
          Math.max(acc[2], w.bbox[2]),
          Math.max(acc[3], w.bbox[3]),
        ],
        councilWards[0]!.bbox,
      )
      frameBox(box, 'council')
    },
    [allWards, wardsCouncil, councilWards, frameBox, frameWard],
  )

  const onNavigateWard = useCallback(
    (level: 'ward' | 'council' | 'london') => {
      holdWardFrame.current = false
      setHoverWardCode(null)
      if (level === 'ward' && selectedWard) {
        framedWard.current = null
        frameWard(selectedWard.code, selectedWard.bbox)
        return
      }
      if (level === 'council') {
        setWardCode(null)
        if (wardsCouncil) setAnchor(anchorFromBorough(wardsCouncil))
        const box = councilWards.reduce<[number, number, number, number] | null>((acc, w) => {
          const b = w.bbox
          if (!acc) return b
          return [Math.min(acc[0], b[0]), Math.min(acc[1], b[1]), Math.max(acc[2], b[2]), Math.max(acc[3], b[3])]
        }, null)
        if (box) frameBox(box, 'council')
        return
      }
      setWardCode(null)
      setAnchor(null)
      releasePlaceFrame()
      const map = mapRef.current
      if (!map) return
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      map.flyTo({
        center: [LONDON.longitude, LONDON.latitude],
        zoom: LONDON.zoom,
        pitch: LONDON.pitch,
        bearing: LONDON.bearing,
        duration: reduce ? 0 : 1400,
        essential: true,
      })
    },
    [selectedWard, wardsCouncil, councilWards, frameBox, frameWard, releasePlaceFrame],
  )

  const onPickCouncil = useCallback((name: string) => {
    holdWardFrame.current = false
    setAnchor(anchorFromBorough(name))
    setWardCode(null)
    setHoverWardCode(null)
    setSelectedId(null)
    setWardsTab('wards')
    framedWard.current = null
    if (!allWards) return
    const next = wardsForBorough(allWards, name)
    if (!next.length) return
    const box = next.reduce<[number, number, number, number]>(
      (acc, w) => [
        Math.min(acc[0], w.bbox[0]),
        Math.min(acc[1], w.bbox[1]),
        Math.max(acc[2], w.bbox[2]),
        Math.max(acc[3], w.bbox[3]),
      ],
      next[0]!.bbox,
    )
    frameBox(box, 'council')
  }, [allWards, frameBox])

  const wardsPlace: WardsPlaceState = {
    night: lightPreset === 'night',
    council: wardsCouncil,
    wards: councilWards,
    ward: selectedWard,
    hover: hoverWard,
    councils,
    onSelect: onSelectWard,
    onHover: setHoverWardCode,
    onNavigate: onNavigateWard,
    onCouncil: onPickCouncil,
    tab: wardsTab,
    onTab: setWardsTab,
    windowId,
    openToken: wardOpenToken,
  }

  useEffect(() => {
    if (!toast) return
    // Longer messages (the experts' simulated actions) stay up long enough to read.
    const timer = window.setTimeout(() => setToast(null), Math.max(2400, toast.length * 45))
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    return () => {
      buildingHighlightCleanup.current?.()
      buildingHighlightCleanup.current = null
    }
  }, [])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target
      const typing =
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')
      if (event.key === '/' && !typing) {
        event.preventDefault()
        searchRef.current?.focus()
      }
      if (event.key === 'Escape' && !document.querySelector('[data-photo-lightbox], [data-marker-fan]')) setSelectedId(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const handleBounds = useCallback((next: BBox) => {
    setBounds((current) => {
      if (!current) return next
      const same = current.every((value, index) => Math.abs(value - next[index]!) < 0.00001)
      return same ? current : next
    })
    setAnchor((current) => {
      if (!current || current.kind === 'borough' || holdPlace.current) return current
      // An open report holds its place while the camera flies to it.
      if (current.origin === 'issue' && selectedRef.current) return current
      // A searched place stays pinned through zooms and small pans. It lets go when the
      // centre of the map moves more than 1 km from the searched point (or on a new
      // search, an issue click, or a borough click, which replace the anchor directly).
      if (current.origin === 'search') {
        const centre = mapRef.current?.getCenter()
        const lng = centre?.lng ?? (next[0] + next[2]) / 2
        const lat = centre?.lat ?? (next[1] + next[3]) / 2
        return haversineMeters(lat, lng, current.latitude, current.longitude) > SEARCH_PIN_METERS ? null : current
      }
      const [west, south, east, north] = next
      const inside =
        current.longitude >= west &&
        current.longitude <= east &&
        current.latitude >= south &&
        current.latitude <= north
      return inside ? current : null
    })
  }, [])

  const toggleCategory = useCallback((category: IssueCategory) => {
    setFocus((current) => {
      if (current === 'all') return [category]
      const next = current.includes(category)
        ? current.filter((item) => item !== category)
        : [...current, category]
      if (next.length === 0 || next.length === ISSUE_CATEGORIES.length) return 'all'
      return next
    })
  }, [])

  const showAll = useCallback(() => setFocus('all'), [])

  // Fit camera when category focus changes (skip the initial mount).
  useEffect(() => {
    if (focusFitSkip.current) {
      focusFitSkip.current = false
      return
    }
    const map = mapRef.current
    if (!map) return
    const wide = window.matchMedia('(min-width: 768px)').matches
    const padding = chromePadding({ desktop: wide, issueOpen: Boolean(selectedId) })

    if (focus === 'all') {
      map.flyTo({
        center: [LONDON.longitude, LONDON.latitude],
        zoom: LONDON.zoom,
        bearing: LONDON.bearing,
        pitch: Math.max(map.getPitch(), LONDON.pitch),
        duration: motionDuration(1100),
        essential: true,
        curve: 1.3,
      })
      return
    }

    const visible = catalog.filter((issue) => categoryVisible(focus, issue.category))
    fitIssues(map, visible, {
      padding,
      maxZoom: 15,
      duration: motionDuration(1000),
      pitch: Math.max(map.getPitch(), 50),
    })
    // Intentionally only when focus changes — not when snaps hydrate.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus])

  const pinWardFromIssue = useCallback(
    (longitude: number, latitude: number) => {
      if (!allWards) return
      const hit = wardAt(allWards, longitude, latitude)
      holdWardFrame.current = true
      if (!hit) {
        framedWard.current = null
        setWardCode(null)
        return
      }
      // Set the guard before React applies wardCode so the frame effect cannot fly.
      framedWard.current = hit.properties.code
      setWardCode(hit.properties.code)
      setWardOpenToken((n) => n + 1)
    },
    [allWards],
  )

  const selectIssue = useCallback(
    (id: string | null) => {
      if (id) dismissedIssueWard.current = null
      setSelectedId(id)
      if (id) releasePlaceFrame()
      if (!id) {
        // Keep the resolved ward expanded; drop only the issue-origin pin, falling
        // back to that ward's council so the Wards tab still has a place.
        setAnchor((current) => {
          if (current?.origin !== 'issue') return current
          if (wardCode && allWards) {
            const hit = allWards.features.find((f) => f.properties.code === wardCode)
            if (hit) return anchorFromBorough(hit.properties.borough)
          }
          return null
        })
        return
      }
      const chosen = record.find((item) => item.id === id)
      if (chosen) {
        setAnchor(anchorFromIssue(chosen))
        pinWardFromIssue(chosen.longitude, chosen.latitude)
      }
      if (!window.matchMedia('(min-width: 768px)').matches) {
        setPanelOpen(false)
      }
      if (!chosen) return
      if (!mapRef.current) {
        // Map may still be loading (?issue= on a fresh page). A follow-up effect retries.
        focusedIssueCam.current = null
        return
      }
      // Bird's-eye on the report, centred in the clear map between the panels.
      focusIssueCamera(mapRef.current, chosen)
      focusedIssueCam.current = chosen.id
    },
    [record, releasePlaceFrame, pinWardFromIssue, wardCode, allWards],
  )

  // If the issue was selected before the map existed, focus it once the map is ready.
  // Do not re-run when switching Overview/Wards — that would steal the camera.
  useEffect(() => {
    if (!selectedId) {
      focusedIssueCam.current = null
      return
    }
    if (focusedIssueCam.current === selectedId) return
    const chosen = record.find((item) => item.id === selectedId)
    if (!chosen) return
    let tries = 0
    let timer = 0
    const tick = () => {
      if (focusedIssueCam.current === selectedId) return
      const map = mapRef.current
      if (map) {
        focusIssueCamera(map, chosen)
        focusedIssueCam.current = selectedId
        return
      }
      if (++tries < 60) timer = window.setTimeout(tick, 50)
    }
    timer = window.setTimeout(tick, 0)
    return () => window.clearTimeout(timer)
  }, [selectedId, record])

  // Wards load after the first paint; resolve the open issue once the polygons arrive.
  useEffect(() => {
    if (!selectedId || !allWards) return
    // An explicit collapse of this issue's ward must win until a new issue or ward is chosen.
    if (dismissedIssueWard.current === selectedId) return
    const issue = record.find((item) => item.id === selectedId)
    if (!issue) return
    const hit = wardAt(allWards, issue.longitude, issue.latitude)
    if (!hit) return
    if (wardCode === hit.properties.code) return
    holdWardFrame.current = true
    framedWard.current = hit.properties.code
    setWardCode(hit.properties.code)
    setWardOpenToken((n) => n + 1)
  }, [selectedId, allWards, record, wardCode])

  // Review links: ?issue=<id> opens that report's street on load; ?area=<borough name> opens that borough's report.
  const linkedIssue = useRef(false)
  useEffect(() => {
    if (linkedIssue.current) return
    const params = new URLSearchParams(window.location.search)
    const id = params.get('issue')
    if (!id) {
      linkedIssue.current = true
      const area = params.get('area')
      if (area && BOROUGHS.some((b) => b.name === area)) setAnchor(anchorFromBorough(area))
      return
    }
    if (!record.some((item) => item.id === id)) return
    linkedIssue.current = true
    selectIssue(id)
  }, [record, selectIssue])

  const clearPlaceHighlight = useCallback(() => {
    buildingHighlightCleanup.current?.()
    buildingHighlightCleanup.current = null
    setSearchPulse(null)
  }, [])

  const onPlace = useCallback(
    (place: PlaceResult) => {
      // The borough comes from the searched point itself (borough outlines), then the
      // result's own text, never from wherever the map was before. Null: outside London.
      const resolve = () => {
        const fromShape = boroughAt(place.longitude, place.latitude)
        return fromShape === undefined ? boroughFromText(`${place.title}, ${place.subtitle}`) : fromShape
      }
      const first = anchorFromSearchAt(place, resolve(), record)
      setAnchor(first)
      if (boroughAt(place.longitude, place.latitude) === undefined) {
        // Outlines still loading: refine once they arrive, if this search is still the current one.
        void loadBoroughShapes().then(() => {
          const borough = boroughAt(place.longitude, place.latitude) ?? null
          if (borough === first.boroughHint) return
          setAnchor((current) => (current?.key && current.key === first.key ? { ...anchorFromSearchAt(place, borough, record), key: first.key } : current))
        })
      }
      // Hold the place while the camera flies there, so in-flight frames can't unpin it.
      holdPlace.current = true
      const release = () => {
        holdPlace.current = false
      }
      const fallback = window.setTimeout(release, 4000)
      const gl = mapRef.current?.getMap()
      if (gl) {
        window.setTimeout(() => {
          gl.once('moveend', () => {
            window.clearTimeout(fallback)
            window.setTimeout(release, 250)
          })
        }, 50)
      }
      setToast(first.outside ? `${place.title} is outside London` : `Moved to ${place.title}`)
      setSelectedId(null)
      holdWardFrame.current = false
      setWardCode(null)
      releasePlaceFrame()
      clearPlaceHighlight()
      if (!window.matchMedia('(min-width: 768px)').matches) {
        setPanelOpen(false)
      }
      const map = mapRef.current
      if (!map) return

      const showPulse = () => {
        if (!placeAllowsSearchPulse(place.kind)) return
        setSearchPulse({
          longitude: place.longitude,
          latitude: place.latitude,
          key: `${place.id}-${Date.now()}`,
        })
      }

      // Footprint kinds: always centre on the place so the building stays on-screen.
      if (placeAllowsBuildingSelect(place.kind)) {
        const zoom = flyZoomForPlace(place.kind, place.zoom)
        map.flyTo({
          center: [place.longitude, place.latitude],
          zoom,
          pitch: Math.max(55, place.zoom >= 14 ? 58 : 55),
          duration: motionDuration(1600),
          essential: true,
          curve: 1.4,
        })
        const gl = map.getMap()
        buildingHighlightCleanup.current = selectBuildingTemporarily(
          gl,
          place.longitude,
          place.latitude,
          {
            durationMs: 4300,
            minZoom: 14,
            onSettled: showPulse,
          },
        )
        return
      }

      // Area / postcode kinds: existing fit or fly behaviour.
      const nearby = issuesNear(filtered, place.longitude, place.latitude, 1200)
      const wide = window.matchMedia('(min-width: 768px)').matches
      if (nearby.length >= 2) {
        fitIssues(map, nearby, {
          padding: chromePadding({ desktop: wide, issueOpen: false }),
          maxZoom: Math.min(15.5, Math.max(place.zoom, 14)),
          duration: motionDuration(1400),
          pitch: Math.max(48, place.zoom >= 14 ? 55 : 48),
        })
      } else {
        map.flyTo({
          center: [place.longitude, place.latitude],
          zoom: place.zoom,
          pitch: Math.max(48, place.zoom >= 14 ? 55 : 48),
          duration: motionDuration(1600),
          essential: true,
          curve: 1.4,
        })
      }

      if (placeAllowsSearchPulse(place.kind)) {
        const gl = map.getMap()
        const once = () => {
          gl.off('idle', once)
          showPulse()
        }
        if (gl.isMoving() || gl.isZooming()) {
          gl.once('moveend', () => gl.once('idle', once))
        } else {
          gl.once('idle', once)
        }
      }
    },
    [clearPlaceHighlight, filtered, record, releasePlaceFrame],
  )

  // Review links: ?q=<query>|<text the result must contain>, repeatable, run in order
  // (&gap=<ms> between them). Picks a Mapbox result just as the search box would.
  const linkedSearch = useRef(false)
  const onPlaceRef = useRef(onPlace)
  onPlaceRef.current = onPlace
  useEffect(() => {
    if (linkedSearch.current) return
    const params = new URLSearchParams(window.location.search)
    const runs = params.getAll('q')
    if (!runs.length) return
    const gap = Number(params.get('gap') ?? 7000)
    let cancelled = false
    const run = async () => {
      await loadBoroughShapes()
      for (let i = 0; i < runs.length && !cancelled; i++) {
        if (i > 0) await new Promise((resolve) => window.setTimeout(resolve, gap))
        const [query = '', must = ''] = runs[i]!.split('|')
        const session = newSearchSession()
        try {
          const found = await geocodePlaces(query, token, new AbortController().signal, session)
          const hit = found.find((p) => `${p.title} ${p.subtitle}`.toLowerCase().includes(must.toLowerCase())) ?? found[0]
          if (!hit || cancelled) continue
          const place = hit.mapboxId ? await retrievePlace(hit.mapboxId, token, session, hit) : hit
          if (!cancelled) onPlaceRef.current(place)
        } catch {
          // Review links are best effort.
        }
      }
    }
    // Marked as done only when it actually starts, so a StrictMode re-run doesn't skip it.
    const timer = window.setTimeout(() => {
      linkedSearch.current = true
      void run()
    }, 1500)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [token])

  const inView = bounds ? issuesInBounds(filtered, bounds) : []

  return (
    <main className={cn('map-shell relative h-dvh w-full overflow-hidden bg-[#0c0e12]', sheetOpen && 'has-sheet')}>
      <MapView
        token={token}
        issues={filtered}
        selectedId={selectedIssue?.id ?? null}
        desktop={desktop}
        lightPreset={lightPreset}
        heatOn={heatOn}
        highlightBorough={highlightBorough}
        wardBorough={wardsCouncil}
        highlightWardCode={selectedWard?.code ?? null}
        hoverWardCode={hoverWard?.code ?? null}
        pinCitizenTilt={!placeFrame}
        placeFrameLock={placeFrameLock}
        onSelectWard={(code) => onSelectWard(code)}
        onHoverWard={setHoverWardCode}
        searchPulse={searchPulse}
        mapRef={mapRef}
        onSelect={selectIssue}
        onSelectArea={(name) => {
          holdWardFrame.current = false
          setAnchor(anchorFromBorough(name))
          setSelectedId(null)
          setWardCode(null)
        }}
        onBounds={handleBounds}
        spokenIds={stage.highlightIds}
        relatedIds={stage.relatedIds}
        hotspots={stage.hotspots}
        windowDays={timeWindow.days}
        onTokenError={onTokenError}
        onBasemapBlocked={() => setBasemapNote(true)}
      />
      <div className="vignette pointer-events-none absolute inset-0 z-10" />

      <div className="pointer-events-none absolute top-3 left-1/2 z-30 w-[min(34rem,calc(100vw-1.5rem))] -translate-x-1/2 px-0 md:top-4">
        <div className="pointer-events-auto map-ui" data-chrome="search">
          <SearchBar token={token} inputRef={searchRef} onSelect={onPlace} />
        </div>
      </div>

      {/* Mobile: compact map controls stay top-right so they don't fight the bottom sheet. */}
      {!desktop && (
        <div className="pointer-events-none absolute top-3 right-3 z-20">
          <div className="pointer-events-auto map-ui">
            <MapControlsPanel
              layout="tower"
              mapRef={mapRef}
              lightPreset={lightPreset}
              onLightPreset={setLightPreset}
              heatOn={heatOn}
              onHeatOn={setHeatOn}
              onToast={setToast}
            />
          </div>
        </div>
      )}

      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col gap-2.5 overflow-visible p-3 md:bottom-0 md:left-0 md:w-[22.75rem] md:p-4">
        {!panelOpen && (
          <div className="pointer-events-auto map-ui flex flex-col items-start gap-1.5">
            <TimeWindowControl className="max-w-full" value={windowId} onChange={chooseWindow} />
          </div>
        )}
        <div className="pointer-events-none hidden min-h-0 flex-1 md:block">
          <div className="pointer-events-auto map-ui h-full" data-chrome={panelOpen ? 'left' : undefined}>
            {panelOpen ? (
              <PlaceReportCard
                className="h-full"
                understanding={shown}
                pending={!shown}
                onCollapse={() => setPanelOpen(false)}
                onCue={onCue}
                windowId={windowId}
                onWindowChange={chooseWindow}
                onToast={setToast}
                wards={wardsPlace}
              />
            ) : (
              <Button type="button" variant="paper" onClick={() => setPanelOpen(true)}>
                {shown?.place.name ?? 'London'} report
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Desktop: one legend card — labelled map controls above category chips, centered. */}
      {desktop && (
        <div
          // Fixed slot between the left and right panel columns, so the legend never
          // shifts or resizes when the issue panel opens or closes.
          className="pointer-events-none absolute right-[24.5rem] bottom-0 left-[22.75rem] z-30 flex justify-center py-4"
        >
          <div className="pointer-events-auto map-ui w-full max-w-[52rem]" data-chrome="legend">
            <MapLegendBar
              mapRef={mapRef}
              lightPreset={lightPreset}
              onLightPreset={setLightPreset}
              heatOn={heatOn}
              onHeatOn={setHeatOn}
              onToast={setToast}
              focus={focus}
              counts={counts}
              onToggle={toggleCategory}
              onShowAll={showAll}
            />
          </div>
        </div>
      )}

      {basemapNote && (
        <p className="pointer-events-none absolute bottom-4 left-1/2 z-30 max-w-md -translate-x-1/2 rounded-full border border-glass bg-paper/92 px-3.5 py-1.5 text-center text-xs text-ink shadow-panel md:left-[calc(50%+7rem)]">
          Street tiles are blocked for this token. The reports are still on the map.
        </p>
      )}

      <div className="pointer-events-none absolute bottom-36 left-3 z-30 md:bottom-[16.5rem] md:left-[24rem]">
      </div>

      {toast && (
        <div
          className="pointer-events-none absolute top-3 left-1/2 z-30 w-max max-w-[min(24rem,calc(100vw-1.5rem))] -translate-x-1/2 md:top-4 md:left-[calc(50%+8rem)]"
          aria-live="polite"
        >
          <p className="animate-rise rounded-[18px] bg-ink/92 px-3.5 py-1.5 text-center text-sm text-balance text-paper shadow-panel">
            {toast}
          </p>
        </div>
      )}

      {!desktop && !selectedIssue && !panelOpen && (
        <div className="absolute inset-x-0 bottom-0 z-20 flex flex-col gap-2 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="pointer-events-auto map-ui w-full">
            <CategoryFilter focus={focus} counts={counts} onToggle={toggleCategory} onShowAll={showAll} />
          </div>
          <Button type="button" variant="paper" className="self-start" onClick={() => setPanelOpen(true)}>
            Neighbourhood
          </Button>
        </div>
      )}

      {!desktop && panelOpen && (
        <div className="absolute inset-0 z-30">
          <button
            type="button"
            className="absolute inset-0 bg-[#0c0e12]/45"
            aria-label="Close neighbourhood summary"
            onClick={() => setPanelOpen(false)}
          />
          <div className="absolute inset-x-0 bottom-0 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <PlaceReportCard
              sheet
              understanding={shown}
              pending={!shown}
              onCollapse={() => setPanelOpen(false)}
              onCue={onCue}
              windowId={windowId}
              onWindowChange={chooseWindow}
              onToast={setToast}
              wards={wardsPlace}
            />
          </div>
        </div>
      )}

      {selectedIssue && similar && (
        <div
          data-chrome="issue"
          className="absolute inset-x-0 bottom-0 z-40 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:inset-x-auto md:top-4 md:right-4 md:bottom-4 md:w-[23.5rem] md:p-0"
        >
          <IssueCard
            issue={selectedIssue}
            similarCount={similar.count}
            nearest={similar.nearest}
            onClose={() => setSelectedId(null)}
            onFocusNearest={(issue) => selectIssue(issue.id)}
            onToast={setToast}
          />
        </div>
      )}

      <div className="sr-only" aria-live="polite">
        {bounds
          ? `${inView.length} reports in view.`
          : 'Map is loading.'}
      </div>
      <ul className="sr-only">
        {inView.slice(0, 8).map((issue) => (
          <li key={issue.id}>
            <button type="button" onClick={() => selectIssue(issue.id)}>
              {issue.title}, {issue.borough}
            </button>
          </li>
        ))}
      </ul>
    </main>
  )
}
