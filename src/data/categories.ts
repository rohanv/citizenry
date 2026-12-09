import type { IssueCategory } from '@/types/issue'
import { ISSUE_CATEGORIES } from '@/types/issue'

export interface CategoryMeta {
  id: IssueCategory
  label: string
  blurb: string
  /** Category accent. Legend dots, rings, and the filled marker glyph. */
  color: string
  /** Thin ring on the dark marker disc. */
  ring: string
  /** Filled pictogram colour inside the charcoal disc. */
  glyph: string
}

export const CATEGORIES: Record<IssueCategory, CategoryMeta> = {
  fly_tipping: {
    id: 'fly_tipping',
    label: 'Fly-tipping',
    blurb: 'Waste left on the street',
    color: '#ff9f1a',
    ring: '#ffb020',
    glyph: '#ffb020',
  },
  potholes: {
    id: 'potholes',
    label: 'Potholes',
    blurb: 'Holes in the carriageway',
    color: '#ff5a3c',
    ring: '#ff5a3c',
    glyph: '#ff6a4a',
  },
  broken_street_lights: {
    id: 'broken_street_lights',
    label: 'Street lights',
    blurb: 'Lamps out or flickering',
    color: '#f5c451',
    ring: '#f5c451',
    glyph: '#f6c85a',
  },
  graffiti: {
    id: 'graffiti',
    label: 'Graffiti',
    blurb: 'Paint on walls and shutters',
    color: '#e056fd',
    ring: '#e056fd',
    glyph: '#e56bff',
  },
  damaged_pavements: {
    id: 'damaged_pavements',
    label: 'Pavements',
    blurb: 'Uneven or broken footways',
    color: '#f08a3c',
    ring: '#f08a3c',
    glyph: '#f3994d',
  },
  overgrown_vegetation: {
    id: 'overgrown_vegetation',
    label: 'Overgrowth',
    blurb: 'Vegetation over the footway',
    color: '#3ddc84',
    ring: '#3ddc84',
    glyph: '#4ee08f',
  },
  abandoned_vehicles: {
    id: 'abandoned_vehicles',
    label: 'Vehicles',
    blurb: 'Vehicles that appear left behind',
    color: '#b7c3d4',
    ring: '#b7c3d4',
    glyph: '#c5d0de',
  },
  flooding_drainage: {
    id: 'flooding_drainage',
    label: 'Drainage',
    blurb: 'Standing water and blocked gullies',
    color: '#38bdf8',
    ring: '#38bdf8',
    glyph: '#4cc6fa',
  },
  broken_street_furniture: {
    id: 'broken_street_furniture',
    label: 'Furniture',
    blurb: 'Benches, bins, and railings',
    color: '#2dd4bf',
    ring: '#2dd4bf',
    glyph: '#3adcc8',
  },
  noise_antisocial: {
    id: 'noise_antisocial',
    label: 'Noise',
    blurb: 'Persistent noise, reported locally',
    color: '#a78bfa',
    ring: '#a78bfa',
    glyph: '#b49cfb',
  },
}

export const CATEGORY_LIST: readonly CategoryMeta[] = ISSUE_CATEGORIES.map(
  (id) => CATEGORIES[id],
)
