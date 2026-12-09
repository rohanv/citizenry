import type { Choreography, MapDirective } from '@/lib/map/directives'

export interface Choreographer {
  play: (script: Choreography) => void
  stop: () => void
}

/**
 * Sequences map directives. The caller applies each one.
 * A new play() interrupts whatever is still queued.
 */
export function createChoreographer(options: {
  reducedMotion: boolean
  apply: (directive: MapDirective) => void
  /** Fires after the sequence has been readable for a moment. A stop() or a new play() cancels it. */
  onDone?: () => void
}): Choreographer {
  let timers: number[] = []
  return {
    play(script) {
      this.stop()
      const last = script.steps.reduce((max, step) => Math.max(max, step.at), 0)
      if (options.reducedMotion) {
        for (const step of script.steps) options.apply(step.directive)
      } else {
        for (const step of script.steps) {
          timers.push(window.setTimeout(() => options.apply(step.directive), step.at))
        }
      }
      // Keep the spoken place through the card, then let the view lead again.
      timers.push(window.setTimeout(() => options.onDone?.(), last + 4200))
    },
    stop() {
      for (const timer of timers) window.clearTimeout(timer)
      timers = []
    },
  }
}
