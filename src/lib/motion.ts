export function motionDuration(ms: number): number {
  if (typeof window === 'undefined') return ms
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : ms
}

/** Stagger marker pulses so the city does not blink in unison. */
export function delayFromId(id: string): string {
  let hash = 0
  for (let index = 0; index < id.length; index += 1) {
    hash = (hash + id.charCodeAt(index) * (index + 3)) % 22
  }
  return `${(hash / 10).toFixed(1)}s`
}
