export const LONDON = {
  longitude: -0.11,
  latitude: 51.505,
  zoom: 11.35,
  bearing: -18,
  pitch: 58,
} as const

/** Citizen-like Mapbox Standard basemap. */
export const LONDON_MAP_STYLE = 'mapbox://styles/mapbox/standard' as const

export type BasemapLight = 'day' | 'night'

/** Light green select — pulsing search-building highlight. */
export const BUILDING_SELECT_COLOR = '#34D399'
export const BUILDING_HIGHLIGHT_COLOR = '#6EE7B7'

export function basemapConfig(lightPreset: BasemapLight = 'night') {
  return {
    basemap: {
      lightPreset,
      theme: 'default' as const,
      show3dObjects: true,
      // Required for buildings featureset select/highlight (landmarks are 3D models).
      show3dLandmarks: false,
      colorBuildingSelect: BUILDING_SELECT_COLOR,
      colorBuildingHighlight: BUILDING_HIGHLIGHT_COLOR,
      showPointOfInterestLabels: true,
      showTransitLabels: true,
      showPlaceLabels: true,
      showRoadLabels: true,
    },
  }
}

export const LONDON_MAP_CONFIG = basemapConfig('night')

/** South-west, north-east. Keeps exploration inside Greater London. */
export const LONDON_MAX_BOUNDS: [[number, number], [number, number]] = [
  [-0.62, 51.22],
  [0.42, 51.74],
]

export const LONDON_BBOX = '-0.62,51.22,0.42,51.74'
