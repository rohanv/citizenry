/**
 * CIT-6 round 2 · `?lab=3d2`. Blender model in live Mapbox vs Google Photorealistic 3D Tiles for Broad Green.
 *
 * Google Maps Platform Terms 3.2.3(e) forbid using Google Maps Core Services "with or near a non-Google Map"
 * (e.g. not on the same screen), so the two are never mounted at once: the page flips between them
 * with the same camera (Space / the switch). `?lab=3d2&view=google` opens on Google.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { issues as ALL_ISSUES } from '@/data/issues'
import { readMapboxToken } from '@/lib/mapbox'
import { cn } from '@/lib/utils'
import { IssueMarkerButton } from '@/components/IssueMarker'
import { BlenderMapbox } from '@/components/lab3d2/BlenderMapbox'
import { GoogleTiles } from '@/components/lab3d2/GoogleTiles'
import { BROAD_GREEN_CAMERA, BROAD_GREEN_OVERVIEW, cameraFromUrl, cameraToParam, type LabCamera } from '@/components/lab3d2/camera'

type View = 'blender' | 'google'

const PRESETS: [string, LabCamera][] = [
  ['London Road, close', BROAD_GREEN_CAMERA],
  ['Whole ward', BROAD_GREEN_OVERVIEW],
  ['West Croydon', { longitude: -0.1035, latitude: 51.3788, zoom: 16.6, pitch: 62, bearing: 20 }],
  ['Terraces, Canterbury Rd', { longitude: -0.1181, latitude: 51.3846, zoom: 16.9, pitch: 63, bearing: -55 }],
]

function Seg<T extends string>({ value, options, onChange, testId }: { value: T; options: readonly [T, string][]; onChange: (v: T) => void; testId?: string }) {
  return (
    <div className="inline-flex rounded-full border border-white/15 bg-black/50 p-0.5 text-xs text-white backdrop-blur" data-testid={testId}>
      {options.map(([v, label]) => (
        <button key={v} type="button" onClick={() => onChange(v)} aria-pressed={value === v} className={cn('rounded-full px-3 py-1.5 transition-colors', value === v ? 'bg-white text-black' : 'text-white/75 hover:text-white')}>
          {label}
        </button>
      ))}
    </div>
  )
}

export function ThreeDLab2({ only }: { only?: View }) {
  const params = new URLSearchParams(window.location.search)
  const [view, setView] = useState<View>(only ?? (params.get('view') === 'google' ? 'google' : 'blender'))
  const [night, setNight] = useState(params.get('light') === 'night')
  const [camera, setCamera] = useState<LabCamera>(() => cameraFromUrl(BROAD_GREEN_CAMERA))
  const [jump, setJump] = useState<LabCamera>(camera)
  const [ward, setWard] = useState<GeoJSON.Feature | null>(null)
  const token = readMapboxToken()
  const pins = useMemo(() => ALL_ISSUES.filter((i) => i.borough === 'Croydon' && i.neighbourhood === 'Broad Green'), [])

  useEffect(() => {
    document.documentElement.dataset.uiTheme = night ? 'night' : 'day'
  }, [night])
  useEffect(() => {
    fetch('/geo/london-wards.geojson')
      .then((r) => r.json())
      .then((fc: GeoJSON.FeatureCollection) => setWard(fc.features.find((f) => (f.properties as { code?: string })?.code === 'E05011465') ?? null))
      .catch(() => undefined)
  }, [])

  const flip = useCallback(() => {
    if (only) return
    setJump(camera)
    setView((v) => (v === 'blender' ? 'google' : 'blender'))
  }, [camera, only])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault()
        flip()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [flip])
  useEffect(() => {
    const url = new URL(window.location.href)
    url.searchParams.set('cam', cameraToParam(camera))
    url.searchParams.set('view', view)
    url.searchParams.set('light', night ? 'night' : 'day')
    window.history.replaceState(null, '', url)
  }, [camera, view, night])

  const renderPin = (issue: (typeof pins)[number]) => <IssueMarkerButton issue={issue} selected={false} onActivate={() => undefined} />

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#0f1216]" data-testid="lab3d2" data-view={view}>
      <div className="absolute inset-0">
        {view === 'blender' ? (
          token ? (
            <BlenderMapbox key="blender" token={token} night={night} camera={jump} onCamera={setCamera} pins={pins} ward={ward} />
          ) : (
            <div className="grid h-full place-items-center text-white">Set VITE_MAPBOX_ACCESS_TOKEN</div>
          )
        ) : (
          <GoogleTiles key="google" camera={jump} onCamera={setCamera} pins={pins} ward={ward} renderPin={renderPin} />
        )}
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-3 p-4">
        <div className="pointer-events-auto max-w-md rounded-2xl bg-black/55 px-4 py-3 text-white backdrop-blur">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/60">CIT-6 · round 2 · Broad Green, Croydon</p>
          <p className="font-serif text-xl leading-tight">{view === 'blender' ? 'Blender model, live in Mapbox' : 'Google Photorealistic 3D Tiles (live)'}</p>
          <p className="mt-1 text-xs text-white/70">
            {view === 'blender'
              ? 'OSM footprints modelled in Blender: inferred gable/hip roofs, facades by building type, 4.8k trees, Cycles-baked sun, sky and shadows. Draco GLB tiles in a three.js layer. Mapbox buildings hidden.'
              : 'Streamed from the Map Tiles API, not exported or cached. No Mapbox underneath. Ward outline is draped on the tiles and pins are overlays.'}
          </p>
        </div>
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          {only ? null : (
            <Seg value={view} onChange={(v) => { setJump(camera); setView(v) }} options={[['blender', 'Blender in Mapbox'], ['google', 'Google 3D Tiles']] as const} testId="lab3d2-view" />
          )}
          <Seg value={night ? 'night' : 'day'} onChange={(v) => setNight(v === 'night')} options={[['day', 'Day'], ['night', 'Night']] as const} testId="lab3d2-light" />
          <div className="flex flex-wrap justify-end gap-1">
            {PRESETS.map(([label, cam]) => (
              <button key={label} type="button" onClick={() => { setCamera(cam); setJump({ ...cam }) }} className="rounded-full bg-black/55 px-2.5 py-1 text-[11px] text-white/85 backdrop-blur hover:text-white">
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {only ? null : (
        <div className="pointer-events-none absolute bottom-10 left-1/2 w-[min(640px,92vw)] -translate-x-1/2 rounded-xl bg-black/55 px-4 py-2 text-center text-[11px] leading-snug text-white/80 backdrop-blur">
          Press <kbd className="rounded bg-white/15 px-1">Space</kbd> to flip with the same camera. Google's terms (GMP ToS 3.2.3(e)) don't allow Google 3D Tiles on the same screen as a non-Google map, so these can't sit side by side.
          {view === 'google' && night ? ' Google tiles have no night version; we show them unaltered.' : ''}
        </div>
      )}
    </div>
  )
}
