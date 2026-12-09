/**
 * Screen-space overlap detection and fan-out geometry for issue markers.
 *
 * Everything here works in CSS pixels after projection, so it adapts to zoom,
 * pitch and bearing without any per-zoom tuning.
 */

/** Visible marker disc (`.marker-hit .core`) is 54px. */
export const MARKER_CORE_PX = 54
/** Hit box (`.marker-hit`) is 72px. */
export const MARKER_HIT_PX = 72
/**
 * Two markers stack when their centres are closer than the disc plus a small
 * gap, i.e. when one would visibly cover part of the other.
 */
export const STACK_DISTANCE_PX = MARKER_CORE_PX + 8

export interface ScreenPoint {
  id: string
  x: number
  y: number
}

/**
 * Seeded grouping: markers are visited in priority order (selected first, then
 * nearest on screen). Each unclaimed marker becomes the top of a stack and
 * claims every unclaimed marker within `threshold` px of it.
 *
 * Unlike single-link chaining, a group never spans more than ~2× the
 * threshold, so fan-out leader lines stay short, and two stack tops are always
 * at least `threshold` apart, so stacks never cover each other. Uses a uniform
 * grid, so it stays ~O(n) for the few hundred markers ever in view.
 *
 * Returns groups of indices; the first index of each group is its top.
 */
export function groupByScreenDistance(
  points: readonly ScreenPoint[],
  threshold = STACK_DISTANCE_PX,
  priority: (index: number) => number = (i) => points[i]!.y,
): number[][] {
  const n = points.length
  const cell = threshold
  const t2 = threshold * threshold
  const grid = new Map<string, number[]>()
  const finite: boolean[] = []
  for (let i = 0; i < n; i++) {
    const p = points[i]!
    finite[i] = Number.isFinite(p.x) && Number.isFinite(p.y)
    if (!finite[i]) continue
    const key = `${Math.floor(p.x / cell)}:${Math.floor(p.y / cell)}`
    const bucket = grid.get(key)
    if (bucket) bucket.push(i)
    else grid.set(key, [i])
  }

  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => priority(b) - priority(a) || a - b)
  const claimed = new Uint8Array(n)
  const groups: number[][] = []
  for (const seed of order) {
    if (claimed[seed]) continue
    claimed[seed] = 1
    const group = [seed]
    groups.push(group)
    if (!finite[seed]) continue
    const p = points[seed]!
    const cx = Math.floor(p.x / cell)
    const cy = Math.floor(p.y / cell)
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const bucket = grid.get(`${cx + dx}:${cy + dy}`)
        if (!bucket) continue
        for (const j of bucket) {
          if (claimed[j]) continue
          const q = points[j]!
          const ddx = p.x - q.x
          const ddy = p.y - q.y
          if (ddx * ddx + ddy * ddy < t2) {
            claimed[j] = 1
            group.push(j)
          }
        }
      }
    }
  }
  return groups
}

export interface FanLayout {
  radius: number
  offsets: { x: number; y: number }[]
}

/** Minimum centre-to-centre spacing between fanned markers (hit box + gap). */
export const FAN_SPACING_PX = MARKER_HIT_PX + 6

/**
 * 2–3 markers open as a short arc above the stack (or below it when the stack
 * is near the top edge); 4+ open as a full ring.
 */
export function fanLayout(count: number, flip = false): FanLayout {
  const toXY = (deg: number, r: number) => {
    const rad = (deg * Math.PI) / 180
    const x = Math.cos(rad) * r
    const y = Math.sin(rad) * r
    return { x: Math.round(x), y: Math.round(flip ? -y : y) }
  }
  if (count <= 1) return { radius: 0, offsets: [{ x: 0, y: 0 }] }
  if (count === 2) {
    // ±44° from straight up, chord ≈ 1.39r.
    const r = Math.ceil(FAN_SPACING_PX / (2 * Math.sin((44 * Math.PI) / 180)))
    return { radius: r, offsets: [toXY(-134, r), toXY(-46, r)] }
  }
  if (count === 3) {
    // 60° apart, chord = r.
    const r = FAN_SPACING_PX
    return { radius: r, offsets: [toXY(-150, r), toXY(-90, r), toXY(-30, r)] }
  }
  const r = Math.max(FAN_SPACING_PX, Math.ceil(FAN_SPACING_PX / (2 * Math.sin(Math.PI / count))))
  const offsets = Array.from({ length: count }, (_, i) => toXY(-90 + (360 / count) * i, r))
  return { radius: r, offsets }
}
