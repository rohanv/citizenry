import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import MapCanvas, {
  AttributionControl,
  Layer,
  Marker,
  Source,
  type MapRef,
} from 'react-map-gl/mapbox'
import type { BBox, FeatureCollection, Point } from 'geojson'
import Supercluster from 'supercluster'
import 'mapbox-gl/dist/mapbox-gl.css'
import {
  BUILDING_HIGHLIGHT_COLOR,
  BUILDING_SELECT_COLOR,
  LONDON,
  LONDON_MAP_STYLE,
  LONDON_MAX_BOUNDS,
  basemapConfig,
  type BasemapLight,
} from '@/data/london'
import { ClusterMarker } from '@/components/ClusterMarker'
import { IssueMarker, type IssueMarkerLook } from '@/components/IssueMarker'
import { FanOverlay, StackMarker, type FanMember } from '@/components/MarkerStack'
import { livingCue } from '@/lib/livingMap'
import { ageInDays } from '@/lib/place/window'
import { isMapboxAuthError } from '@/lib/mapbox'
import { motionDuration } from '@/lib/motion'
import { onFullscreenChange } from '@/lib/fullscreen'
import { fanLayout, groupByScreenDistance, STACK_DISTANCE_PX } from '@/lib/map/overlap'
import type { Issue, IssueCategory, IssueSeverity } from '@/types/issue'
import { basemap3dSuppressed } from '@/lib/visual3d/wardTilt'
import {
  HOVER_FILL,
  HOVER_LINE,
  SEL_FILL,
  SEL_LINE,
  SEL_LINE_FAINT,
  wardGlow,
  wardGridLine,
} from '@/lib/wards/wardMapStyle'

interface PointProps {
  issueId: string
  category: IssueCategory
}

interface ClusterAgg {
  counts: Record<string, number>
}

function isCluster(
  properties: PointProps | (ClusterAgg & { cluster?: boolean }) | null,
): properties is ClusterAgg & { cluster: true; cluster_id: number; point_count: number } {
  return Boolean(properties && 'cluster' in properties && properties.cluster)
}

const SEVERITY_WEIGHT: Record<IssueSeverity, number> = {
  low: 0.45,
  medium: 0.75,
  high: 1,
}

interface FanState {
  ids: string[]
  longitude: number
  latitude: number
  /** Camera when the fan opened; any real camera change collapses it. */
  zoom: number
  bearing: number
  pitch: number
  x: number
  y: number
  flip: boolean
  stackKey: string
  selectedAtOpen: string | null
}

/** Screen-depth z-order: nearer markers (lower on screen in pitched view) draw on top. */
function depthZ(y: number): number {
  return 10 + Math.max(0, Math.min(3000, Math.round(y)))
}
const SELECTED_Z = 5000

function boroughNameVariants(name: string | null | undefined): string[] {
  if (!name) return []
  const clean = name.replace(/\s+and nearby$/i, '').trim()
  if (!clean || clean === 'Greater London' || clean === 'London' || clean === 'Open map') return []
  const variants = new Set<string>([clean])
  if (clean === 'Westminster') variants.add('City of Westminster')
  if (clean === 'City of Westminster') variants.add('Westminster')
  return [...variants]
}


const LONDON_INITIAL_VIEW = {
  longitude: LONDON.longitude,
  latitude: LONDON.latitude,
  zoom: LONDON.zoom,
  bearing: LONDON.bearing,
  pitch: LONDON.pitch,
}

export function MapView({
  token,
  issues,
  selectedId,
  desktop,
  lightPreset,
  heatOn,
  highlightBorough,
  wardBorough = null,
  highlightWardCode = null,
  hoverWardCode = null,
  pinCitizenTilt = true,
  placeFrameLock,
  searchPulse,
  mapRef,
  onSelect,
  onSelectArea,
  onSelectWard,
  onHoverWard,
  onBounds,
  spokenIds = [],
  relatedIds = [],
  hotspots = [],
  windowDays = 183,
  onTokenError,
  onBasemapBlocked,
}: {
  token: string
  issues: readonly Issue[]
  selectedId: string | null
  desktop: boolean
  lightPreset: BasemapLight
  heatOn: boolean
  highlightBorough: string | null
  /** Council whose ward grid is drawn (lab behaviour). Null = no ward grid. */
  wardBorough?: string | null
  highlightWardCode?: string | null
  hoverWardCode?: string | null
  /** When false, do not restore the pitched Citizen camera (a ward or council is framed). */
  pinCitizenTilt?: boolean
  /** Synchronous lock set before a ward/council fitBounds so tilt restore cannot cancel the flight. */
  placeFrameLock?: RefObject<boolean>
  /** Brief amber bearings cue at the searched place (Address/Place/Station/Postcode). */
  searchPulse: { longitude: number; latitude: number; key: string } | null
  mapRef: RefObject<MapRef | null>
  onSelect: (id: string | null) => void
  /** Borough polygon click. The name matches the GeoJSON `name` property. */
  onSelectArea?: (name: string) => void
  onSelectWard?: (code: string) => void
  onHoverWard?: (code: string | null) => void
  onBounds: (bounds: BBox) => void
  spokenIds?: readonly string[]
  relatedIds?: readonly string[]
  hotspots?: readonly { id: string; longitude: number; latitude: number }[]
  /** Observations older than about half this window draw quieter. */
  windowDays?: number
  onTokenError: () => void
  onBasemapBlocked: () => void
}) {
  const skipMapClick = useRef(false)
  const holdCitizenCamera = useRef(true)
  const pinCitizenTiltRef = useRef(pinCitizenTilt)
  pinCitizenTiltRef.current = pinCitizenTilt
  const holdTilt = () =>
    holdCitizenCamera.current && pinCitizenTiltRef.current && !placeFrameLock?.current
  const [ready, setReady] = useState(false)
  const [lifeNow, setLifeNow] = useState(() => Date.now())
  const [bounds, setBounds] = useState<BBox | null>(null)
  const [zoom, setZoom] = useState<number>(LONDON.zoom)
  const [pulseOpacity, setPulseOpacity] = useState(0)
  const [viewState, setViewState] = useState<{
    longitude: number
    latitude: number
    zoom: number
    bearing: number
    pitch: number
  }>({
    longitude: LONDON.longitude,
    latitude: LONDON.latitude,
    zoom: LONDON.zoom,
    bearing: LONDON.bearing,
    pitch: LONDON.pitch,
  })

  type ViewState = typeof viewState
  // Bail out of no-op camera updates (resize emits `move` with an unchanged
  // camera) so markers are not re-rendered for nothing.
  const syncView = (next: ViewState) =>
    setViewState((prev) =>
      prev.longitude === next.longitude &&
      prev.latitude === next.latitude &&
      prev.zoom === next.zoom &&
      prev.bearing === next.bearing &&
      prev.pitch === next.pitch
        ? prev
        : next,
    )
  // Canvas size changes move markers on screen without moving the camera, so
  // re-group them once per frame of resizing, not on every resize callback.
  const [sizeTick, setSizeTick] = useState(0)
  const sizeFrame = useRef(0)
  const onCanvasResize = () => {
    if (sizeFrame.current) return
    sizeFrame.current = requestAnimationFrame(() => {
      sizeFrame.current = 0
      setSizeTick((n) => n + 1)
    })
  }
  useEffect(() => () => cancelAnimationFrame(sizeFrame.current), [])

  // Fullscreen (gallery video) resizes the window twice with an animation in
  // Safari. While anything is fullscreen the map is hidden: stop re-projecting
  // markers, then after exit wait for the window to settle and resize the map
  // once, undo any scroll the browser applied to the overflow-hidden shell,
  // and re-project once.
  const fullscreenActive = useRef(false)
  useEffect(() => {
    if (!ready) return
    let frame = 0
    let timer = 0
    let settling = false
    // Safari animates the exit: keep waiting until the window stops resizing.
    const onWindowResize = () => {
      if (settling) settle()
    }
    window.addEventListener('resize', onWindowResize)
    const settle = () => {
      settling = true
      cancelAnimationFrame(frame)
      window.clearTimeout(timer)
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          timer = window.setTimeout(() => {
            settling = false
            fullscreenActive.current = false
            const map = mapRef.current?.getMap()
            if (!map) return
            for (const el of [document.scrollingElement, map.getContainer().closest('main')]) {
              if (el && (el.scrollTop || el.scrollLeft)) el.scrollTo(0, 0)
            }
            map.resize()
            const c = map.getCenter()
            syncView({ longitude: c.lng, latitude: c.lat, zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() })
            setSizeTick((n) => n + 1)
            readView(map, map.getZoom())
          }, 200)
        })
      })
    }
    const off = onFullscreenChange((active) => {
      if (active) {
        cancelAnimationFrame(frame)
        window.clearTimeout(timer)
        settling = false
        fullscreenActive.current = true
      } else settle()
    })
    return () => {
      off()
      window.removeEventListener('resize', onWindowResize)
      cancelAnimationFrame(frame)
      window.clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, mapRef])

  useEffect(() => {
    // Standard can emit a flat camera long after load — hold Citizen tilt until the user pitches/rotates.
    holdCitizenCamera.current = true
  }, [])

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const id = window.setInterval(() => {
      if (!document.hidden) setLifeNow(Date.now())
    }, 14_000)
    return () => window.clearInterval(id)
  }, [])

  const byId = useMemo(() => new Map(issues.map((issue) => [issue.id, issue])), [issues])

  const index = useMemo(() => {
    const cluster = new Supercluster<PointProps, ClusterAgg>({
      radius: 64,
      maxZoom: 16,
      minPoints: 3,
      map: (props) => ({ counts: { [props.category]: 1 } }),
      reduce: (accumulated, props) => {
        const next: Record<string, number> = { ...accumulated.counts }
        for (const key of Object.keys(props.counts)) {
          next[key] = (next[key] ?? 0) + (props.counts[key] ?? 0)
        }
        accumulated.counts = next
      },
    })
    cluster.load(
      issues.map((issue) => ({
        type: 'Feature' as const,
        geometry: {
          type: 'Point' as const,
          coordinates: [issue.longitude, issue.latitude],
        },
        properties: { issueId: issue.id, category: issue.category },
      })),
    )
    return cluster
  }, [issues])

  const features = useMemo(() => {
    if (!bounds) return []
    return index.getClusters(bounds, Math.round(zoom))
  }, [bounds, index, zoom])

  const clusterEmphasis = useMemo(() => {
    const result = new Map<number, 'spoken' | 'related'>()
    if (spokenIds.length === 0 && relatedIds.length === 0) return result
    const spoken = new Set(spokenIds)
    const related = new Set(relatedIds)
    for (const feature of features) {
      if (!isCluster(feature.properties)) continue
      const leaves = index.getLeaves(feature.properties.cluster_id, 400)
      let relatedHit = false
      for (const leaf of leaves) {
        const id = leaf.properties.issueId
        if (spoken.has(id)) {
          result.set(feature.properties.cluster_id, 'spoken')
          relatedHit = false
          break
        }
        if (related.has(id)) relatedHit = true
      }
      if (relatedHit) result.set(feature.properties.cluster_id, 'related')
    }
    return result
  }, [features, index, relatedIds, spokenIds])

  const heatData = useMemo<FeatureCollection<Point>>(() => {
    return {
      type: 'FeatureCollection',
      features: issues.map((issue) => ({
        type: 'Feature',
        geometry: {
          type: 'Point',
          coordinates: [issue.longitude, issue.latitude],
        },
        properties: {
          weight: SEVERITY_WEIGHT[issue.severity],
        },
      })),
    }
  }, [issues])

  const pulseData = useMemo<FeatureCollection<Point> | null>(() => {
    if (!searchPulse) return null
    return {
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: {
            type: 'Point',
            coordinates: [searchPulse.longitude, searchPulse.latitude],
          },
          properties: {},
        },
      ],
    }
  }, [searchPulse])

  useEffect(() => {
    if (!searchPulse) {
      setPulseOpacity(0)
      return
    }
    const fadeInMs = 500
    const holdMs = 3000
    const fadeOutMs = 800
    const peak = 1
    const started = performance.now()
    let frame = 0

    const easeInOut = (t: number) =>
      t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2

    const tick = (now: number) => {
      const elapsed = now - started
      let opacity = 0
      if (elapsed < fadeInMs) {
        opacity = peak * easeInOut(elapsed / fadeInMs)
      } else if (elapsed < fadeInMs + holdMs) {
        opacity = peak
      } else if (elapsed < fadeInMs + holdMs + fadeOutMs) {
        const u = (elapsed - fadeInMs - holdMs) / fadeOutMs
        opacity = peak * (1 - easeInOut(u))
      } else {
        setPulseOpacity(0)
        return
      }
      setPulseOpacity(opacity)
      frame = requestAnimationFrame(tick)
    }
    setPulseOpacity(0)
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [searchPulse])

  const spokenSet = useMemo(() => new Set(spokenIds), [spokenIds])
  const relatedSet = useMemo(() => new Set(relatedIds), [relatedIds])
  const lookFor = (issue: Issue): Omit<IssueMarkerLook, 'issue'> => ({
    selected: issue.id === selectedId,
    cue: livingCue(issue, lifeNow, issue.id === selectedId),
    spoken: spokenSet.has(issue.id),
    related: relatedSet.has(issue.id),
    older: ageInDays(issue.dateReported, lifeNow) > windowDays * 0.55,
  })

  const [fan, setFan] = useState<FanState | null>(null)
  const mapInstance = ready ? mapRef.current : null

  // Project the individual markers in view and group any that would cover each other.
  // Recomputed with the camera (viewState) so it adapts to zoom, pitch and bearing.
  const markerLayout = useMemo(() => {
    const leaves: { issue: Issue; x: number; y: number }[] = []
    for (const feature of features) {
      if (isCluster(feature.properties)) continue
      if (!feature.properties || !('issueId' in feature.properties)) continue
      const issue = byId.get(feature.properties.issueId)
      if (!issue) continue
      let x = Number.NaN
      let y = Number.NaN
      if (mapInstance) {
        const p = mapInstance.project([issue.longitude, issue.latitude])
        x = p.x
        y = p.y
      }
      leaves.push({ issue, x, y })
    }
    if (!mapInstance) return leaves.map((leaf) => [leaf])
    // Stack tops: the selected report, then spoken ones, then the nearest on screen.
    const priority = (i: number) => {
      const leaf = leaves[i]!
      if (leaf.issue.id === selectedId) return 1e7
      return (spokenSet.has(leaf.issue.id) ? 1e6 : 0) + leaf.y
    }
    const groups = groupByScreenDistance(
      leaves.map((leaf) => ({ id: leaf.issue.id, x: leaf.x, y: leaf.y })),
      STACK_DISTANCE_PX,
      priority,
    )
    return groups.map((group) => group.map((i) => leaves[i]!))
    // viewState (camera) and sizeTick (canvas size) drive re-projection.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [features, byId, mapInstance, viewState, sizeTick, selectedId, spokenSet])

  // The fan is live only while the camera, selection and filtered members are unchanged.
  const fanMembers: FanMember[] | null = (() => {
    if (!fan || !mapInstance) return null
    if (fan.selectedAtOpen !== selectedId) return null
    // Compare against the live camera (not React state) so it matches what openFan recorded.
    if (
      Math.abs(mapInstance.getZoom() - fan.zoom) > 0.02 ||
      Math.abs(mapInstance.getBearing() - fan.bearing) > 0.5 ||
      Math.abs(mapInstance.getPitch() - fan.pitch) > 0.5
    ) {
      return null
    }
    const centre = mapInstance.project([fan.longitude, fan.latitude])
    if (Math.hypot(centre.x - fan.x, centre.y - fan.y) > 6) return null
    const members: FanMember[] = []
    for (const id of fan.ids) {
      const issue = byId.get(id)
      if (!issue) continue
      const p = mapInstance.project([issue.longitude, issue.latitude])
      members.push({ issue, tx: Math.round(p.x - centre.x), ty: Math.round(p.y - centre.y) })
    }
    return members.length >= 2 ? members : null
  })()
  const fanIds = fanMembers ? new Set(fanMembers.map((m) => m.issue.id)) : null

  function openFan(stackKey: string, group: readonly { issue: Issue; x: number; y: number }[]) {
    armMapClickGuard()
    const map = mapRef.current
    if (!map) return
    // Fan out from the stack top, where the user clicked.
    const top = group[0]!
    const centre = { lng: top.issue.longitude, lat: top.issue.latitude }
    const live = map.project([centre.lng, centre.lat])
    const cx = live.x
    const cy = live.y
    // Order members so leader lines do not cross: left-to-right for an arc,
    // clockwise from twelve o'clock for a ring.
    const clockwise = (m: { x: number; y: number }) =>
      (Math.atan2(m.y - cy, m.x - cx) + Math.PI / 2 + 2 * Math.PI) % (2 * Math.PI)
    const ordered = [...group].sort((a, b) =>
      group.length <= 3 ? a.x - b.x || a.y - b.y : clockwise(a) - clockwise(b),
    )
    const radius = fanLayout(group.length).radius
    setFan({
      ids: ordered.map((m) => m.issue.id),
      longitude: centre.lng,
      latitude: centre.lat,
      zoom: map.getZoom(),
      bearing: map.getBearing(),
      pitch: map.getPitch(),
      x: cx,
      y: cy,
      flip: group.length <= 3 && cy < radius + 110,
      stackKey,
      selectedAtOpen: selectedId,
    })
  }

  function closeFan(restoreFocus: boolean) {
    const key = fan?.stackKey
    setFan(null)
    if (restoreFocus && key) {
      requestAnimationFrame(() => {
        document
          .querySelector<HTMLButtonElement>(`[data-stack-key="${CSS.escape(key)}"]`)
          ?.focus({ preventScroll: true })
      })
    }
  }

  const highlightNames = useMemo(() => boroughNameVariants(highlightBorough), [highlightBorough])
  const { fillGlow, lineGlow } = wardGlow(lightPreset)
  const gridLine = wardGridLine(lightPreset)
  const engaged = Boolean(wardBorough)
  // When a ward is selected, drop the council fill and fade its outline — same as the lab.
  const councilFillFilter =
    highlightWardCode || highlightNames.length === 0
      ? (['==', ['get', 'name'], ''] as never)
      : (['in', ['get', 'name'], ['literal', highlightNames]] as never)

  useEffect(() => {
    if (!ready) return
    const map = mapRef.current
    if (!map) return
    // fitBounds sets its own padding; overwriting it here would snap the framed ward off-centre.
    if (!placeFrameLock?.current) {
      map.setPadding(
        desktop
          ? { top: 24, bottom: 24, left: 380, right: 20 }
          : { top: 168, bottom: 88, left: 10, right: 10 },
      )
    }
    if (holdTilt() && !map.isMoving() && map.getPitch() < 20) {
      map.jumpTo({ pitch: LONDON.pitch, bearing: LONDON.bearing })
    }
  }, [desktop, mapRef, ready])

  useEffect(() => {
    if (!ready) return
    const map = mapRef.current
    if (!map) return
    try {
      map.setConfigProperty('basemap', 'lightPreset', lightPreset)
      map.setConfigProperty('basemap', 'theme', 'default')
      map.setConfigProperty('basemap', 'show3dObjects', !basemap3dSuppressed())
      map.setConfigProperty('basemap', 'show3dLandmarks', false)
      map.setConfigProperty('basemap', 'colorBuildingSelect', BUILDING_SELECT_COLOR)
      map.setConfigProperty('basemap', 'colorBuildingHighlight', BUILDING_HIGHLIGHT_COLOR)
    } catch {
      try {
        map.setConfig('basemap', { ...withTiltBuildings(basemapConfig(lightPreset)).basemap })
      } catch {
        // Style may still be settling.
      }
    }
  }, [lightPreset, mapRef, ready])

  function publish(nextBounds: BBox, nextZoom: number) {
    setBounds(nextBounds)
    setZoom(nextZoom)
    onBounds(nextBounds)
  }

  function readView(
    target: { getBounds: () => { getWest(): number; getSouth(): number; getEast(): number; getNorth(): number } | null },
    nextZoom: number,
  ) {
    const box = target.getBounds()
    if (!box) return
    publish([box.getWest(), box.getSouth(), box.getEast(), box.getNorth()], nextZoom)
  }

  function armMapClickGuard() {
    skipMapClick.current = true
    queueMicrotask(() => {
      skipMapClick.current = false
    })
  }

  function zoomCluster(clusterId: number, longitude: number, latitude: number) {
    armMapClickGuard()
    const current = mapRef.current?.getZoom() ?? zoom
    let expansion = current + 2
    try {
      expansion = index.getClusterExpansionZoom(clusterId)
    } catch {
      expansion = current + 2
    }
    // easeTo (not flyTo): a short hop has no zoom-out/zoom-in arc, and a
    // repeat click mid-animation continues smoothly from the current camera.
    mapRef.current?.easeTo({
      center: [longitude, latitude],
      zoom: Math.min(17, Math.max(expansion, current + 0.8)),
      pitch: Math.max(mapRef.current.getPitch(), 52),
      duration: motionDuration(650),
      easing: (t) => 1 - Math.pow(1 - t, 3),
      essential: true,
    })
  }

  function withTiltBuildings<T extends { basemap: Record<string, unknown> }>(c: T): T {
    return basemap3dSuppressed() ? { ...c, basemap: { ...c.basemap, show3dObjects: false } } : c
  }

  const boroughFilter =
    highlightNames.length > 0
      ? (['in', ['get', 'name'], ['literal', highlightNames]] as never)
      : (['==', ['get', 'name'], ''] as never)

  return (
    <div className="absolute inset-0 isolate">
      <MapCanvas
        ref={mapRef}
        mapboxAccessToken={token}
        mapStyle={LONDON_MAP_STYLE}
        config={withTiltBuildings(basemapConfig(lightPreset))}
        initialViewState={LONDON_INITIAL_VIEW}
        minZoom={9.2}
        maxZoom={18}
        maxBounds={LONDON_MAX_BOUNDS}
        projection="mercator"
        dragRotate
        pitchWithRotate
        touchPitch
        touchZoomRotate
        keyboard
        maxPitch={68}
        attributionControl={false}
        logoPosition="bottom-right"
        style={{ width: '100%', height: '100%' }}
        onLoad={(event) => {
          const map = event.target
          try {
            map.setConfigProperty('basemap', 'lightPreset', lightPreset)
            map.setConfigProperty('basemap', 'theme', 'default')
            map.setConfigProperty('basemap', 'show3dObjects', !basemap3dSuppressed())
            map.setConfigProperty('basemap', 'show3dLandmarks', false)
            map.setConfigProperty('basemap', 'colorBuildingSelect', BUILDING_SELECT_COLOR)
            map.setConfigProperty('basemap', 'colorBuildingHighlight', BUILDING_HIGHLIGHT_COLOR)
          } catch {
            // Constructor config may already be applied.
          }
          try {
            map.setProjection('mercator')
          } catch {
            // Projection may already be mercator.
          }
          holdCitizenCamera.current = true
          const keepTilt = () => {
            if (!holdTilt()) return
            // Never correct the camera mid-flight — that fights the animation and shakes.
            if (map.isMoving() || map.getPitch() >= 20) return
            map.jumpTo({ pitch: LONDON.pitch, bearing: LONDON.bearing })
          }
          const idleKeep = () => {
            keepTilt()
            if (holdCitizenCamera.current) map.once('idle', idleKeep)
          }
          map.once('idle', idleKeep)
          for (const ms of [500, 1500, 4000, 8000, 12000]) {
            window.setTimeout(keepTilt, ms)
          }
          setReady(true)
          readView(map, map.getZoom())
          // Review / screenshot scripts (same idea as the lab's __wardsMap).
          Object.assign(window, { __explorerMap: map })
        }}
        onResize={onCanvasResize}
        onMove={(event) => {
          // Hidden behind fullscreen: catch up once on exit instead.
          if (fullscreenActive.current) return
          const next = event.viewState
          syncView({
            longitude: next.longitude,
            latitude: next.latitude,
            zoom: next.zoom,
            bearing: next.bearing,
            pitch: next.pitch,
          })
          readView(event.target, next.zoom)
        }}
        onMoveEnd={(event) => {
          if (!holdTilt()) return
          const map = event.target
          if (event.viewState.pitch < 20 && !map.isMoving()) {
            map.easeTo({ pitch: LONDON.pitch, bearing: LONDON.bearing, duration: motionDuration(400) })
          }
        }}
        onPitchStart={() => {
          holdCitizenCamera.current = false
        }}
        onRotateStart={() => {
          holdCitizenCamera.current = false
        }}
        onMouseMove={(event) => {
          if (!onHoverWard || !wardBorough) {
            event.target.getCanvas().style.cursor = event.features?.length ? 'pointer' : ''
            return
          }
          try {
            const hit = event.target.queryRenderedFeatures(event.point, { layers: ['ward-hit'] })
            const code = hit[0]?.properties?.code
            if (typeof code === 'string' && code) {
              onHoverWard(code)
              event.target.getCanvas().style.cursor = 'pointer'
              return
            }
          } catch {
            // Ward layer may not be ready yet.
          }
          onHoverWard(null)
          try {
            const area = event.target.queryRenderedFeatures(event.point, { layers: ['borough-fill'] })
            event.target.getCanvas().style.cursor = area[0]?.properties?.name ? 'pointer' : ''
          } catch {
            event.target.getCanvas().style.cursor = ''
          }
        }}
        onMouseLeave={() => onHoverWard?.(null)}
        onClick={(event) => {
          if (skipMapClick.current) return
          if (fanMembers) {
            closeFan(false)
            return
          }
          if (onSelectWard && wardBorough) {
            try {
              const hit = event.target.queryRenderedFeatures(event.point, { layers: ['ward-hit'] })
              const code = hit[0]?.properties?.code
              if (typeof code === 'string' && code) {
                onSelectWard(code)
                return
              }
            } catch {
              // The ward layer may not be ready on the first click.
            }
          }
          try {
            const hit = event.target.queryRenderedFeatures(event.point, { layers: ['borough-fill'] })
            const name = hit[0]?.properties?.name
            if (typeof name === 'string' && name) {
              onSelectArea?.(name)
              return
            }
          } catch {
            // The borough layer may not be ready on the first click.
          }
          onSelect(null)
        }}
        onError={(event) => {
          const failure = event.error as { message?: string; status?: number }
          if (isMapboxAuthError(failure)) {
            onTokenError()
            return
          }
          if (failure.status === 403 || /forbidden/i.test(failure.message ?? '')) {
            onBasemapBlocked()
          }
        }}
      >
        <AttributionControl position="bottom-right" compact />

        <Source id="london-boroughs" type="geojson" data="/geo/london-boroughs.geojson">
          <Layer
            id="borough-fill"
            type="fill"
            slot="bottom"
            paint={{
              'fill-color': 'rgba(28, 25, 21, 0.05)',
              'fill-opacity': 1,
            }}
          />
          <Layer
            id="borough-line"
            type="line"
            slot="bottom"
            paint={{
              'line-color': 'rgba(28, 25, 21, 0.28)',
              'line-width': 1,
              'line-opacity': 0.9,
            }}
          />
          <Layer
            id="borough-highlight-fill"
            type="fill"
            slot="bottom"
            filter={councilFillFilter}
            paint={{
              'fill-color': SEL_FILL,
              'fill-opacity': 1,
              ...fillGlow,
            }}
          />
          <Layer
            id="borough-highlight-line"
            type="line"
            slot="middle"
            filter={boroughFilter}
            paint={{
              'line-color': highlightWardCode ? SEL_LINE_FAINT : SEL_LINE,
              'line-width': highlightWardCode ? 1.2 : 1.6,
              'line-opacity': 0.95,
              ...lineGlow,
            }}
          />
        </Source>

        <Source id="london-wards" type="geojson" data="/geo/london-wards.geojson">
          <Layer
            id="ward-hit"
            type="fill"
            slot="bottom"
            filter={['==', ['get', 'borough'], wardBorough ?? ''] as never}
            paint={{ 'fill-color': 'rgba(0,0,0,0)' }}
          />
          <Layer
            id="ward-grid"
            type="line"
            slot="bottom"
            filter={['==', ['get', 'borough'], wardBorough ?? ''] as never}
            paint={{ 'line-color': gridLine, 'line-width': 0.8, 'line-opacity': engaged ? 1 : 0 }}
          />
          <Layer
            id="ward-hover-fill"
            type="fill"
            slot="bottom"
            filter={['==', ['get', 'code'], hoverWardCode && hoverWardCode !== highlightWardCode ? hoverWardCode : ''] as never}
            paint={{ 'fill-color': HOVER_FILL, ...fillGlow }}
          />
          <Layer
            id="ward-hover-line"
            type="line"
            slot="middle"
            filter={['==', ['get', 'code'], hoverWardCode && hoverWardCode !== highlightWardCode ? hoverWardCode : ''] as never}
            paint={{ 'line-color': HOVER_LINE, 'line-width': 1.4, 'line-dasharray': [2, 1.5], ...lineGlow }}
          />
          <Layer
            id="ward-highlight-fill"
            type="fill"
            slot="bottom"
            filter={['==', ['get', 'code'], highlightWardCode ?? ''] as never}
            paint={{ 'fill-color': SEL_FILL, 'fill-opacity': 1, ...fillGlow }}
          />
          <Layer
            id="ward-highlight-line"
            type="line"
            slot="middle"
            filter={['==', ['get', 'code'], highlightWardCode ?? ''] as never}
            paint={{ 'line-color': SEL_LINE, 'line-width': 1.6, 'line-opacity': 0.95, ...lineGlow }}
          />
        </Source>


        {pulseData && pulseOpacity > 0.02 && (
          <Source id="search-pulse" type="geojson" data={pulseData}>
            <Layer
              id="search-pulse-halo"
              type="circle"
              slot="top"
              paint={{
                'circle-radius': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  14,
                  22,
                  16,
                  34,
                  18,
                  44,
                ],
                'circle-color': 'rgba(52, 211, 153, 0.32)',
                'circle-opacity': pulseOpacity * 0.9,
                'circle-blur': 0.45,
              }}
            />
            <Layer
              id="search-pulse-ring"
              type="circle"
              slot="top"
              paint={{
                'circle-radius': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  14,
                  12,
                  16,
                  17,
                  18,
                  22,
                ],
                'circle-color': 'rgba(52, 211, 153, 0.14)',
                'circle-opacity': pulseOpacity,
                'circle-stroke-color': 'rgba(110, 231, 183, 1)',
                'circle-stroke-width': 3,
                'circle-stroke-opacity': pulseOpacity,
              }}
            />
            <Layer
              id="search-pulse-core"
              type="circle"
              slot="top"
              paint={{
                'circle-radius': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  14,
                  4.5,
                  16,
                  6,
                  18,
                  7.5,
                ],
                'circle-color': 'rgba(52, 211, 153, 1)',
                'circle-opacity': pulseOpacity,
                'circle-stroke-color': 'rgba(255, 255, 255, 0.85)',
                'circle-stroke-width': 1.5,
                'circle-stroke-opacity': pulseOpacity,
              }}
            />
          </Source>
        )}

        {searchPulse && pulseOpacity > 0.02 && (
          <Marker
            longitude={searchPulse.longitude}
            latitude={searchPulse.latitude}
            anchor="center"
            style={{ zIndex: 8000, pointerEvents: 'none' }}
          >
            <div
              className="search-pulse-marker"
              style={{ opacity: Math.min(1, pulseOpacity + 0.15) }}
              aria-hidden
            >
              <span className="search-pulse-marker__ring" />
              <span className="search-pulse-marker__ring search-pulse-marker__ring--delayed" />
              <span className="search-pulse-marker__core" />
            </div>
          </Marker>
        )}

        {heatOn && (
          <Source id="issues-heat" type="geojson" data={heatData}>
            <Layer
              id="issues-heatmap"
              type="heatmap"
              slot="middle"
              maxzoom={14}
              paint={{
                'heatmap-weight': ['interpolate', ['linear'], ['get', 'weight'], 0.4, 0.4, 1, 1],
                'heatmap-intensity': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  9,
                  0.55,
                  12,
                  1.15,
                  14,
                  1.6,
                ],
                'heatmap-color': [
                  'interpolate',
                  ['linear'],
                  ['heatmap-density'],
                  0,
                  'rgba(0,0,0,0)',
                  0.15,
                  'rgba(255, 214, 170, 0.35)',
                  0.35,
                  'rgba(255, 170, 90, 0.55)',
                  0.55,
                  'rgba(255, 120, 70, 0.7)',
                  0.75,
                  'rgba(240, 80, 55, 0.82)',
                  1,
                  'rgba(210, 50, 45, 0.9)',
                ],
                'heatmap-radius': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  9,
                  18,
                  11,
                  28,
                  13,
                  38,
                ],
                'heatmap-opacity': [
                  'interpolate',
                  ['linear'],
                  ['zoom'],
                  11,
                  0.85,
                  12.5,
                  0.55,
                  13.5,
                  0.2,
                  14,
                  0,
                ],
              }}
            />
          </Source>
        )}

        {features.map((feature) => {
          const [longitude, latitude] = feature.geometry.coordinates
          if (longitude === undefined || latitude === undefined) return null
          if (isCluster(feature.properties)) {
            const clusterId = feature.properties.cluster_id
            const pointCount = feature.properties.point_count
            const counts = feature.properties.counts
            return (
              <ClusterMarker
                key={`cluster-${clusterId}`}
                longitude={longitude}
                latitude={latitude}
                count={pointCount}
                counts={counts}
                emphasis={clusterEmphasis.get(clusterId)}
                onZoom={() => zoomCluster(clusterId, longitude, latitude)}
              />
            )
          }
          return null
        })}

        {markerLayout.map((group) => {
          if (group.length === 1) {
            const { issue, y } = group[0]!
            if (fanIds?.has(issue.id)) return null
            const look = lookFor(issue)
            return (
              <IssueMarker
                key={issue.id}
                issue={issue}
                {...look}
                zIndex={look.selected ? SELECTED_Z : depthZ(y)}
                onSelect={(id) => {
                  armMapClickGuard()
                  onSelect(id)
                }}
              />
            )
          }
          if (fanIds && group.some((m) => fanIds.has(m.issue.id))) return null
          // The first member is the stack top (selected, else spoken, else nearest).
          const top = group[0]!
          const stackKey = `stack-${top.issue.id}`
          const hasSelected = top.issue.id === selectedId
          return (
            <StackMarker
              key={stackKey}
              stackKey={stackKey}
              top={top.issue}
              members={group.map((m) => m.issue)}
              zIndex={hasSelected ? SELECTED_Z : depthZ(top.y)}
              lookFor={lookFor}
              onOpen={() => openFan(stackKey, group)}
            />
          )
        })}

        {fan && fanMembers && (
          <FanOverlay
            key={`fan-${fan.stackKey}`}
            longitude={fan.longitude}
            latitude={fan.latitude}
            members={fanMembers}
            layout={fanLayout(fanMembers.length, fan.flip)}
            lookFor={lookFor}
            onPick={(id) => {
              armMapClickGuard()
              setFan(null)
              onSelect(id)
            }}
            onClose={closeFan}
          />
        )}
        {hotspots.map((point) => (
          <Marker key={`hot-${point.id}`} longitude={point.longitude} latitude={point.latitude} anchor="center">
            <span className="hotspot-pulse" aria-hidden="true" />
          </Marker>
        ))}
      </MapCanvas>
      {!ready && (
        <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center">
          <p className="rounded-full border border-glass bg-paper/92 px-4 py-2 text-sm text-ink shadow-panel">
            Drawing London…
          </p>
        </div>
      )}
    </div>
  )
}
