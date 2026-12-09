import type { Issue, IssueCategory } from '@/types/issue'

/**
 * Illustrative photos per issue category. These are generated, stock-style
 * images of London streets. They are not photos taken for any specific report,
 * and the UI must always label them as illustrative.
 */
export type IllustrativePhoto = {
  readonly src: string
  readonly thumb: string
  readonly alt: string
}

const POOL_SIZE = 4

const ALT: Record<IssueCategory, readonly [string, string, string, string]> = {
  fly_tipping: [
    'Dumped mattress and bin bags on a terraced street pavement',
    'Bin bags, rubble and a broken chair dumped on an estate lawn',
    'Sofa, fridge and bags dumped in a narrow back lane',
    'Bags and a tyre dumped along park railings',
  ],
  potholes: [
    'Water-filled pothole on a residential road',
    'Deep pothole near the kerb on a busy high street',
    'Pothole at a junction at dusk',
    'Crumbling road edge beside a grass verge',
  ],
  broken_street_lights: [
    'Unlit street lamp on a terraced street at dusk',
    'Street lamp column with its access door hanging open',
    'Dark estate courtyard with a failed light',
    'Wet street at night with lamps out',
  ],
  graffiti: [
    'Tagged street utility cabinet',
    'Graffiti across a shop shutter',
    'Graffiti in an estate stairwell',
    'Tags on a park boundary wall',
  ],
  damaged_pavements: [
    'Paving slabs lifted by tree roots',
    'Uneven broken pavement outside shops',
    'Potholed footpath on an estate',
    'Sunken brick paving beside park railings',
  ],
  overgrown_vegetation: [
    'Hedge overgrowing a residential pavement',
    'Shrubs and branches hiding a street sign',
    'Overgrown footpath behind houses',
    'Dense vegetation narrowing a park-edge path',
  ],
  abandoned_vehicles: [
    'Dusty hatchback with flat tyres parked for weeks',
    'Burnt-out car at the side of a road',
    'Abandoned van with flat tyres',
    'Neglected car parked on an estate by a park',
  ],
  flooding_drainage: [
    'Flooded road over a blocked drain',
    'Leaf-blocked gully at the kerb',
    'Flooded path on an estate',
    'Standing water across a park path',
  ],
  broken_street_furniture: [
    'Broken public bench',
    'Bus shelter with a smashed panel and a toppled bin',
    'Bent railing and damaged bollard',
    'Damaged litter bin by park picnic tables',
  ],
  noise_antisocial: [
    'Empty bottles and cans left on a low wall',
    'Estate courtyard at night',
    'Broken glass and litter in a shop doorway',
    'Scorched grass from a disposable barbecue in a park',
  ],
}

function buildPool(category: IssueCategory): readonly IllustrativePhoto[] {
  return ALT[category].map((alt, i) => ({
    src: `/issue-photos/${category}/${i + 1}.webp`,
    thumb: `/issue-photos/${category}/${i + 1}-thumb.webp`,
    alt,
  }))
}

export const ISSUE_PHOTOS: Record<IssueCategory, readonly IllustrativePhoto[]> = {
  fly_tipping: buildPool('fly_tipping'),
  potholes: buildPool('potholes'),
  broken_street_lights: buildPool('broken_street_lights'),
  graffiti: buildPool('graffiti'),
  damaged_pavements: buildPool('damaged_pavements'),
  overgrown_vegetation: buildPool('overgrown_vegetation'),
  abandoned_vehicles: buildPool('abandoned_vehicles'),
  flooding_drainage: buildPool('flooding_drainage'),
  broken_street_furniture: buildPool('broken_street_furniture'),
  noise_antisocial: buildPool('noise_antisocial'),
}

/** FNV-1a 32-bit, stable across sessions and browsers. */
function hash(value: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/**
 * Illustrative citizen-style phone clips (simulated, about six seconds, 480p).
 * Like the photos, they are not from any specific report and must be labelled so.
 */
export type IllustrativeVideo = {
  readonly kind: 'video'
  readonly src: string
  readonly poster: string
  readonly thumb: string
  readonly alt: string
  /** Seconds. */
  readonly duration: number
}

export type IllustrativeMedia = ({ readonly kind: 'photo' } & IllustrativePhoto) | IllustrativeVideo

const VIDEO_ALT: Partial<Record<IssueCategory, string>> = {
  potholes: 'Phone clip panning across a water-filled pothole',
  fly_tipping: 'Phone clip of a mattress and bags dumped on the pavement',
  broken_street_lights: 'Phone clip of an unlit street lamp at dusk',
  flooding_drainage: 'Phone clip of water pooling over a blocked drain',
}

export const ISSUE_VIDEOS: Partial<Record<IssueCategory, IllustrativeVideo>> = Object.fromEntries(
  Object.entries(VIDEO_ALT).map(([category, alt]) => [
    category,
    {
      kind: 'video',
      src: `/issue-videos/${category}/1.mp4`,
      poster: `/issue-videos/${category}/1-poster.webp`,
      thumb: `/issue-videos/${category}/1-thumb.webp`,
      alt: alt!,
      duration: 6,
    } satisfies IllustrativeVideo,
  ]),
)

/** Review examples that always carry the clip (Westferry Road potholes: first, then second). */
const VIDEO_FIRST = new Set(['cg-0542'])
const VIDEO_SECOND = new Set(['cg-0547'])

/**
 * The issue's gallery: its illustrative photos plus, for categories with a
 * clip, the video on roughly two in three issues. Some issues lead with the
 * video and others show it second, so both states are seen.
 */
export function illustrativeMediaFor(issue: Pick<Issue, 'id' | 'category'>): readonly IllustrativeMedia[] {
  const photos: IllustrativeMedia[] = illustrativePhotosFor(issue).map((p) => ({ kind: 'photo', ...p }))
  const video = ISSUE_VIDEOS[issue.category]
  if (!video) return photos
  const h = hash(`${issue.id}:video`)
  const forcedFirst = VIDEO_FIRST.has(issue.id)
  const forcedSecond = VIDEO_SECOND.has(issue.id)
  if (!forcedFirst && !forcedSecond && h % 3 === 0) return photos
  const first = forcedFirst || (!forcedSecond && (h >>> 3) % 2 === 0)
  // Keep galleries at three items or fewer.
  const kept = photos.slice(0, 2)
  if (first) return [video, ...kept]
  return [kept[0]!, video, ...kept.slice(1)].filter(Boolean)
}

/** Pick 1–3 photos from the category pool, deterministically from the issue id. */
export function illustrativePhotosFor(issue: Pick<Issue, 'id' | 'category'>): readonly IllustrativePhoto[] {
  const pool = ISSUE_PHOTOS[issue.category]
  if (!pool || pool.length === 0) return []
  const h = hash(issue.id)
  const count = 1 + (h % 3)
  const start = (h >>> 2) % POOL_SIZE
  const step = (h >>> 5) % 2 === 0 ? 1 : 3 // 3 is coprime with 4, so no repeats
  return Array.from({ length: Math.min(count, pool.length) }, (_, i) => pool[(start + i * step) % pool.length]!)
}
