import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { TIME_WINDOWS } from '@/lib/place/window'
import { cn } from '@/lib/utils'
import type { TimeWindowId } from '@/types/place'

const LAST = TIME_WINDOWS.length - 1


/**
 * A stepped slider for the reading window. The thumb glides between stops,
 * the track fills up to it, and it can be clicked, dragged or driven by keys.
 */
export function TimeWindowControl({
  value,
  onChange,
  className,
}: {
  value: TimeWindowId
  onChange: (id: TimeWindowId) => void
  className?: string
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState(false)
  const index = Math.max(
    0,
    TIME_WINDOWS.findIndex((item) => item.id === value),
  )
  const current = TIME_WINDOWS[index]!

  // Remember which way the pill last travelled, so its leading edge can
  // race ahead and the trailing edge catch up: a liquid stretch then settle.
  const [seen, setSeen] = useState(index)
  const [dir, setDir] = useState<1 | -1>(1)
  const [pulse, setPulse] = useState(0)
  if (seen !== index) {
    setDir(index > seen ? 1 : -1)
    setSeen(index)
    setPulse((n) => n + 1)
  }

  const choose = (i: number) => {
    const next = TIME_WINDOWS[Math.min(LAST, Math.max(0, i))]!
    if (next.id !== value) onChange(next.id)
  }

  const indexAt = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0) return index
    // Each option owns an equal column, so pick the column under the pointer.
    const ratio = Math.min(0.9999, Math.max(0, (clientX - rect.left) / rect.width))
    return Math.floor(ratio * TIME_WINDOWS.length)
  }

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragging(true)
    choose(indexAt(event.clientX))
  }
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (dragging) choose(indexAt(event.clientX))
  }
  const endDrag = () => setDragging(false)

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }
    if (event.key in step) {
      event.preventDefault()
      event.stopPropagation()
      choose(index + step[event.key]!)
    } else if (event.key === 'Home') {
      event.preventDefault()
      choose(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      choose(LAST)
    }
  }

  const count = TIME_WINDOWS.length

  return (
    <div className={cn('min-w-0 select-none', className)}>
      <p className="text-[11px] font-medium tracking-[0.16em] text-mist uppercase" id="time-window-label">
        Time
      </p>

      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-labelledby="time-window-label"
        aria-valuemin={0}
        aria-valuemax={LAST}
        aria-valuenow={index}
        aria-valuetext={current.label}
        data-timeline={value}
        className={cn(
          'time-track relative mt-2 grid cursor-pointer touch-none rounded-[8px] border border-ink/10 bg-paper-2 p-1 outline-none',
          'focus-visible:ring-2 focus-visible:ring-ink/20',
          dragging && 'cursor-grabbing',
        )}
        style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={onKeyDown}
      >
        {/* Sliding pill: leading edge springs ahead, trailing edge follows. */}
        <span
          aria-hidden
          className="time-pill absolute top-1 bottom-1 rounded-[6px] border border-ink/10 bg-elevated"
          data-dir={dir > 0 ? 'right' : 'left'}
          data-dragging={dragging || undefined}
          style={{
            left: `calc(0.25rem + ${index} * ((100% - 0.5rem) / ${count}))`,
            right: `calc(0.25rem + ${LAST - index} * ((100% - 0.5rem) / ${count}))`,
          }}
        >
          <span key={pulse} className={cn('absolute inset-0 rounded-[6px]', pulse > 0 && 'time-pill-glint')} />
        </span>
        {TIME_WINDOWS.map((item, i) => (
          <button
            key={item.id}
            type="button"
            tabIndex={-1}
            data-window={item.id}
            aria-label={item.label}
            className={cn(
              'relative z-10 py-1.5 text-xs leading-none whitespace-nowrap transition-[color,transform] duration-200 active:scale-95',
              i === index ? 'font-semibold text-ink' : 'text-mist hover:text-ink',
            )}
            onClick={() => choose(i)}
          >
            <span key={i === index ? `on-${pulse}` : 'off'} className={cn('inline-block', i === index && pulse > 0 && 'time-label-pop')}>
              {item.short}
            </span>
          </button>
        ))}
      </div>
      <p key={current.id} className="mt-1.5 animate-rise text-xs leading-snug text-mist">
        {current.opening}
      </p>
    </div>
  )
}
