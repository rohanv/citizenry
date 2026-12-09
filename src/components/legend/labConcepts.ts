import type { IssueCategory } from '@/types/issue'

/**
 * Animation Lab: where each legend icon's click animation is up to, and the
 * concept clips still being explored. Nothing here is wired into the map legend;
 * an approved concept moves into `delightClips.ts`.
 */
export type LabStatus = 'done' | 'exploring' | 'not_started'

export const LAB_STATUS: Record<IssueCategory, LabStatus> = {
  fly_tipping: 'done',
  potholes: 'done',
  broken_street_lights: 'exploring',
  graffiti: 'done',
  damaged_pavements: 'done',
  overgrown_vegetation: 'not_started',
  abandoned_vehicles: 'not_started',
  flooding_drainage: 'not_started',
  broken_street_furniture: 'not_started',
  noise_antisocial: 'not_started',
}

export const LAB_STATUS_LABEL: Record<LabStatus, string> = {
  done: 'Done',
  exploring: 'Exploring',
  not_started: 'Not started',
}

export interface LabConcept {
  /** Lead concept, shown above the reference row. */
  featured?: boolean
  /** 'hold' keeps the last frame until deselected, then cross-fades back. Default: returns to rest. */
  ending?: 'hold' | 'reset'
  /** Rest image when it differs from the current legend icon (a proposed icon). */
  restSrc?: string
  /** Clip opens with a short cross-fade from the rest icon (rest differs from the first frame). */
  introFade?: boolean
  /** Rest icon is the clip's last frame, so deselect just stays put (no fade back). */
  restIsEnd?: boolean
  /** Plays the category's live legend scene (SVG micro-scene) instead of a clip; `src` is unused. */
  scene?: boolean
  /** Prefix for the duration label, e.g. 'On legend · '. */
  note?: string
  /** Shown as the wired-in reference next to new concepts. */
  current?: boolean
  id: string
  name: string
  /** Plain-words description of what happens. */
  summary: string
  /** Transparent animated WebP, plays once; first and last frames are the legend icon. */
  src: string
  /** Clip length, matches the encoded file. */
  ms: number
}

export const LAB_CONCEPTS: Partial<Record<IssueCategory, readonly LabConcept[]>> = {
  fly_tipping: [
    {
      id: 'rip-hold-v2',
      featured: true,
      ending: 'hold',
      name: 'Rip · Hold (polished)',
      summary:
        'The tied bag strains for about 0.8s: the lower front bulges and a patch of plastic stretches thin and grey with stress lines, then it splits there and the rubbish spills out. The spill comes fully to rest before the hold. Soft ground shadow throughout; deselect fades back to the tied bag.',
      src: '/icons/anim/flytip/rip/rip-hold-v2.webp?v=1',
      restSrc: '/icons/fly_tipping-tied-v2.png?v=1',
      ms: 3150,
    },
    {
      id: 'rip-hold',
      featured: true,
      ending: 'hold',
      name: 'Rip · Hold (previous) · now on legend',
      summary:
        'The full tied bag strains, a tear splits across the front and rubbish spills out (can, bottle, takeaway cartons, crumpled paper, banana peel) and settles in front of it. It stays spilled while selected and fades back to the tied bag on deselect.',
      src: '/icons/anim/flytip/rip/rip-hold.webp?v=1',
      restSrc: '/icons/fly_tipping-tied.png?v=1',
      ms: 2600,
    },
    {
      id: 'rip-reset',
      ending: 'reset',
      name: 'Rip · Reset',
      summary:
        'Same rip and spill, a touch quicker, then after a short beat the spilled bag cross-fades back to the full tied bag. No jump at either end.',
      src: '/icons/anim/flytip/rip/rip-reset.webp?v=1',
      restSrc: '/icons/fly_tipping-tied.png?v=1',
      ms: 3050,
    },
    {
      id: 'current',
      current: true,
      note: 'Replaced · ',
      name: 'Old legend clip',
      summary:
        'Replaced by Rip · Hold (previous). The old clip: the full bag breathes, squashing and stretching softly with a slight turn while the rubbish on top jostles, then settles.',
      src: '/icons/anim/flytip/delight.webp?v=6',
      ms: 3071,
    },
    {
      id: 'a',
      name: 'Dumped',
      summary:
        'The bag hops up and thumps back down, squashing wide with a puff of dust, and a crushed can tumbles out of the top and rolls off to the side as the bag settles.',
      src: '/icons/anim/flytip/concepts/concept-a.webp?v=1',
      ms: 2300,
    },
    {
      id: 'b',
      name: 'Cleared',
      summary:
        'The rubbish sinks in, the bag cinches and ties itself into a neat knot, sparkles, and lifts away out of frame, then the bag drops back into place with a soft squash.',
      src: '/icons/anim/flytip/concepts/concept-b.webp?v=1',
      ms: 2300,
    },
    {
      id: 'c',
      name: 'Pile-up',
      summary:
        'Rubbish pops out one piece at a time and stacks into a teetering tower on the bag (bottle, box, can), then it all drops neatly back in and the bag settles.',
      src: '/icons/anim/flytip/concepts/concept-c.webp?v=1',
      ms: 2300,
    },
  ],
  potholes: [
    {
      id: 'cone-hold',
      featured: true,
      ending: 'hold',
      introFade: true,
      restIsEnd: true,
      name: 'Cone · Hold · now on legend',
      summary:
        'From the coned icon it cross-fades (0.2s) to a clean tarmac tile. Cracks spread across the middle and the surface crumbles in, grit jumps and settles, and a round pothole opens with a little rainwater at the bottom. An orange cone with white reflective bands drops straight down into the hole, bounces once and settles. It holds there while selected; deselect stays on the coned icon.',
      src: '/icons/anim/pothole/cone/cone-hold.webp?v=1',
      restSrc: '/icons/potholes-coned.png?v=1',
      ms: 2814,
    },
    {
      id: 'current',
      featured: true,
      current: true,
      note: 'Replaced · ',
      name: 'Old legend clip',
      summary:
        'Replaced by Cone · Hold. The old clip: the tile cracks, a crater grows in from the middle, and the cone pops up beside it, then it settles back to the icon.',
      src: '/icons/anim/pothole/delight.webp?v=6',
      ms: 3071,
    },
  ],
  graffiti: [
    {
      id: 'metal-hold',
      featured: true,
      ending: 'hold',
      introFade: true,
      restIsEnd: true,
      name: 'Metal can · Spray + drips · Hold · now on legend',
      summary:
        'From the dripped-can icon it cross-fades (0.2s) to the clean can. A plain brushed-aluminium can, no label. The nozzle fires a big billowing cloud of graffiti-pink mist up and to the right, and it thins out and is gone completely by about 1.8s. Meanwhile paint pools round the nozzle and the shoulder rim and drips run down the can with gravity, rounded bulbs at their tips. It holds on the can with drips only, no mist; deselect stays on the dripped icon.',
      src: '/icons/anim/graffiti/metal/metal-hold.webp?v=3',
      restSrc: '/icons/graffiti-metal-dripped.png?v=3',
      ms: 2856,
    },
    {
      id: 'metal-hold-v1',
      ending: 'hold',
      introFade: true,
      name: 'Metal can v1 · small spray + puff',
      summary:
        'The first version: a smaller spray to the right that settles into a still mist puff at the nozzle, which stays in the hold.',
      src: '/icons/anim/graffiti/metal/metal-hold-v1.webp?v=1',
      restSrc: '/icons/graffiti-metal-clean-v1.png?v=1',
      ms: 2856,
    },
    {
      id: 'current',
      featured: true,
      current: true,
      scene: true,
      note: 'Replaced · ',
      name: 'Old legend scene',
      restSrc: '/icons/graffiti.png?v=float4',
      summary:
        'Replaced by the metal can. The old legend: the striped purple and teal can with its mist, animated as a layered micro-scene (no clip).',
      src: '',
      ms: 1800,
    },
  ],
  damaged_pavements: [
    {
      id: 'crumble-hold',
      featured: true,
      ending: 'hold',
      introFade: true,
      restIsEnd: true,
      name: 'Original slab · Crack + sink + front-edge crumble · Hold · now on legend',
      summary:
        'From the held icon it cross-fades (0.2s) to the intact slab. Hairline cracks appear, grow and open into deep breaks; around 1.1–1.65s the slab splits into pieces that sink and rise with broken walls and shadow in the steps. Then a crumbling cascade (about 1.6–2.85s) only on the bottom/front edge: big chunks break off both front corners, irregular bites eat into the front lip and the base of the front face (the slab thickness stays readable), chips tumble down and rubble piles up at the base and stays. Crumbs also drop into the gaps between pieces. The top, left and right edges stay crisp and straight, with only a few tiny nicks. Dust clears; holds on the final frame; deselect stays put.',
      src: '/icons/anim/pavement/crumble-hold-v5.webp?v=1',
      restSrc: '/icons/pavements-crumbled-v5.png?v=1',
      ms: 4032,
    },
    {
      id: 'crumble-hold-v4',
      ending: 'hold',
      introFade: true,
      restIsEnd: true,
      name: 'Original slab · Crack + sink + heavy crumble v4',
      summary:
        'Fourth version: heavy crumbling on every edge (about 35 bites, including the top, left and right edges), crumbs in the gaps and a rubble pile.',
      src: '/icons/anim/pavement/crumble-hold-v4.webp?v=1',
      restSrc: '/icons/pavements-crumbled-v4.png?v=1',
      ms: 4032,
    },
    {
      id: 'crumble-hold-v3',
      ending: 'hold',
      introFade: true,
      restIsEnd: true,
      name: 'Original slab · Crack + sink + crumble v3',
      summary:
        'Third version: intact start, cracks grow, pieces sink and rise, then a lighter crumble (11 chips off the edges).',
      src: '/icons/anim/pavement/crumble-hold-v3.webp?v=1',
      restSrc: '/icons/pavements-crumbled-v3.png?v=1',
      ms: 3612,
    },
    {
      id: 'crumble-hold-v2',
      ending: 'hold',
      introFade: true,
      restIsEnd: true,
      name: 'Original slab · Crack + crumble v2',
      summary:
        'Second version: started on the intact slab, cracks appeared and grew, then the edges crumbled. The slab stayed flat (no sinking or raised pieces).',
      src: '/icons/anim/pavement/crumble-hold-v2.webp?v=1',
      restSrc: '/icons/pavements-crumbled-v2.png?v=1',
      ms: 3318,
    },
    {
      id: 'crumble-hold-v1',
      ending: 'hold',
      introFade: true,
      restIsEnd: true,
      name: 'Original slab · Crack + crumble v1',
      summary:
        'First version: started on the already-cracked icon, added a few extra cracks, then the edges crumbled.',
      src: '/icons/anim/pavement/crumble-hold.webp?v=1',
      restSrc: '/icons/pavements-crumbled.png?v=1',
      ms: 2940,
    },
    {
      id: 'crack-hold',
      ending: 'hold',
      introFade: true,
      restIsEnd: true,
      name: 'A · Tarmac crack + moss',
      summary:
        'From the cracked icon it cross-fades (0.2s) to a smooth tarmac section. A long jagged crack races across the surface and branches into hairline cracks, then soft green moss fills the gap and a little weed sprouts up out of it. Holds on the cracked, mossy tarmac; deselect stays put.',
      src: '/icons/anim/pavement/crack-hold.webp?v=1',
      restSrc: '/icons/pavements-crack-broken.png?v=1',
      ms: 3150,
    },
    {
      id: 'blocks-hold',
      ending: 'hold',
      introFade: true,
      restIsEnd: true,
      name: 'B · Block paving lifts',
      summary:
        'From the lifted-blocks icon it cross-fades (0.2s) to flat grey block paving. In the middle two bricks heave up and tilt against each other, opening a hollow with dry brown leaves and grit underneath. Holds on the lifted bricks; deselect stays put.',
      src: '/icons/anim/pavement/blocks-hold.webp?v=1',
      restSrc: '/icons/pavements-blocks-broken.png?v=1',
      ms: 3150,
    },
    {
      id: 'slab-hold',
      ending: 'hold',
      introFade: true,
      restIsEnd: true,
      name: 'C · Slab cracks + weed',
      summary:
        'From the broken-slab icon it cross-fades (0.2s) to four clean concrete slabs. Cracks shoot across and branch, the front right slab tips up and drops back down out of line, leaving a dark gap, and a green sprout pushes up through it. Holds on the broken slabs; deselect stays put.',
      src: '/icons/anim/pavement/slab-hold.webp?v=1',
      restSrc: '/icons/pavements-slab-broken.png?v=1',
      ms: 3150,
    },
    {
      id: 'current',
      featured: true,
      current: true,
      scene: true,
      note: 'Replaced · ',
      name: 'Old legend scene',
      restSrc: '/icons/damaged_pavements.png?v=float4',
      summary:
        'Replaced by Crack + sink + crumble · Hold. The old legend: the cracked slab icon with a loose piece, animated as a layered micro-scene (no clip).',
      src: '',
      ms: 1800,
    },
  ],
  broken_street_lights: [
    {
      id: 'a',
      name: 'Warm on',
      summary:
        'The candle gutters out and the glass goes cold, flickers twice, then catches and blooms into a warm amber halo before easing back to the resting lamp.',
      src: '/icons/anim/streetlight/concept-a.webp?v=1',
      ms: 2200,
    },
    {
      id: 'b',
      name: 'Moths at dusk',
      summary:
        'The lamp brightens to a golden evening glow and two small moths flutter in, loop around the glass and drift off as the light settles back.',
      src: '/icons/anim/streetlight/concept-b.webp?v=1',
      ms: 2200,
    },
    {
      id: 'c',
      name: 'Turn and ping',
      summary:
        'The lantern does one smooth 3D turn on its bracket, showing its iron frame and glass, and the candle pings brighter as it comes back to face you.',
      src: '/icons/anim/streetlight/concept-c.webp?v=1',
      ms: 2200,
    },
  ],
}

export interface LabIconOption {
  id: string
  label: string
  src: string
}

/** Proposed legend icons shown next to the current one for sign-off. */
export const LAB_ICON_OPTIONS: Partial<Record<IssueCategory, readonly LabIconOption[]>> = {
  fly_tipping: [
    { id: 'tied', label: 'Proposed rest icon · tied bag, shadow, re-centred', src: '/icons/fly_tipping-tied-v2.png?v=1' },
    { id: 'spilled', label: 'Held state · spilled (while selected)', src: '/icons/fly_tipping-spilled-v2.png?v=1' },
  ],
  graffiti: [
    { id: 'dripped', label: 'Legend icon now · drips only (= held last frame)', src: '/icons/graffiti-metal-dripped.png?v=3' },
    { id: 'clean', label: 'Clip start · clean can (not an icon)', src: '/icons/graffiti-metal-clean.png?v=3' },
  ],
  damaged_pavements: [
    { id: 'crumbled', label: 'Legend icon now · cracked, sunk + front edge crumbled (= held last frame)', src: '/icons/pavements-crumbled-v5.png?v=1' },
    { id: 'intact', label: 'Clip start · same slab, intact (not an icon)', src: '/icons/pavements-slab-intact.png?v=1' },
  ],
  potholes: [
    { id: 'coned', label: 'Legend icon now · cone in the pothole (= held last frame)', src: '/icons/potholes-coned.png?v=1' },
    { id: 'intact', label: 'Clip start · clean tile (not an icon)', src: '/icons/potholes-intact.png?v=1' },
  ],
}

/** Heading and blurb above a category's featured row. */
export const LAB_FEATURED_COPY: Partial<Record<IssueCategory, { title: string; blurb: string }>> = {
  fly_tipping: {
    title: 'the bag rips',
    blurb:
      'A full, tied bin bag splits and spills its rubbish, the way it looks on the street. Hold keeps the spill while the category is selected and fades back to the tied bag on deselect. Polished version first, the previous Hold beside it for comparison.',
  },
  graffiti: {
    title: 'metal can, big spray + drips · on legend',
    blurb:
      'A new plain metal can so the paint shows straight away: a big pink spray cloud billows out and fades away completely, while paint drips down the side, then it holds on the dripped can. Drawn in code over a generated can still. v1 (small spray + puff) is under earlier concepts. Now on the map legend; the old striped-can scene is beside it for comparison.',
  },
  damaged_pavements: {
    title: 'the same slab cracks, sinks and crumbles away · on legend',
    blurb:
      'The current icon\'s slab starts whole with no cracks: hairlines appear, grow and open into deep breaks, then the slab splits into pieces along them. Some pieces sink and one rises and tilts up, so you see raised and lower parts with broken side walls and shadow in the steps. Then a cascade of chips and chunks crumbles off the bottom/front edge and corners and into the gaps, leaving a ragged front edge and a pile of rubble at the base, while the top, left and right edges stay crisp; the dust clears. Plays once on select and holds; the held frame is the legend icon, so there is no jump and deselect stays put. Now on the map legend; the old slab scene is beside it for comparison, and v4, v3, v2, v1 and the A/B/C ideas are under earlier concepts.',
  },
  potholes: {
    title: 'pothole, then a cone',
    blurb:
      'A clean tile cracks open into a pothole and an emergency cone is dropped straight into it. Plays once on select and holds; the held frame is the proposed new legend icon, so there is no jump at the end and deselect stays put. Now on the map legend; the old growing-crater clip is beside it for comparison.',
  },
}

export const LAB_CONCEPT_SRCS: readonly string[] = Object.values(LAB_CONCEPTS).flatMap(
  (list) => (list ?? []).map((item) => item.src).filter(Boolean),
)
