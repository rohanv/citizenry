import type { BasemapLight } from '@/data/london'

/** Shared paint for ward / council highlighting on the lab and the main map. */

export const SEL_FILL = 'rgba(255, 159, 26, 0.14)'
export const SEL_LINE = 'rgba(255, 122, 48, 0.75)'
export const SEL_LINE_FAINT = 'rgba(255, 122, 48, 0.42)'
export const HOVER_FILL = 'rgba(255, 159, 26, 0.08)'
export const HOVER_LINE = 'rgba(255, 122, 48, 0.6)'

/** At night, light the highlight so it stays visible on the dark basemap (lab darkfix). */
export function wardGlow(light: BasemapLight) {
  const glow = light === 'night' ? 1 : 0
  return {
    fillGlow: { 'fill-emissive-strength': glow },
    lineGlow: { 'line-emissive-strength': glow },
  }
}

export function wardGridLine(light: BasemapLight) {
  return light === 'night' ? 'rgba(240, 235, 227, 0.16)' : 'rgba(28, 25, 21, 0.16)'
}
