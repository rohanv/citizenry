/**
 * The animation lab is a separate page from the map. There is no router:
 * `/animation-lab` (any path that includes that segment) or `?page=animation-lab`.
 */
export function isAnimationLab(
  loc: Pick<Location, 'pathname' | 'search'> = window.location,
): boolean {
  if (loc.pathname.toLowerCase().includes('animation-lab')) return true
  return new URLSearchParams(loc.search).get('page') === 'animation-lab'
}
