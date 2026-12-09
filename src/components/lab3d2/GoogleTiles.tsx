/**
 * CIT-6 v2 · Google Photorealistic 3D Tiles, streamed live from the Map Tiles API (no export or caching).
 * Rendered with deck.gl only, so there is no Mapbox basemap underneath (GMP Terms 3.2.3(e)).
 * Our ward outline is draped on the tiles; our pins are DOM overlays. Google logo + per-tile data credits
 * are shown, separated from our own attribution, as the Map Tiles API policies require.
 */
import { useEffect, useRef, useState } from 'react'
import { Deck, MapView } from '@deck.gl/core'
import { Tile3DLayer } from '@deck.gl/geo-layers'
import { PathLayer } from '@deck.gl/layers'
import { Tiles3DLoader } from '@loaders.gl/3d-tiles'
import type { Issue } from '@/types/issue'
import { cn } from '@/lib/utils'
import type { LabCamera } from './camera'

const ROOT = 'https://tile.googleapis.com/v1/3dtiles/root.json'
/** Broad Green ground ≈ 50 m above sea level + ~46 m geoid separation (tiles use ellipsoidal heights). */
export const BROAD_GREEN_ELLIPSOID_Z = 96

export function readGoogleKey(): string | null {
  const k = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined
  return k && k.trim().length > 10 ? k.trim() : null
}


function outlineLayer(ward: GeoJSON.Feature | null) {
  const rings: number[][][] = []
  const g = ward?.geometry
  if (g?.type === 'Polygon') rings.push(...(g.coordinates as number[][][]))
  if (g?.type === 'MultiPolygon') for (const poly of g.coordinates as number[][][][]) rings.push(...poly)
  return rings.length
    ? new PathLayer({
        id: 'ward-outline',
        data: rings.map((r) => ({ path: r.map(([x, y]) => [x!, y!, BROAD_GREEN_ELLIPSOID_Z + 4]) })),
        getPath: (d: { path: number[][] }) => d.path,
        getColor: [77, 210, 200, 235],
        getWidth: 3,
        widthUnits: 'pixels',
        capRounded: true,
        jointRounded: true,
        parameters: { depthCompare: 'always', depthWriteEnabled: false },
      } as never)
    : null
}

type Status = 'no-key' | 'loading' | 'live' | 'error'

export function GoogleTiles({
  camera,
  onCamera,
  pins,
  ward,
  renderPin,
  className,
}: {
  camera: LabCamera
  onCamera?: (c: LabCamera) => void
  pins: readonly Issue[]
  ward: GeoJSON.Feature | null
  renderPin: (issue: Issue) => React.ReactNode
  className?: string
}) {
  const host = useRef<HTMLDivElement | null>(null)
  const deckRef = useRef<Deck | null>(null)
  const tilesRef = useRef<unknown>(null)
  const pinRefs = useRef(new Map<string, HTMLDivElement>())
  const [status, setStatus] = useState<Status>(() => (readGoogleKey() ? 'loading' : 'no-key'))
  const [credits, setCredits] = useState('')
  const [err, setErr] = useState('')
  const key = readGoogleKey()
  const camRef = useRef(camera)
  camRef.current = camera
  const onCamRef = useRef(onCamera)
  onCamRef.current = onCamera

  useEffect(() => {
    if (!key || !host.current) return
    const place = () => {
      const deck = deckRef.current
      const vp = deck?.getViewports()[0]
      if (!vp) return
      for (const issue of pins) {
        const el = pinRefs.current.get(issue.id)
        if (!el) continue
        const [x, y] = vp.project([issue.longitude, issue.latitude, BROAD_GREEN_ELLIPSOID_Z])
        el.style.transform = `translate(${x}px, ${y}px)`
      }
    }
    const tiles = new Tile3DLayer({
      id: 'google-3d-tiles',
      data: ROOT,
      loader: Tiles3DLoader,
      operation: 'terrain+draw',
      loadOptions: { fetch: { headers: { 'X-GOOG-API-KEY': key } } },
      onTilesetLoad: (ts: { options: { onTraversalComplete?: (t: unknown[]) => unknown[] } }) => {
        setStatus('live')
        ts.options.onTraversalComplete = (selected: unknown[]) => {
          const set = new Set<string>()
          for (const t of selected as { content?: { gltf?: { asset?: { copyright?: string } } } }[]) {
            const c = t.content?.gltf?.asset?.copyright
            if (c) for (const part of c.split(';')) if (part.trim()) set.add(part.trim())
          }
          setCredits([...set].sort().join('; '))
          return selected
        }
      },
      onTileError: (e: unknown) => {
        setErr(String((e as Error)?.message ?? e))
      },
    } as never)
    tilesRef.current = tiles
    const outline = outlineLayer(ward)
    const deck = new Deck({
      parent: host.current,
      views: new MapView({ id: 'map', farZMultiplier: 4 } as never),
      initialViewState: { ...camRef.current, position: [0, 0, BROAD_GREEN_ELLIPSOID_Z], maxPitch: 75 } as never,
      controller: { inertia: true } as never,
      layers: [tiles, outline].filter(Boolean) as never,
      onViewStateChange: ({ viewState }: { viewState: LabCamera }) => {
        onCamRef.current?.({ longitude: viewState.longitude, latitude: viewState.latitude, zoom: viewState.zoom, pitch: viewState.pitch, bearing: viewState.bearing })
        return viewState
      },
      onAfterRender: place,
      onError: (e: Error) => {
        setErr(e.message)
        setStatus('error')
      },
    } as never)
    deckRef.current = deck
    Object.assign(window, { __googleDeck: deck })
    return () => {
      deck.finalize()
      deckRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  useEffect(() => {
    const deck = deckRef.current
    if (!deck || !tilesRef.current) return
    deck.setProps({ layers: [tilesRef.current, outlineLayer(ward)].filter(Boolean) as never })
  }, [ward])

  // Apply external camera changes (e.g. "fly to London Road").
  useEffect(() => {
    const deck = deckRef.current
    if (!deck) return
    deck.setProps({ initialViewState: { ...camera, position: [0, 0, BROAD_GREEN_ELLIPSOID_Z], maxPitch: 75, transitionDuration: 0 } as never })
  }, [camera])

  useEffect(() => {
    if (err && /403|401|referer|API key|PERMISSION/i.test(err)) setStatus('error')
  }, [err])

  if (!key) {
    return (
      <div className={cn('grid h-full place-items-center bg-[#0f1216] p-8 text-center text-sm text-[#d8d2c6]', className)} data-testid="google-placeholder">
        <div className="max-w-md">
          <p className="font-semibold">Google Photorealistic 3D Tiles: waiting for a key</p>
          <p className="mt-2 text-[#9a948a]">Set VITE_GOOGLE_MAPS_API_KEY in ~/Downloads/common-ground/.env (Map Tiles API enabled), then restart Vite.</p>
        </div>
      </div>
    )
  }

  return (
    <div className={cn('relative h-full w-full overflow-hidden bg-gradient-to-b from-[#9fb6cc] via-[#c9d6df] to-[#dfe3e2]', className)} data-testid="google-view" data-status={status}>
      <div ref={host} className="absolute inset-0" />
      <div className="pointer-events-none absolute inset-0">
        {pins.map((issue) => (
          <div
            key={issue.id}
            ref={(el) => {
              if (el) pinRefs.current.set(issue.id, el)
              else pinRefs.current.delete(issue.id)
            }}
            className="pointer-events-auto absolute left-0 top-0"
            style={{ willChange: 'transform' }}
          >
            <div className="-translate-x-1/2 -translate-y-1/2">{renderPin(issue)}</div>
          </div>
        ))}
      </div>
      {status === 'loading' ? (
        <div className="absolute inset-x-0 top-3 mx-auto w-fit rounded-full bg-black/60 px-3 py-1 text-xs text-white">Streaming Google 3D Tiles…</div>
      ) : null}
      {status === 'error' ? (
        <div className="absolute inset-x-6 top-6 rounded-xl bg-black/75 p-4 text-sm text-white" data-testid="google-error">
          Google tiles refused: {err.slice(0, 220)}
          <div className="mt-1 text-xs text-white/70">A new key can take ~5 minutes to activate. The key is restricted to http://127.0.0.1:4721 and localhost:4721.</div>
        </div>
      ) : null}
      {/* Google logo bottom-left, Google data credits bottom-right; our own attribution kept separate (top-right). */}
      <img src="/brand/google-maps-logo.svg" alt="Google Maps" className="pointer-events-none absolute bottom-3 left-3 h-[18px]" data-testid="google-logo" />
      <div className="absolute bottom-2 right-2 max-w-[70%] rounded bg-black/55 px-2 py-0.5 text-right text-[10px] leading-snug text-white" data-testid="google-credits">
        Google Maps{credits ? ` · Map data: ${credits}` : ''}
      </div>
      <div className="absolute right-2 top-2 rounded bg-black/55 px-2 py-0.5 text-[10px] text-white/90">
        3D city: Google · Ward outline + pins: Common Ground (simulated reports)
      </div>
    </div>
  )
}
