import type { IssueCategory } from '@/types/issue'

export interface Story {
  title: string
  description: string
}

export const STORIES = {
  fly_tipping: [
    {
      title: 'Mattress and bags on {street}',
      description:
        'Left on the pavement over the weekend. The pile is narrowing the footway outside the shops.',
    },
    {
      title: "Builder's waste beside the bins on {street}",
      description:
        'Plasterboard, timber, and a broken chair. It has sat there since collection day.',
    },
    {
      title: 'Black sacks in the alley off {street}',
      description:
        'Household waste, not in the bins. People are stepping into the road to get past.',
    },
    {
      title: 'Fridge dumped at the end of {street}',
      description: 'A fridge and two bags, just off the corner. It is not on a collection round.',
    },
    {
      title: 'Rubble spilling onto {street}',
      description: 'Soil and brick have slid off a driveway and onto the footway.',
    },
  ],
  potholes: [
    {
      title: 'Pothole opening on {street}',
      description: 'A deep patch on the wheel line. Cyclists are swinging out to avoid it.',
    },
    {
      title: 'Broken edge at the junction on {street}',
      description: 'The carriageway is crumbling where buses pull in. It has grown this week.',
    },
    {
      title: 'Sunken repair on {street}',
      description: 'An old trench has dropped. Water sits in it after rain.',
    },
    {
      title: 'Pothole on the cycle approach to {street}',
      description: 'Right where people turn. The edge is sharp.',
    },
    {
      title: 'Pothole by the crossing on {street}',
      description: 'Just before the studs. Easy to miss when the road is wet.',
    },
  ],
  broken_street_lights: [
    {
      title: 'Street light out on {street}',
      description: 'The column outside the terrace has been dark for several nights.',
    },
    {
      title: 'Flickering lamp on {street}',
      description: 'It cycles on and off after dusk. The rest of the road is fine.',
    },
    {
      title: 'Two dark columns on {street}',
      description: 'A short stretch with no light between the junctions.',
    },
    {
      title: 'Lamp still lit at noon on {street}',
      description: 'Day-burning. It looks like a failed sensor rather than a supply fault.',
    },
    {
      title: 'Light out by the alley on {street}',
      description: 'The cut-through is dark even when the main road is lit.',
    },
  ],
  graffiti: [
    {
      title: 'Tags across the shutters on {street}',
      description: 'Fresh paint on three shopfronts. The brick above is still clear.',
    },
    {
      title: 'Graffiti on the bridge at {street}',
      description: 'Large letters on the parapet, visible from the pavement.',
    },
    {
      title: 'Paint on the hall facing {street}',
      description: 'The side wall was clear last month. This is new.',
    },
    {
      title: 'Tags on the street cabinet, {street}',
      description: 'The cabinet at the corner is covered. The wall behind it is not.',
    },
    {
      title: 'Paint on the park gate, {street}',
      description: 'The entrance gate and the nearby bin housing.',
    },
  ],
  damaged_pavements: [
    {
      title: 'Uneven paving on {street}',
      description: 'A rocking slab outside the shops. It holds water and trips people.',
    },
    {
      title: 'Broken kerb at the crossing on {street}',
      description: 'The dropped kerb has crumbled. Wheels catch on the lip.',
    },
    {
      title: 'Missing pavers on {street}',
      description: 'Two slabs are gone, leaving a sandy hole in the footway.',
    },
    {
      title: 'Tree roots lifting {street}',
      description: 'The pavement has risen along the roots. The slope is sharp.',
    },
    {
      title: 'Sunken cover on the pavement, {street}',
      description: 'The cover sits below the slabs. Easy to turn an ankle after dark.',
    },
  ],
  overgrown_vegetation: [
    {
      title: 'Brambles over the footway on {street}',
      description: 'Growth from the boundary is across half the pavement.',
    },
    {
      title: 'Hedge uncut along {street}',
      description: 'It has pushed people toward the kerb for a fortnight.',
    },
    {
      title: 'Weeds covering the gully on {street}',
      description: 'The channel is hidden, so the path stays wet after rain.',
    },
    {
      title: 'Branches at head height on {street}',
      description: 'The street tree needs a crown lift. People are ducking.',
    },
    {
      title: 'Overgrown cut-through off {street}',
      description: 'The alley is narrowing. The lighting is fine. The growth is the issue.',
    },
  ],
  abandoned_vehicles: [
    {
      title: 'Van parked for weeks on {street}',
      description: 'Same spot, a flat tyre, and notices starting to fade. It is on the carriageway.',
    },
    {
      title: 'Car on the pavement, {street}',
      description: 'It has not moved in a long while and is blocking the footway.',
    },
    {
      title: 'Car that has not moved on {street}',
      description: 'Leaves have settled on the glass. Neighbours do not recognise it.',
    },
    {
      title: 'Trailer left on {street}',
      description: 'Untethered from a vehicle, taking two bays near the corner.',
    },
    {
      title: 'Covered motorbike left on {street}',
      description: 'The cover has split. It has been there through several weeks.',
    },
  ],
  flooding_drainage: [
    {
      title: 'Standing water over the drain on {street}',
      description: 'The gully does not take the rain. The crossing floods.',
    },
    {
      title: 'Blocked drain at the bottom of {street}',
      description: 'Water pools against the kerb and then onto the footway.',
    },
    {
      title: 'Slow drain on {street}',
      description: 'It backs up in ordinary rain, not only in storms.',
    },
    {
      title: 'Flooded dip outside the shops, {street}',
      description: 'A low point holds water across the way people actually walk.',
    },
    {
      title: 'Gully full of silt on {street}',
      description: 'The grate is visible and packed. It overflowed last night.',
    },
  ],
  broken_street_furniture: [
    {
      title: 'Broken bench on {street}',
      description: 'A slat is gone and the frame rocks. The safe end is still in use.',
    },
    {
      title: 'Damaged bin on {street}',
      description: 'The door hangs open and waste is spilling beside it.',
    },
    {
      title: 'Loose railing at the steps, {street}',
      description: 'The handrail wobbles. The steps themselves are sound.',
    },
    {
      title: 'Fallen bollard on {street}',
      description: 'It is lying on the pavement near the dropped kerb.',
    },
    {
      title: 'Leaning sign on {street}',
      description: 'The post is out of the ground and the sign faces the wrong way.',
    },
  ],
  noise_antisocial: [
    {
      title: 'Late noise from the courtyard off {street}',
      description: 'Music most nights after midnight, carrying into the bedrooms at the back.',
    },
    {
      title: 'Regular late noise on {street}',
      description: 'A weekend pattern outside the same doorway, not a one-off evening.',
    },
    {
      title: 'Idling engines on {street}',
      description: 'Cars gather late, engines running, under the bedroom windows.',
    },
    {
      title: 'Early collections on {street}',
      description: 'Glass and bins well before the published time, several mornings running.',
    },
    {
      title: 'Persistent alarm on {street}',
      description: 'A shop alarm sounding for long stretches, including overnight.',
    },
  ],
} satisfies Record<IssueCategory, readonly Story[]>

export const ASSESSMENTS = {
  fly_tipping: [
    'Likely a repeat spot. Similar piles have been reported within a short walk.',
    'On the public footway, so a crew visit is the usual next step.',
    'The timing sits just after refuse day. The collection pattern is worth a look.',
    'Neighbours have confirmed the same pile, which makes one clear job.',
  ],
  potholes: [
    'On a line used by buses and cycles. The edge is the part most likely to worsen.',
    'Several carriageway defects sit close together and may be one works order.',
    'Depth is the concern. It is already changing how people ride through here.',
    'A failed patch rather than a new hole. The joint is opening up.',
  ],
  broken_street_lights: [
    'A dark stretch between working lamps. It reads as a single column fault.',
    'The outage is overnight, when the footway is most used.',
    'Day-burning points to a sensor, not a supply issue.',
    'Two neighbouring columns are out, so the fault may be shared.',
  ],
  graffiti: [
    'Fresh, and limited to a few surfaces. An early clean usually holds.',
    'On a structure people pass daily. It is visual, not a safety defect.',
    'The same wall was clear recently, so this is a new report.',
    'A small site, straightforward for the street-care team.',
  ],
  damaged_pavements: [
    'A trip on the line people actually walk. Worth marking until the slabs are reset.',
    'The defect is at a crossing, so it affects wheels as well as people on foot.',
    'Roots are lifting a short run. A local reset is more likely than a long relay.',
    'Water sits in the dip, which will worsen the break in frost.',
  ],
  overgrown_vegetation: [
    'Growth is across the footway, not just untidy. A cut-back restores the width.',
    'It is hiding the gully, which links this to the drainage nearby.',
    'A crown lift would clear head height without losing the tree.',
    'The alley is the issue. The main road itself is fine.',
  ],
  abandoned_vehicles: [
    'Stationary for a long period. The usual path is a notice, then removal if nobody claims it.',
    'It is on the footway, so it is more than a parking nuisance.',
    'Neighbours do not recognise it as belonging to the street.',
    'One vehicle, one bay. A straightforward case for the abandoned-vehicle process.',
  ],
  flooding_drainage: [
    'The gully is not taking ordinary rain. A clean is the likely first job.',
    'This is the low point on the road, where water gathers in moderate showers.',
    'A dry-weather weep would suggest a leak. This one follows rain.',
    'Close to other water reports. They may share a silted run.',
  ],
  broken_street_furniture: [
    'A repair, not a replacement, by the look of it. The frame is still sound.',
    'The bin is spilling, so it is now a waste issue as well as a broken door.',
    'The handrail moves. Worth fixing before the steps themselves become the problem.',
    'Small, visible, and on a walking route.',
  ],
  noise_antisocial: [
    'A repeating pattern rather than a single night. Useful as a log for the noise team.',
    'Reported by more than one household, which strengthens the case.',
    'The hours sit outside what the street would usually expect.',
    'Worth setting beside any existing premises agreement for this frontage.',
  ],
} satisfies Record<IssueCategory, readonly string[]>
