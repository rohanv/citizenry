/**
 * CIT-6 · 3D visuals lab for Broad Green, Croydon. Open with `?lab=3d` (or `?page=3d-lab`).
 *
 * A) Blender diorama: real Blender 4.2 (Cycles, headless) renders of OSM buildings for the
 *    ward, baked to stills and clips under /public/lab3d. Shown where it would live.
 * B) Live Mapbox 3D: the same OSM footprints as fill-extrusions + terrain on the live map,
 *    pitched in when Broad Green is selected (also in the app with `&visual=tilt`).
 */
import 'mapbox-gl/dist/mapbox-gl.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import MapCanvas, { type MapRef } from 'react-map-gl/mapbox'
import { IssueMarker } from '@/components/IssueMarker'
import { issues as ALL_ISSUES } from '@/data/issues'
import { basemapConfig, LONDON_MAP_STYLE, type BasemapLight } from '@/data/london'
import { readMapboxToken } from '@/lib/mapbox'
import { cn } from '@/lib/utils'
import { clearWardTilt, retintWardTilt, tiltIntoWard } from '@/lib/visual3d/wardTilt'

type Clip = 'still' | 'flyin' | 'turntable'
type Labels = Record<string, [number, number]>

const CROYDON_FLAT = { longitude: -0.1, latitude: 51.372, zoom: 12.3, pitch: 0, bearing: 0 }

function useTheme(): [BasemapLight, (l: BasemapLight) => void] {
  const [light, setLight] = useState<BasemapLight>(() => {
    const p = new URLSearchParams(window.location.search).get('light')
    return p === 'day' ? 'day' : 'night'
  })
  useEffect(() => {
    document.documentElement.dataset.uiTheme = light
  }, [light])
  return [light, setLight]
}

function Toggle<T extends string>({ value, options, onChange, testId }: { value: T; options: readonly [T, string][]; onChange: (v: T) => void; testId?: string }) {
  return (
    <div className="inline-flex rounded-full border border-line bg-elevated p-0.5 text-xs" data-testid={testId}>
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          className={cn('rounded-full px-3 py-1 transition-colors', value === v ? 'bg-ink text-paper' : 'text-mist hover:text-ink')}
          aria-pressed={value === v}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

function Diorama({ light, clip, labels, className, fit = 'contain' }: { light: BasemapLight; clip: Clip; labels?: Labels | null; className?: string; fit?: 'contain' | 'cover' }) {
  const base = `/lab3d/broad-green`
  if (clip !== 'still') {
    return (
      <video
        key={`${clip}-${light}`}
        className={cn('h-full w-full', fit === 'cover' ? 'object-cover' : 'object-contain', className)}
        src={`${base}-${clip}-${light}.mp4`}
        autoPlay
        muted
        loop
        playsInline
        data-testid={`diorama-${clip}`}
      />
    )
  }
  return (
    <div className={cn('relative h-full w-full', className)}>
      <img src={`${base}-${light}.jpg`} alt="Blender diorama of Broad Green ward built from OpenStreetMap buildings" className={cn('h-full w-full', fit === 'cover' ? 'object-cover' : 'object-contain')} data-testid="diorama-still" />
      {labels && fit === 'contain'
        ? Object.entries(labels).map(([name, [x, y]]) => (
            <span
              key={name}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-full bg-elevated/90 px-2 py-0.5 text-[11px] font-medium text-ink shadow-sm ring-1 ring-line backdrop-blur"
              style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
            >
              {name}
            </span>
          ))
        : null}
    </div>
  )
}

function LiveTilt({ light, token }: { light: BasemapLight; token: string }) {
  const ref = useRef<MapRef | null>(null)
  const [ready, setReady] = useState(false)
  const [tilted, setTilted] = useState(false)
  const pins = useMemo(() => ALL_ISSUES.filter((i) => i.borough === 'Croydon' && i.neighbourhood === 'Broad Green'), [])
  const [picked, setPicked] = useState<string | null>(null)

  const replay = () => {
    const map = ref.current
    if (!map) return
    clearWardTilt(map)
    setTilted(false)
    map.getMap().jumpTo({ center: [CROYDON_FLAT.longitude, CROYDON_FLAT.latitude], zoom: CROYDON_FLAT.zoom, pitch: 0, bearing: 0 })
    window.setTimeout(() => {
      tiltIntoWard(map, { night: light === 'night' })
      setTilted(true)
    }, 700)
  }

  useEffect(() => {
    if (!ready) return
    const t = window.setTimeout(() => {
      tiltIntoWard(ref.current, { night: light === 'night' })
      setTilted(true)
    }, 900)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready])

  useEffect(() => {
    const map = ref.current?.getMap()
    if (!map || !ready) return
    try {
      map.setConfigProperty('basemap', 'lightPreset', light)
    } catch {
      /* style loading */
    }
    retintWardTilt(map, light === 'night')
  }, [light, ready])

  return (
    <div className="relative h-full w-full">
      <MapCanvas
        ref={ref}
        mapboxAccessToken={token}
        mapStyle={LONDON_MAP_STYLE}
        config={basemapConfig(light)}
        initialViewState={CROYDON_FLAT}
        maxPitch={70}
        projection="mercator"
        attributionControl
        style={{ width: '100%', height: '100%' }}
        onLoad={(e) => {
          Object.assign(window, { __lab3dMap: e.target })
          setReady(true)
        }}
      >
        {pins.map((issue) => (
          <IssueMarker key={issue.id} issue={issue} selected={picked === issue.id} onSelect={() => setPicked((p) => (p === issue.id ? null : issue.id))} />
        ))}
      </MapCanvas>
      <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-1">
        <span className="rounded-full bg-elevated/90 px-2.5 py-1 text-[11px] font-medium text-ink shadow-sm ring-1 ring-line backdrop-blur" data-testid="tilt-state" data-tilted={tilted ? '1' : '0'}>
          {tilted ? 'Broad Green selected · 3D on' : 'Croydon · flat'}
        </span>
        <span className="rounded-full bg-elevated/80 px-2.5 py-1 text-[11px] text-mist ring-1 ring-line backdrop-blur">{pins.length} simulated reports pinned</span>
      </div>
      <button type="button" onClick={replay} className="absolute bottom-8 left-3 rounded-full bg-ink px-3 py-1.5 text-xs font-medium text-paper shadow">
        Replay tilt-in
      </button>
    </div>
  )
}

const TEAM = [
  { n: 'Desmond', t: 'Safety', src: '/experts/team/safety.jpg' },
  { n: 'Priya', t: 'Transport', src: '/experts/team/transport.jpg' },
  { n: 'Daniel', t: 'Council', src: '/experts/team/council.jpg' },
]

export function ThreeDLab() {
  const [light, setLight] = useTheme()
  const [clip, setClip] = useState<Clip>('still')
  const [labels, setLabels] = useState<Labels | null>(null)
  const token = readMapboxToken()
  const reportCount = useMemo(() => ALL_ISSUES.filter((i) => i.borough === 'Croydon' && i.neighbourhood === 'Broad Green').length, [])

  useEffect(() => {
    let live = true
    fetch(`/lab3d/broad-green-${light}.labels.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j: Labels | null) => live && setLabels(j))
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [light])

  const appTilt = `/?area=Croydon&ward=Broad%20Green&tab=wards&visual=tilt&light=${light}`

  return (
    <div className="min-h-dvh bg-paper text-ink" data-testid="lab3d">
      <header className="mx-auto flex max-w-[1500px] flex-wrap items-end justify-between gap-4 px-6 pb-4 pt-6">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-mist">CIT-6 · 3D visuals lab</p>
          <h1 className="font-serif text-3xl">Broad Green, Croydon in 3D</h1>
          <p className="mt-1 max-w-2xl text-sm text-mist">
            Side by side: a baked Blender diorama versus live Mapbox 3D. Both use the same OpenStreetMap building footprints for the ward (no Google 3D Tiles). Report counts are the prototype's simulated data.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Toggle value={light} onChange={setLight} options={[['day', 'Day'], ['night', 'Night']] as const} testId="lab3d-theme" />
          <a href={appTilt} className="rounded-full border border-line bg-elevated px-3 py-1.5 text-xs font-medium hover:border-ink">Open tilt in the real app →</a>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1500px] gap-5 px-6 pb-10 lg:grid-cols-2">
        <section className="overflow-hidden rounded-2xl border border-line bg-elevated shadow-sm" data-testid="option-a">
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-sea">A · Blender diorama</p>
              <p className="text-sm text-mist">Real Blender 4.2 render (Cycles, headless), 1,944 OSM buildings</p>
            </div>
            <Toggle value={clip} onChange={setClip} options={[['still', 'Still'], ['flyin', 'Fly-in'], ['turntable', 'Turntable']] as const} testId="lab3d-clip" />
          </div>
          <div className="aspect-[16/10] w-full bg-paper">
            <Diorama light={light} clip={clip} labels={labels} />
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border border-line bg-elevated shadow-sm" data-testid="option-b">
          <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-sea">B · Live Mapbox 3D</p>
              <p className="text-sm text-mist">fill-extrusion OSM buildings + terrain, pitched in on select</p>
            </div>
            <span className="text-xs text-mist">Pins stay live and tappable</span>
          </div>
          <div className="aspect-[16/10] w-full bg-paper">
            {token ? <LiveTilt light={light} token={token} /> : <div className="grid h-full place-items-center text-sm text-mist">Set VITE_MAPBOX_ACCESS_TOKEN to see the live map.</div>}
          </div>
        </section>

        <section className="lg:col-span-2" data-testid="where-it-lives">
          <h2 className="mb-3 font-serif text-xl">Where the diorama would live</h2>
          <div className="grid gap-5 md:grid-cols-3">
            <figure className="overflow-hidden rounded-2xl border border-line bg-elevated shadow-sm" data-testid="hero-ward-card">
              <div className="h-44 overflow-hidden bg-paper">
                <Diorama light={light} clip="still" fit="cover" className="scale-[1.35]" />
              </div>
              <div className="px-4 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-mist">Ward · Croydon</p>
                <p className="font-serif text-lg">Broad Green</p>
                <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                  <span className="rounded-full bg-sea-soft px-2 py-0.5 text-sea">{reportCount} simulated reports on the map</span>
                  <span className="rounded-full bg-secondary px-2 py-0.5">London Road · West Croydon</span>
                </div>
              </div>
              <figcaption className="border-t border-line px-4 py-2 text-xs text-mist">1 · Ward card hero (Wards tab, expanded row)</figcaption>
            </figure>

            <figure className="overflow-hidden rounded-2xl border border-line bg-elevated shadow-sm" data-testid="hero-panel-backdrop">
              <div className="relative h-[13.5rem] overflow-hidden bg-paper">
                <Diorama light={light} clip="turntable" fit="cover" className="opacity-70" />
                <div className="absolute inset-0 bg-gradient-to-t from-elevated via-elevated/60 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 px-4 pb-3">
                  <div className="mb-2 flex -space-x-2">
                    {TEAM.map((m, i) => (
                      <img key={m.n} src={m.src} alt={m.n} className={cn('h-9 w-9 rounded-full object-cover ring-2 ring-elevated', i === 0 && 'tm-talk -translate-y-1 ring-sea')} />
                    ))}
                  </div>
                  <p className="text-sm leading-snug">
                    <span className="font-semibold">Desmond</span> · London Road has more of the ward's simulated reports than any other street, from West Croydon up past the Broad Green Centre.
                  </p>
                </div>
              </div>
              <figcaption className="border-t border-line px-4 py-2 text-xs text-mist">2 · Expert-panel backdrop (slow turntable behind the team)</figcaption>
            </figure>

            <figure className="overflow-hidden rounded-2xl border border-line bg-elevated shadow-sm" data-testid="hero-flyin">
              <div className="h-[13.5rem] overflow-hidden bg-paper">
                <Diorama light={light} clip="flyin" fit="cover" />
              </div>
              <figcaption className="border-t border-line px-4 py-2 text-xs text-mist">3 · Council fly-in (Croydon → Broad Green, 3 s, when the ward is picked)</figcaption>
            </figure>
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-elevated p-5 shadow-sm lg:col-span-2" data-testid="recommendation">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-sea">Recommendation</p>
          <h2 className="mt-1 font-serif text-xl">Hybrid: live Mapbox 3D as the working map, Blender dioramas as baked hero art</h2>
          <p className="mt-2 max-w-4xl text-sm text-mist">
            Use B wherever the user interacts (pins, streets, issues): it stays live, scales to every London ward with no per-ward build step, and keeps reports tappable. Use A as a pre-rendered, per-ward image or short clip for the moments that sell 'they know my area': the ward card hero, the expert-panel backdrop and the fly-in. Generate it in a nightly batch from OSM, starting with the wards people actually open.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-[11px] uppercase tracking-[0.12em] text-mist">
                <tr>
                  <th className="py-2 pr-4 font-semibold"> </th>
                  <th className="py-2 pr-4 font-semibold">A · Blender diorama</th>
                  <th className="py-2 font-semibold">B · Live Mapbox 3D</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line align-top">
                <tr><td className="py-2 pr-4 font-medium">Performance</td><td className="py-2 pr-4">Just an image (about 150 KB) or a 0.4–1.3 MB clip. Cheap on any phone. No interaction.</td><td className="py-2">GPU work on the client: about 2.4k extrusions plus terrain. Fine on a Mac or recent phone, but heavier on older Android. Adds Mapbox terrain tile loads.</td></tr>
                <tr><td className="py-2 pr-4 font-medium">Licensing</td><td className="py-2 pr-4">OSM is ODbL: we own the render, and need to credit '© OpenStreetMap contributors'. No Google 3D Tiles, which can't be exported or cached.</td><td className="py-2">Covered by the existing Mapbox plan (map loads, terrain-DEM). OSM credit for the extrusions.</td></tr>
                <tr><td className="py-2 pr-4 font-medium">Maintenance</td><td className="py-2 pr-4">Needs a render pipeline (headless Blender, about 2–3 s per frame on 8 CPU cores; this ward's stills plus four clips took about 14 min) and a re-bake when OSM changes. 600+ London wards means a batch job plus a CDN.</td><td className="py-2">One code path for all wards: building GeoJSON per ward (or Mapbox's own building layer). Style tweaks are instant.</td></tr>
                <tr><td className="py-2 pr-4 font-medium">'They know my area'</td><td className="py-2 pr-4">Strongest first impression. Your ward as a crafted object, with the boundary and landmarks called out. Feels made for you.</td><td className="py-2">Strongest during the conversation. The experts' streets light up in 3D under real pins as they talk.</td></tr>
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-mist">Buildings © OpenStreetMap contributors (ODbL). Only about 4% of OSM buildings here carry a height tag; the rest use footprint-size estimates. Heights are exaggerated 2.6× in A for the miniature look. Map © Mapbox.</p>
        </section>
      </main>
    </div>
  )
}
