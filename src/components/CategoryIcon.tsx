import type { CSSProperties } from 'react'
import { cn } from '@/lib/utils'
import type { IssueCategory } from '@/types/issue'

const ICON_SRC: Record<IssueCategory, string> = {
  // Spilled bag: the held last frame of the Rip · Hold legend clip.
  fly_tipping: '/icons/fly_tipping-spilled.png?v=rip1',
  // Cone in the pothole: the held last frame of the Cone · Hold legend clip.
  potholes: '/icons/potholes-coned.png?v=cone1',
  broken_street_lights: '/icons/broken_street_lights.png?v=head1',
  // Metal can with paint drips: the held last frame of the Metal can · Spray + drips · Hold clip.
  graffiti: '/icons/graffiti-metal-dripped.png?v=3',
  // Cracked, sunk slab with a crumbled front edge: the held last frame of the Crack + sink + crumble · Hold clip.
  damaged_pavements: '/icons/pavements-crumbled-v5.png?v=crumble5',
  overgrown_vegetation: '/icons/overgrown_vegetation.png?v=float4',
  abandoned_vehicles: '/icons/abandoned_vehicles.png?v=float4',
  flooding_drainage: '/icons/flooding_drainage.png?v=float4',
  broken_street_furniture: '/icons/broken_street_furniture.png?v=float4',
  noise_antisocial: '/icons/noise_antisocial.png?v=float4',
}

const LABELS: Record<IssueCategory, string> = {
  fly_tipping: 'Fly-tipping',
  potholes: 'Potholes',
  broken_street_lights: 'Street lights',
  graffiti: 'Graffiti',
  damaged_pavements: 'Pavements',
  overgrown_vegetation: 'Overgrowth',
  abandoned_vehicles: 'Vehicles',
  flooding_drainage: 'Drainage',
  broken_street_furniture: 'Street furniture',
  noise_antisocial: 'Noise',
}

/**
 * Legend chip fit: each icon PNG is a 512px square, but the drawn objects stand at
 * different heights in it. `bottom` is where the object meets the ground (alpha
 * bbox bottom at alpha > 200, so the faint ground shadow is ignored). The chip scales
 * each icon about that point to balance visual height, then shifts it so every
 * ground contact lands on the same baseline. Hold clips share the wrapper, so the
 * clip and its resting icon move together (no jump on the cross-fade or hold).
 */
const LEGEND_BASELINE = 455 // of 512
const LEGEND_FIT: Record<IssueCategory, { bottom: number; scale: number }> = {
  fly_tipping: { bottom: 473, scale: 0.976 }, // object 414px tall of 512
  potholes: { bottom: 444, scale: 0.998 }, // object 401px tall of 512
  broken_street_lights: { bottom: 491, scale: 0.891 }, // object 472px tall of 512
  graffiti: { bottom: 486, scale: 0.962 }, // object 423px tall of 512
  damaged_pavements: { bottom: 447, scale: 1.005 }, // object 397px tall of 512
  overgrown_vegetation: { bottom: 389, scale: 1.100 }, // object 273px tall of 512
  abandoned_vehicles: { bottom: 390, scale: 1.100 }, // object 275px tall of 512
  flooding_drainage: { bottom: 485, scale: 0.899 }, // object 466px tall of 512
  broken_street_furniture: { bottom: 390, scale: 1.100 }, // object 272px tall of 512
  noise_antisocial: { bottom: 446, scale: 1.004 }, // object 398px tall of 512
}

/** Transform for the wrapper around a legend chip's icon or its clip (62px box). */
export function legendIconFitStyle(category: IssueCategory, box = 62): CSSProperties {
  const fit = LEGEND_FIT[category]
  const k = box / 512
  const dy = (LEGEND_BASELINE - fit.bottom) * k
  return {
    transformOrigin: `50% ${(fit.bottom * k).toFixed(2)}px`,
    transform: `translateY(${dy.toFixed(2)}px) scale(${fit.scale})`,
  }
}

export function categoryIconSrc(category: IssueCategory) {
  return ICON_SRC[category]
}

export function CategoryIcon({
  category,
  className,
  alt,
}: {
  category: IssueCategory
  className?: string
  alt?: string
}) {
  return (
    <img
      src={ICON_SRC[category]}
      alt={alt ?? ''}
      aria-hidden={alt ? undefined : true}
      draggable={false}
      className={cn('pointer-events-none select-none object-contain', className)}
      title={LABELS[category]}
    />
  )
}
