/** CIT-6 v2 · Blender-baked Broad Green model placed georeferenced inside the live Mapbox map. */
import 'mapbox-gl/dist/mapbox-gl.css'
import { useEffect, useRef, useState } from 'react'
import MapCanvas, { Layer, Source, type MapRef } from 'react-map-gl/mapbox'
import { basemapConfig, LONDON_MAP_STYLE } from '@/data/london'
import { createBlenderLayer, prepareMapForModel, type BlenderLayerHandle } from '@/lib/visual3d/blenderLayer'
import type { Issue } from '@/types/issue'
import { IssueMarker } from '@/components/IssueMarker'
import type { LabCamera } from './camera'

export function BlenderMapbox({
  token,
  night,
  camera,
  onCamera,
  pins,
  ward,
}: {
  token: string
  night: boolean
  camera: LabCamera
  onCamera?: (c: LabCamera) => void
  pins: readonly Issue[]
  ward: GeoJSON.Feature | null
}) {
  const ref = useRef<MapRef | null>(null)
  const handle = useRef<BlenderLayerHandle | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [picked, setPicked] = useState<string | null>(null)
  const initial = useRef(camera)

  useEffect(() => {
    handle.current?.setNight(night)
    const map = ref.current?.getMap()
    try {
      map?.setConfigProperty('basemap', 'lightPreset', night ? 'night' : 'day')
    } catch {
      /* loading */
    }
  }, [night])

  // External camera jumps (preset buttons, flipping from the Google view).
  useEffect(() => {
    const map = ref.current?.getMap()
    if (!map) return
    const c = map.getCenter()
    const same =
      Math.abs(c.lng - camera.longitude) < 1e-6 && Math.abs(c.lat - camera.latitude) < 1e-6 && Math.abs(map.getZoom() - camera.zoom) < 1e-3
    if (!same) map.jumpTo({ center: [camera.longitude, camera.latitude], zoom: camera.zoom, pitch: camera.pitch, bearing: camera.bearing })
  }, [camera])

  return (
    <div className="relative h-full w-full" data-testid="blender-view" data-status={state}>
      <MapCanvas
        ref={ref}
        mapboxAccessToken={token}
        mapStyle={LONDON_MAP_STYLE}
        config={{ basemap: { ...basemapConfig(night ? 'night' : 'day').basemap, show3dObjects: false, showPointOfInterestLabels: false, showTransitLabels: false } }}
        initialViewState={initial.current}
        maxPitch={75}
        projection="mercator"
        attributionControl
        style={{ width: '100%', height: '100%' }}
        onMove={(e) => onCamera?.({ longitude: e.viewState.longitude, latitude: e.viewState.latitude, zoom: e.viewState.zoom, pitch: e.viewState.pitch, bearing: e.viewState.bearing })}
        onLoad={(e) => {
          const map = e.target
          prepareMapForModel(map)
          const h = createBlenderLayer(map, night)
          handle.current = h
          map.addLayer(h.layer)
          h.ready.then(
            () => setState('ready'),
            () => setState('error'),
          )
          Object.assign(window, { __blenderMap: map, __blenderLayer: h })
        }}
      >
        {ward ? (
          <Source id="lab-ward" type="geojson" data={ward}>
            <Layer id="lab-ward-line" type="line" slot="top" paint={{ 'line-color': night ? '#4dd2c8' : '#1f6f6a', 'line-width': 3, 'line-opacity': 0.9, 'line-emissive-strength': 1 } as never} />
          </Source>
        ) : null}
        {pins.map((issue) => (
          <IssueMarker key={issue.id} issue={issue} selected={picked === issue.id} onSelect={() => setPicked((p) => (p === issue.id ? null : issue.id))} />
        ))}
      </MapCanvas>
      {state !== 'ready' ? (
        <div className="absolute inset-x-0 top-3 mx-auto w-fit rounded-full bg-black/60 px-3 py-1 text-xs text-white">
          {state === 'loading' ? 'Loading the Blender model (tiles + baked textures)…' : 'Model failed to load'}
        </div>
      ) : null}
      <div className="pointer-events-none absolute right-2 top-2 rounded bg-black/55 px-2 py-0.5 text-[10px] text-white/90">
        Model: Blender (Cycles-baked) from © OpenStreetMap contributors · Basemap © Mapbox
      </div>
    </div>
  )
}
