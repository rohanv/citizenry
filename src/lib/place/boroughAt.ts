/**
 * Which London borough a point falls in, from the same borough outlines the
 * map draws (public/geo/london-boroughs.geojson). Loaded once and cached.
 * Returns null outside the 33 London authorities.
 */
type Ring = readonly (readonly [number, number])[]
type Shape = { name: string; polygons: readonly (readonly Ring[])[]; box: [number, number, number, number] }

let shapes: readonly Shape[] | null = null
let loading: Promise<readonly Shape[]> | null = null

/** The geojson uses "Westminster"; BOROUGHS uses the same names. */
function toShape(feature: { properties?: { name?: string }; geometry?: { type?: string; coordinates?: unknown } }): Shape | null {
  const name = feature.properties?.name
  const g = feature.geometry
  if (!name || !g) return null
  const polygons = (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? (g.coordinates as unknown[]) : []) as Ring[][]
  if (!polygons.length) return null
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity
  for (const poly of polygons) for (const [x, y] of poly[0] ?? []) {
    if (x < w) w = x
    if (x > e) e = x
    if (y < s) s = y
    if (y > n) n = y
  }
  return { name, polygons, box: [w, s, e, n] }
}

export function loadBoroughShapes(): Promise<readonly Shape[]> {
  if (shapes) return Promise.resolve(shapes)
  if (!loading) {
    loading = fetch('/geo/london-boroughs.geojson')
      .then((r) => r.json())
      .then((body: { features?: unknown[] }) => {
        shapes = (body.features ?? []).flatMap((f) => toShape(f as Parameters<typeof toShape>[0]) ?? [])
        return shapes
      })
      .catch(() => {
        loading = null
        return []
      })
  }
  return loading
}

function inRing(x: number, y: number, ring: Ring): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!
    const [xj, yj] = ring[j]!
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** Synchronous lookup. `undefined` means the outlines haven't loaded yet. */
export function boroughAt(longitude: number, latitude: number): string | null | undefined {
  if (!shapes) return undefined
  for (const shape of shapes) {
    const [w, s, e, n] = shape.box
    if (longitude < w || longitude > e || latitude < s || latitude > n) continue
    for (const poly of shape.polygons) {
      const [outer, ...holes] = poly
      if (outer && inRing(longitude, latitude, outer) && !holes.some((h) => inRing(longitude, latitude, h))) return shape.name
    }
  }
  return null
}
