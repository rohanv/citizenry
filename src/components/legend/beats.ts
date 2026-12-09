import type { IssueCategory } from '@/types/issue'

export interface BeatStep {
  /** Start of this beat on the scene clock, 0..1. Steps are in order. */
  at: number
  label: string
  text: string
}

/** Locked description of one legend click. The lab reads this; the pixels live in `scenes.tsx`. */
export interface CinematicBeat {
  title: string
  summary: string
  steps: BeatStep[]
}

/**
 * Approved click beats, one per category. Wording tracks the scene each legend
 * chip already plays: fly-tipping video delight, pothole cone settle,
 * street-light brownout and strike, and the rest of the set.
 */
export const CINEMATIC_BEATS: Record<IssueCategory, CinematicBeat> = {
  fly_tipping: {
    title: 'Bag settles',
    summary:
      'Airbnb-style continuous micro-delight: the 3D fly-tip bag softens, folds roll, and bottles rock as one fluid object — then settles. No stitched stills.',
    steps: [
      {
        at: 0,
        label: 'Alive',
        text: 'The bag compresses and breathes; plastic folds roll continuously.',
      },
      {
        at: 0.35,
        label: 'Rock',
        text: 'Cardboard and bottles soft-rock in place like a tiny physical object.',
      },
      {
        at: 0.7,
        label: 'Settle',
        text: 'Motion eases; the icon lands back in its idle pose.',
      },
    ],
  },
  potholes: {
    title: 'Crater then cone',
    summary:
      'Empty intact carriageway — a crater reveals and grows. Only once the hole is full does the orange cone drop in and settle on the idle icon.',
    steps: [
      {
        at: 0,
        label: 'Intact',
        text: 'Solid asphalt, no cone yet.',
      },
      {
        at: 0.2,
        label: 'Grow',
        text: 'A crater opens and deepens in the centre.',
      },
      {
        at: 0.72,
        label: 'Cone drop',
        text: 'The cone drops onto the top-right corner and settles.',
      },
    ],
  },
  broken_street_lights: {
    title: 'Brownout and strike',
    summary:
      'The lamp flickers through a brownout. Sparks fall, the moths lose the glow, and a strike — flare and ring — flashes the head back to a steady light.',
    steps: [
      {
        at: 0,
        label: 'Moths',
        text: 'Two moths orbit the lit head.',
      },
      {
        at: 0.1,
        label: 'Brownout',
        text: 'The head chops between flare and near-dark. Sparks drop. The moths fall away as the light dies.',
      },
      {
        at: 0.7,
        label: 'Strike',
        text: 'A cross flare and an expanding ring. The lamp peaks, then eases to a steady light.',
      },
    ],
  },
  graffiti: {
    title: 'Tag, drip, and wipe',
    summary:
      'The can shakes, mist blooms, and a tag draws across the wall. Paint drips and beads, a wipe clears the mark, and the can settles home.',
    steps: [
      {
        at: 0,
        label: 'Shake',
        text: 'The can shivers, then sweeps in to start the line.',
      },
      {
        at: 0.19,
        label: 'Mist',
        text: 'A cloud blooms off the nozzle.',
      },
      {
        at: 0.22,
        label: 'Tag',
        text: 'The line draws across the wall while droplets spray ahead of it.',
      },
      {
        at: 0.5,
        label: 'Drip',
        text: 'Two runs of paint drop and bead at the bottom of the tag.',
      },
      {
        at: 0.7,
        label: 'Wipe',
        text: 'A highlight wipes the tag off. Three stars pop, and the can and mist return.',
      },
    ],
  },
  damaged_pavements: {
    title: 'Crack and reseat',
    summary:
      'The slab shudders and cracks spider from the break. A flag lifts, sheds grit into the gap, then drops back flush with a click.',
    steps: [
      {
        at: 0,
        label: 'Shock',
        text: 'The slab jolts. Hairline cracks spider out from the break.',
      },
      {
        at: 0.28,
        label: 'Lift',
        text: 'A flag rises and tilts. The gap shows, and grit spills off the edge.',
      },
      {
        at: 0.6,
        label: 'Slam',
        text: 'The piece drops home. Dust kicks up around the joint.',
      },
      {
        at: 0.86,
        label: 'Click',
        text: 'It seats flush. A small registration mark flashes, and the cracks fade.',
      },
    ],
  },
  overgrown_vegetation: {
    title: 'Surge and shed',
    summary:
      'The crown surges and sways. Tendrils curl out, a bloom opens, and leaves drift off on the wind before the growth settles back to the shrub.',
    steps: [
      {
        at: 0,
        label: 'Surge',
        text: 'The crown shoots up and starts to sway, brighter and fuller.',
      },
      {
        at: 0.08,
        label: 'Tendrils',
        text: 'Four shoots draw out and curl back on themselves.',
      },
      {
        at: 0.28,
        label: 'Bloom',
        text: 'A flower opens in the crown.',
      },
      {
        at: 0.44,
        label: 'Shed',
        text: 'Leaves drift off and wind streaks cross the bush.',
      },
      {
        at: 0.7,
        label: 'Settle',
        text: 'The growth compresses and returns to the resting shrub.',
      },
    ],
  },
  abandoned_vehicles: {
    title: 'Sheet, sag, and ticket',
    summary:
      'A cover is ripped off the car. The mirror snaps loose, a tyre hisses flat, and a penalty ticket flutters onto the glass before the scene returns to the resting car.',
    steps: [
      {
        at: 0,
        label: 'Sheet',
        text: 'A cover rips off the roof and flies clear, throwing dust.',
      },
      {
        at: 0.34,
        label: 'Mirror',
        text: 'The wing mirror snaps out and wobbles.',
      },
      {
        at: 0.42,
        label: 'Sag',
        text: 'The body leans onto a flat tyre. A hiss leaves the wheel.',
      },
      {
        at: 0.52,
        label: 'Ticket',
        text: 'A yellow penalty notice flutters down onto the glass.',
      },
      {
        at: 0.86,
        label: 'Restore',
        text: 'Dust thins, the car eases upright, and the ticket fades out.',
      },
    ],
  },
  flooding_drainage: {
    title: 'Well and swirl',
    summary:
      'Bubbles break the surface and a dome of water wells up. The drop falls, rings spread, and the puddle swirls down the gully before the drop gathers again.',
    steps: [
      {
        at: 0,
        label: 'Bubbles',
        text: 'Small bubbles break across the puddle.',
      },
      {
        at: 0.16,
        label: 'Well',
        text: 'A dome of water swells up out of the standing water and holds.',
      },
      {
        at: 0.3,
        label: 'Fall',
        text: 'The drop stretches, lets go, and bursts into rings.',
      },
      {
        at: 0.7,
        label: 'Swirl',
        text: 'The puddle spirals down the gully.',
      },
      {
        at: 0.84,
        label: 'Reform',
        text: 'The drop gathers back on the surface.',
      },
    ],
  },
  broken_street_furniture: {
    title: 'Crack, bolt, and tape',
    summary:
      'The bench tips. A crack runs the seat and throws chips, a bolt spins out and threads back in, and an out-of-order ribbon flashes across before the bench sits straight.',
    steps: [
      {
        at: 0,
        label: 'Tip',
        text: 'The bench rocks onto its front leg.',
      },
      {
        at: 0.14,
        label: 'Crack',
        text: 'A split runs the seat. Wood chips fly off the break.',
      },
      {
        at: 0.28,
        label: 'Bolt',
        text: 'A bolt spins out, hangs in the air, and threads back into the frame.',
      },
      {
        at: 0.46,
        label: 'Tape',
        text: 'An out-of-order ribbon snaps across the bench and flickers.',
      },
      {
        at: 0.76,
        label: 'Seat',
        text: 'The seat and frame ease back straight.',
      },
    ],
  },
  noise_antisocial: {
    title: 'Blast and shatter',
    summary:
      'The horn punches. Rings race outward, a warning and a waveform pop and shatter, then the rings pull back in and the horn settles.',
    steps: [
      {
        at: 0,
        label: 'Blast',
        text: 'The horn punches in and the rig shakes. The painted waves drop out.',
      },
      {
        at: 0.15,
        label: 'Rings',
        text: 'Three rings race outward from the bell.',
      },
      {
        at: 0.28,
        label: 'Pop',
        text: 'A “!!” and a waveform burst, hold, then shatter into shards.',
      },
      {
        at: 0.62,
        label: 'Return',
        text: 'The rings pull back into the horn.',
      },
      {
        at: 0.84,
        label: 'Rest',
        text: 'The waves come back and a last puff leaves the bell.',
      },
    ],
  },
}
