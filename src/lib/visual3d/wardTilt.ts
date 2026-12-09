/**
 * CIT-6 · Live Mapbox 3D for Broad Green.
 *
 * Opt-in only (`?visual=tilt` in the app, or the 3D lab). When the ward is selected we:
 *  - add Mapbox terrain (raster-dem, exaggerated so Croydon's gentle slopes read),
 *  - swap Standard's grey 3D buildings for our own OSM fill-extrusions (ward vs. context
 *    tinted to the day/night palette) that "grow" out of the ground,
 *  - raise a soft teal wall along the ward boundary and light London Road,
 *  - ease the camera down into a pitched, rotated view.
 * Everything is removed again on clear, so the normal app is untouched.
 */
import type { Map as GLMap } from 'mapbox-gl'
import { rawMap } from '@/lib/wards/frameMap'
import { motionDuration } from '@/lib/motion'
import { BLENDER_LAYER_ID, createBlenderLayer, prepareMapForModel, type BlenderLayerHandle } from '@/lib/visual3d/blenderLayer'

let blender: BlenderLayerHandle | null = null
/** Standard style ships its own terrain; remember it so clearing restores the original map exactly. */
let savedTerrain: ReturnType<GL['getTerrain']> | undefined
let suppressBasemap3d = false

/** True while the ward tilt (extrusions or Blender model) is hiding Mapbox's own 3D buildings. */
export function basemap3dSuppressed(): boolean {
  return suppressBasemap3d
}

export type VisualMode = 'tilt' | 'blender' | 'diorama' | null

export function readVisualMode(search: string = typeof window === 'undefined' ? '' : window.location.search): VisualMode {
  const v = new URLSearchParams(search).get('visual')
  return v === 'tilt' || v === 'blender' || v === 'diorama' ? v : null
}

export const BROAD_GREEN_CODE = 'E05011465'
export const BROAD_GREEN_CENTER: [number, number] = [-0.11587, 51.38309]

const DEM = 'cg3d-dem'
const SRC_B = 'cg3d-buildings'
const SRC_W = 'cg3d-wall'
const SRC_L = 'cg3d-landmarks'
const L_B = 'cg3d-buildings-x'
const L_W = 'cg3d-wall-x'
const L_R = 'cg3d-london-road'
const L_RG = 'cg3d-london-road-glow'

type GL = GLMap

export interface TiltPalette {
  ward: string
  context: string
  wall: string
  road: string
  emissive: number
}

export function tiltPalette(night: boolean): TiltPalette {
  return night
    ? { ward: '#8790a3', context: '#3d444f', wall: '#4db8b0', road: '#f2a54a', emissive: 0.8 }
    : { ward: '#efe4cf', context: '#d6cab4', wall: '#1f6f6a', road: '#e3893b', emissive: 0 }
}

function gl(map: unknown): GL | null {
  return (rawMap(map as never) as unknown as GL | null) ?? null
}

let growRaf = 0

export function isWardTiltOn(map: unknown): boolean {
  const m = gl(map)
  try {
    return Boolean(m?.getLayer(L_B) || m?.getLayer(BLENDER_LAYER_ID))
  } catch {
    return false
  }
}

function addLayers(m: GL, night: boolean, grow: number) {
  const p = tiltPalette(night)
  if (!m.getSource(DEM)) {
    m.addSource(DEM, { type: 'raster-dem', url: 'mapbox://mapbox.mapbox-terrain-dem-v1', tileSize: 512, maxzoom: 14 })
  }
  m.setTerrain({ source: DEM, exaggeration: 1.8 })
  if (!m.getSource(SRC_B)) m.addSource(SRC_B, { type: 'geojson', data: '/lab3d/broad-green-buildings.geojson' })
  if (!m.getSource(SRC_W)) m.addSource(SRC_W, { type: 'geojson', data: '/lab3d/broad-green-wall.geojson' })
  if (!m.getSource(SRC_L)) m.addSource(SRC_L, { type: 'geojson', data: '/lab3d/broad-green-landmarks.geojson' })
  if (!m.getLayer(L_RG)) {
    m.addLayer({
      id: L_RG,
      type: 'line',
      source: SRC_L,
      slot: 'middle',
      filter: ['==', ['get', 'kind'], 'road'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': p.road, 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 6, 17, 26], 'line-blur': 6, 'line-opacity': night ? 0.55 : 0.3, 'line-emissive-strength': 1 },
    } as never)
    m.addLayer({
      id: L_R,
      type: 'line',
      source: SRC_L,
      slot: 'middle',
      filter: ['==', ['get', 'kind'], 'road'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': p.road, 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 2, 17, 8], 'line-emissive-strength': 1 },
    } as never)
  }
  if (!m.getLayer(L_B)) {
    m.addLayer({
      id: L_B,
      type: 'fill-extrusion',
      source: SRC_B,
      slot: 'middle',
      paint: {
        'fill-extrusion-color': ['case', ['==', ['get', 'in'], 1], p.ward, p.context],
        'fill-extrusion-height': ['*', ['get', 'h'], grow],
        'fill-extrusion-base': 0,
        'fill-extrusion-opacity': 0.96,
        'fill-extrusion-vertical-gradient': true,
        'fill-extrusion-ambient-occlusion-intensity': 0.45,
        'fill-extrusion-ambient-occlusion-radius': 4,
        'fill-extrusion-emissive-strength': ['case', ['==', ['get', 'in'], 1], p.emissive, p.emissive * 0.4],
      },
    } as never)
  }
  if (!m.getLayer(L_W)) {
    m.addLayer({
      id: L_W,
      type: 'fill-extrusion',
      source: SRC_W,
      slot: 'middle',
      paint: {
        'fill-extrusion-color': p.wall,
        'fill-extrusion-height': 26 * grow,
        'fill-extrusion-opacity': night ? 0.7 : 0.55,
        'fill-extrusion-emissive-strength': night ? 1 : 0.2,
      },
    } as never)
  }
}

function setGrow(m: GL, t: number) {
  try {
    m.setPaintProperty(L_B, 'fill-extrusion-height', ['*', ['get', 'h'], t])
    m.setPaintProperty(L_W, 'fill-extrusion-height', 26 * t)
  } catch {
    /* layers gone */
  }
}

/** Re-tint live layers when the day/night preset flips. */
export function retintWardTilt(map: unknown, night: boolean) {
  const m = gl(map)
  if (m?.getLayer(BLENDER_LAYER_ID)) blender?.setNight(night)
  if (!m || !m.getLayer(L_B)) return
  const p = tiltPalette(night)
  try {
    m.setPaintProperty(L_B, 'fill-extrusion-color', ['case', ['==', ['get', 'in'], 1], p.ward, p.context])
    m.setPaintProperty(L_B, 'fill-extrusion-emissive-strength', ['case', ['==', ['get', 'in'], 1], p.emissive, p.emissive * 0.4])
    m.setPaintProperty(L_W, 'fill-extrusion-color', p.wall)
    m.setPaintProperty(L_W, 'fill-extrusion-opacity', night ? 0.7 : 0.55)
    m.setPaintProperty(L_W, 'fill-extrusion-emissive-strength', night ? 1 : 0.2)
    m.setPaintProperty(L_R, 'line-color', p.road)
    m.setPaintProperty(L_RG, 'line-color', p.road)
    m.setPaintProperty(L_RG, 'line-opacity', night ? 0.55 : 0.3)
  } catch {
    /* style mid-reload */
  }
}

export interface TiltOptions {
  night: boolean
  padding?: { top: number; right: number; bottom: number; left: number }
  zoom?: number
  pitch?: number
  bearing?: number
  duration?: number
  /** false: add the 3D layers but leave the camera (e.g. an issue owns it). */
  camera?: boolean
  /** 'blender': the baked Blender model (three.js layer) instead of OSM extrusions. */
  style?: 'extrude' | 'blender'
}

/** Pitch into 3D Broad Green. Safe to call repeatedly. */
export function tiltIntoWard(map: unknown, opts: TiltOptions): boolean {
  const m = gl(map)
  if (!m) return false
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const run = () => {
    suppressBasemap3d = true
    try {
      m.setConfigProperty('basemap', 'show3dObjects', false)
    } catch {
      /* older style */
    }
    let fresh = false
    if (savedTerrain === undefined) savedTerrain = m.getTerrain()
    if (opts.style === 'blender') {
      prepareMapForModel(m)
      if (!m.getLayer(BLENDER_LAYER_ID)) {
        blender = createBlenderLayer(m, opts.night)
        m.addLayer(blender.layer)
      } else blender?.setNight(opts.night)
    } else {
      fresh = !m.getLayer(L_B)
      addLayers(m, opts.night, fresh && !reduce ? 0 : 1)
    }
    if (opts.camera === false) return
    try {
      m.stop()
    } catch {
      /* idle */
    }
    const duration = reduce ? 0 : motionDuration(opts.duration ?? 2400)
    m.easeTo({
      center: BROAD_GREEN_CENTER,
      zoom: opts.zoom ?? 14.75,
      pitch: opts.pitch ?? 62,
      bearing: opts.bearing ?? -28,
      padding: opts.padding ?? { top: 40, right: 40, bottom: 40, left: 40 },
      duration,
      easing: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
      essential: true,
    })
    if (fresh && !reduce) {
      cancelAnimationFrame(growRaf)
      const start = performance.now() + duration * 0.35
      const span = Math.max(1, duration * 0.75)
      const step = (now: number) => {
        const t = Math.min(1, Math.max(0, (now - start) / span))
        setGrow(m, 1 - Math.pow(1 - t, 3))
        if (t < 1) growRaf = requestAnimationFrame(step)
      }
      growRaf = requestAnimationFrame(step)
    }
  }
  let tries = 0
  const attempt = () => {
    if (m.isStyleLoaded()) run()
    else if (++tries < 150) window.setTimeout(attempt, 100)
  }
  attempt()
  return true
}

/** Remove everything tiltIntoWard added and restore Standard's 3D buildings. */
export function clearWardTilt(map: unknown) {
  const m = gl(map)
  if (!m) return
  cancelAnimationFrame(growRaf)
  try {
    for (const id of [L_W, L_B, L_R, L_RG, BLENDER_LAYER_ID]) if (m.getLayer(id)) m.removeLayer(id)
    blender = null
    for (const id of [SRC_W, SRC_B, SRC_L]) if (m.getSource(id)) m.removeSource(id)
    m.setTerrain(savedTerrain ?? null)
    savedTerrain = undefined
    if (m.getSource(DEM)) m.removeSource(DEM)
    suppressBasemap3d = false
    m.setConfigProperty('basemap', 'show3dObjects', true)
  } catch {
    /* map gone */
  }
}
