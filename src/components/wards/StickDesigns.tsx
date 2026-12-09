import { useEffect, useState, type HTMLAttributes, type ReactNode, type RefObject } from 'react'
import { cn } from '@/lib/utils'

/**
 * Wards lab: treatments for the edge between the sticky search block and the
 * scrolling ward list (`&stick=k1..k5`). The fade or shadow only appears once
 * content has scrolled underneath. Motion is opacity/shadow only (no
 * backdrop-filter animation) and is off under reduced motion.
 */

export type StickId = 'k1' | 'k2' | 'k3' | 'k4' | 'k5'
export const STICK_DESIGNS: { id: StickId; name: string; short: string }[] = [
  { id: 'k1', name: 'Scroll fade', short: 'A soft gradient under the header, so rows dissolve rather than cut' },
  { id: 'k2', name: 'Docked header', short: 'Hairline and a light shadow appear on the tools block once content is underneath' },
  { id: 'k3', name: 'Compact on scroll', short: 'The search condenses and merges with the Wards row, with a hairline below' },
  { id: 'k4', name: 'Inset well', short: 'The list sits in a rounded inset container, so the search clearly sits above it' },
  { id: 'k5', name: 'Sticky expanded', short: 'A fade at the edge, and the expanded ward’s row sticks beneath the search so it is never sliced' },
]
export const STICK_IDS = STICK_DESIGNS.map((d) => d.id) as string[]
/** Default: the tools block docks with a hairline and light shadow once the list is scrolled. */
export const DEFAULT_STICK: StickId = 'k2'
export const isStick = (id: string): id is StickId => STICK_IDS.includes(id)

const EASE = 'ease-[cubic-bezier(0.3,0.7,0.2,1)]'
const still = 'motion-reduce:transition-none'

/** True once the list has scrolled away from the top. */
export function useScrolled(root: RefObject<HTMLElement | null>, on: boolean, resetKey?: unknown) {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    if (!on) {
      setScrolled(false)
      return
    }
    let el: HTMLElement | null = null
    let raf = 0
    const read = () => {
      const node = el ?? root.current
      if (!node) return
      setScrolled(node.scrollTop > 1)
    }
    const bind = () => {
      el = root.current
      if (!el) return false
      read()
      el.addEventListener('scroll', read, { passive: true })
      el.setAttribute('data-stick-bound', '1')
      return true
    }
    const tryBind = () => {
      if (bind()) return
      raf = requestAnimationFrame(tryBind)
    }
    tryBind()
    return () => {
      if (raf) cancelAnimationFrame(raf)
      el?.removeEventListener('scroll', read)
    }
  }, [on, root, resetKey])
  return scrolled
}

/** True when a sticky row has reached the top of the scroller. */
export function useStuck(el: RefObject<HTMLElement | null>, enabled: boolean) {
  const [stuck, setStuck] = useState(false)
  useEffect(() => {
    if (!enabled) {
      setStuck(false)
      return
    }
    let node: HTMLElement | null = null
    let scroller: HTMLElement | null = null
    let raf = 0
    const read = () => {
      if (!node || !scroller) return
      const er = node.getBoundingClientRect()
      const pr = scroller.getBoundingClientRect()
      setStuck(er.top <= pr.top + 4)
    }
    const bind = () => {
      node = el.current
      scroller = node?.closest('.panel-scroll') as HTMLElement | null
      if (!node || !scroller) return false
      read()
      scroller.addEventListener('scroll', read, { passive: true })
      return true
    }
    const tryBind = () => {
      if (bind()) return
      raf = requestAnimationFrame(tryBind)
    }
    tryBind()
    return () => {
      if (raf) cancelAnimationFrame(raf)
      scroller?.removeEventListener('scroll', read)
    }
  }, [el, enabled])
  return stuck
}

/** Soft panel-colour wash at the top of the scroller. Hidden at rest. */
export function StickFade({ on }: { on: boolean }) {
  return (
    <div
      aria-hidden
      data-stick-fade
      className={cn(
        'pointer-events-none absolute inset-x-0 top-0 z-[1] h-6 transition-opacity duration-300',
        EASE,
        still,
        on ? 'opacity-100' : 'opacity-0',
      )}
      style={{
        background:
          'linear-gradient(to bottom, var(--color-paper) 0%, color-mix(in srgb, var(--color-paper) 85%, transparent) 40%, transparent 100%)',
      }}
    />
  )
}

/** Fade that hangs off a stuck expanded-row header. */
export function StickRowFade({ on }: { on: boolean }) {
  return (
    <div
      aria-hidden
      data-stick-row-fade
      className={cn(
        'pointer-events-none absolute inset-x-0 top-full z-[1] h-4 transition-opacity duration-300',
        EASE,
        still,
        on ? 'opacity-100' : 'opacity-0',
      )}
      style={{
        background:
          'linear-gradient(to bottom, color-mix(in srgb, var(--color-paper) 88%, transparent), transparent)',
      }}
    />
  )
}

/** Docked header (k2): a hairline and light shadow on the block once content is underneath. */
export function StickDock({
  scrolled,
  night,
  className,
  children,
  ...rest
}: {
  scrolled: boolean
  night: boolean
  className?: string
  children?: ReactNode
} & HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'shrink-0 transition-[box-shadow,padding,background-color] duration-300 motion-reduce:transition-none',
        scrolled &&
          (night
            ? 'border-b border-ink/15 pb-3 shadow-[0_8px_18px_-12px_rgb(0_0_0/0.7)]'
            : 'border-b border-ink/10 pb-3 shadow-[0_8px_18px_-12px_rgb(28_25_21/0.35)]'),
        className,
      )}
      data-stick={DEFAULT_STICK}
      data-scrolled={scrolled ? 'true' : 'false'}
      {...rest}
    >
      {children}
    </div>
  )
}
