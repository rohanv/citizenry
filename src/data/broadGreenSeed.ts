import type { StreetSlot } from '@/data/streetSeed'

/**
 * Extra simulated reports on real Broad Green (Croydon) streets, appended after
 * the generated STREET_SLOTS so existing issue ids and random fields stay put.
 * Coordinates sit inside the ONS Broad Green ward polygon. The issues themselves
 * are simulated; street names are real.
 */
export const BROAD_GREEN_SLOTS: readonly StreetSlot[] = [
  ['Croydon', 'Broad Green', 'London Road', 51.3793, -0.1026, 'broken_street_lights', 'main'],
  ['Croydon', 'Broad Green', 'London Road', 51.381, -0.1042, 'potholes', 'main'],
  ['Croydon', 'Broad Green', 'London Road', 51.3834, -0.1064, 'noise_antisocial', 'main'],
  ['Croydon', 'Broad Green', 'London Road', 51.3854, -0.1079, 'damaged_pavements', 'main'],
  ['Croydon', 'Broad Green', 'London Road', 51.3822, -0.1052, 'fly_tipping', 'main'],
  ['Croydon', 'Broad Green', 'London Road', 51.3802, -0.1035, 'broken_street_furniture', 'main'],
  ['Croydon', 'Broad Green', 'Mitcham Road', 51.382, -0.11, 'potholes', 'main'],
  ['Croydon', 'Broad Green', 'Mitcham Road', 51.3835, -0.1115, 'broken_street_lights', 'main'],
  ['Croydon', 'Broad Green', 'Handcroft Road', 51.3805, -0.107, 'fly_tipping', 'local'],
  ['Croydon', 'Broad Green', 'Handcroft Road', 51.3808, -0.1064, 'broken_street_lights', 'local'],
  ['Croydon', 'Broad Green', 'Sumner Road', 51.3808, -0.1035, 'broken_street_lights', 'local'],
  ['Croydon', 'Broad Green', 'Sumner Road', 51.3806, -0.1028, 'damaged_pavements', 'local'],
  ['Croydon', 'Broad Green', 'Campbell Road', 51.381, -0.1055, 'noise_antisocial', 'local'],
  ['Croydon', 'Broad Green', 'Canterbury Road', 51.384, -0.1095, 'fly_tipping', 'local'],
  ['Croydon', 'Broad Green', 'Factory Lane', 51.3785, -0.108, 'abandoned_vehicles', 'local'],
  ['Croydon', 'Broad Green', 'Broad Green Avenue', 51.386, -0.1075, 'overgrown_vegetation', 'local'],
  ['Croydon', 'Broad Green', 'Derby Road', 51.383, -0.1048, 'graffiti', 'local'],
  ['Croydon', 'Broad Green', 'Parsons Mead', 51.3798, -0.109, 'flooding_drainage', 'local'],
]
