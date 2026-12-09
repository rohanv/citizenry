/** Shared camera for the CIT-6 v2 lab: plain web-mercator terms both Mapbox and deck.gl understand. */
export interface LabCamera {
  longitude: number
  latitude: number
  zoom: number
  pitch: number
  bearing: number
}

export const BROAD_GREEN_CAMERA: LabCamera = { longitude: -0.1072, latitude: 51.3812, zoom: 16.1, pitch: 60, bearing: -32 }
export const BROAD_GREEN_OVERVIEW: LabCamera = { longitude: -0.1159, latitude: 51.3831, zoom: 14.7, pitch: 55, bearing: -28 }

export function cameraFromUrl(fallback: LabCamera): LabCamera {
  const p = new URLSearchParams(window.location.search).get('cam')
  if (!p) return fallback
  const [lng, lat, z, pitch, bearing] = p.split(',').map(Number)
  if ([lng, lat, z, pitch, bearing].some((n) => n === undefined || Number.isNaN(n))) return fallback
  return { longitude: lng!, latitude: lat!, zoom: z!, pitch: pitch!, bearing: bearing! }
}

export function cameraToParam(c: LabCamera): string {
  return [c.longitude.toFixed(5), c.latitude.toFixed(5), c.zoom.toFixed(2), c.pitch.toFixed(1), c.bearing.toFixed(1)].join(',')
}
