import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, ImageOff, Maximize2, Minimize2, Pause, Play, Volume2, VolumeX, X } from 'lucide-react'
import {
  elementFullscreenSupported,
  exitFullscreen,
  fullscreenElement,
  leaveNativeVideoFullscreen,
  onFullscreenChange,
} from '@/lib/fullscreen'
import { cn } from '@/lib/utils'
import type { IllustrativeMedia, IllustrativeVideo } from '@/data/issuePhotos'

export const ILLUSTRATIVE_CAPTION = 'Illustrative photo · not from this report'
export const ILLUSTRATIVE_VIDEO_CAPTION = 'Illustrative video · simulated, not from this report'

/** Overlays on top of media stay dark in both themes. */
/** No backdrop-filter: over a playing <video> Safari re-composites it every frame. */
const GLASS = 'bg-[#14171d]/70 text-[#f4f0e8] ring-1 ring-white/15'

const clock = (s: number) => {
  const t = Math.max(0, Math.round(s))
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Review link: ?issue=<id>&media=<n> opens that issue at gallery item n (1-based); a video there starts playing. */
function linkedMediaFor(issueId: string | undefined, total: number): number | null {
  if (!issueId || typeof window === 'undefined') return null
  const params = new URLSearchParams(window.location.search)
  if (params.get('issue') !== issueId) return null
  const n = Number(params.get('media'))
  return Number.isInteger(n) && n >= 1 && n <= total ? n - 1 : null
}

function PhotoFrame({ photo, eager, onOpen }: { photo: Extract<IllustrativeMedia, { kind: 'photo' }>; eager: boolean; onOpen: () => void }) {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const imgRef = useCallback((node: HTMLImageElement | null) => {
    // Cached images can be complete before React attaches onLoad.
    if (node?.complete && node.naturalWidth > 0) setState('ready')
  }, [])

  return (
    <button
      type="button"
      className="absolute inset-0 block size-full cursor-zoom-in outline-none"
      onClick={onOpen}
      aria-label={`Enlarge photo: ${photo.alt}`}
    >
      {state === 'loading' && <span aria-hidden="true" className="absolute inset-0 animate-pulse bg-ink/[0.06]" />}
      {state === 'error' ? (
        <span className="absolute inset-0 grid place-items-center text-mist">
          <ImageOff className="size-5" aria-hidden="true" />
        </span>
      ) : (
        <img
          ref={imgRef}
          src={photo.src}
          alt={photo.alt}
          width={1152}
          height={864}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          draggable={false}
          onLoad={() => setState('ready')}
          onError={() => setState('error')}
          className={cn('size-full object-cover transition-opacity duration-300', state === 'ready' ? 'opacity-100' : 'opacity-0')}
        />
      )}
    </button>
  )
}

/** Shared controls row + progress bar for the inline frame and the theatre. */
function VideoControls({
  playing, muted, time, duration, accent, expanded, onToggle, onMute, onExpand, onSeek, onStep, large = false,
}: {
  playing: boolean; muted: boolean; time: number; duration: number; accent: string; expanded: boolean
  onToggle: () => void; onMute: () => void; onExpand?: () => void; onSeek: (fraction: number) => void; onStep: (delta: number) => void; large?: boolean
}) {
  const progress = duration ? Math.min(1, time / duration) : 0
  const btn = cn('grid place-items-center rounded-full', large ? 'size-9' : 'size-7', GLASS)
  const icon = large ? 'size-4' : 'size-3.5'
  return (
    <>
      <span className={cn('pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#14171d]/60 to-transparent', large ? 'h-24' : 'h-16')} />
      <div className={cn('absolute flex items-center gap-1.5', large ? 'inset-x-4 bottom-5' : 'inset-x-2 bottom-2')}>
        <button type="button" onClick={onToggle} aria-label={playing ? 'Pause video' : 'Play video'} className={btn}>
          {playing ? <Pause className={cn(icon, 'fill-current')} aria-hidden="true" /> : <Play className={cn(icon, 'ml-px fill-current')} aria-hidden="true" />}
        </button>
        <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums', GLASS)}>
          {clock(time)} / {clock(duration)}
        </span>
        <span className="flex-1" />
        <button type="button" onClick={onMute} aria-label={muted ? 'Unmute video' : 'Mute video'} aria-pressed={!muted} className={btn}>
          {muted ? <VolumeX className={icon} aria-hidden="true" /> : <Volume2 className={icon} aria-hidden="true" />}
        </button>
        {onExpand && (
          <button type="button" onClick={onExpand} aria-label={expanded ? 'Close viewer' : 'Expand'} className={btn}>
            {expanded ? <Minimize2 className={icon} aria-hidden="true" /> : <Maximize2 className={icon} aria-hidden="true" />}
          </button>
        )}
      </div>
      <div
        role="slider"
        aria-label="Video position"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(time)}
        tabIndex={0}
        onPointerDown={(event: PointerEvent<HTMLDivElement>) => {
          const box = event.currentTarget.getBoundingClientRect()
          onSeek((event.clientX - box.left) / box.width)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault()
            e.stopPropagation()
            onStep(e.key === 'ArrowRight' ? 1 : -1)
          }
        }}
        className="group/bar absolute inset-x-0 bottom-0 flex h-3 cursor-pointer items-end outline-none"
      >
        <span className="relative h-[3px] w-full bg-white/20 transition-[height] group-hover/bar:h-[5px]">
          <span className="absolute inset-y-0 left-0" style={{ width: `${progress * 100}%`, background: accent }} />
        </span>
      </div>
    </>
  )
}

/** Wire a <video> to play/time/duration state. */
function useVideoState(ref: RefObject<HTMLVideoElement | null>, initialDuration: number) {
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(initialDuration)
  const bind = {
    onPlay: () => setPlaying(true),
    onPause: () => setPlaying(false),
    onTimeUpdate: () => ref.current && setTime(ref.current.currentTime),
    onLoadedMetadata: () => {
      const d = ref.current?.duration
      if (d && Number.isFinite(d)) setDuration(d)
    },
  }
  const seek = (fraction: number) => {
    const el = ref.current
    if (!el || !duration) return
    el.currentTime = Math.min(duration, Math.max(0, fraction * duration))
    setTime(el.currentTime)
  }
  const step = (delta: number) => {
    const el = ref.current
    if (!el) return
    el.currentTime = Math.min(duration, Math.max(0, el.currentTime + delta))
  }
  return { playing, time, setTime, duration, bind, seek, step }
}

/** Attributes that keep every browser on the inline player (no native/PiP/AirPlay chrome). */
const INLINE_ONLY = {
  playsInline: true,
  disablePictureInPicture: true,
  controls: false,
  'x-webkit-airplay': 'deny',
  'webkit-playsinline': 'true',
} as const

/** Where an inline clip was when it handed over to (or back from) the viewer. */
export interface VideoHandoff {
  time: number
  muted: boolean
  playing: boolean
}

/**
 * An inline clip: poster with a centred play button until started, then a
 * muted, looping, inline video (Safari needs playsInline + muted) with a slim
 * progress bar, play/pause, time, mute and expand. Expand opens the shared
 * media viewer (never a browser's native video player). Unmounting
 * (switching item or issue) stops it.
 */
function VideoFrame({
  video, autoPlay, accent, onExpand, resume,
}: {
  video: IllustrativeVideo; autoPlay: boolean; accent: string
  onExpand: (from: VideoHandoff) => void
  /** Set when the viewer closes on this clip: carry on from where it got to. */
  resume: (VideoHandoff & { nonce: number }) | null
}) {
  const ref = useRef<HTMLVideoElement>(null)
  const [started, setStarted] = useState(false)
  const [muted, setMuted] = useState(true)
  const [failed, setFailed] = useState(false)
  const state = useVideoState(ref, video.duration)

  const play = useCallback(() => {
    const el = ref.current
    if (!el) return
    // ?fx=novideo (diagnostic): keep clips on their poster.
    if (document.documentElement.dataset.fx?.split(' ').includes('novideo')) return
    setStarted(true)
    el.muted = muted
    void el.play().catch(() => {
      // Autoplay refused: stay on the poster with its play button.
      setStarted(false)
    })
  }, [muted])

  useEffect(() => {
    if (autoPlay && !reducedMotion()) play()
    // Only when the item is first shown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Pause when the page is hidden.
  useEffect(() => {
    const onHide = () => {
      if (document.hidden) ref.current?.pause()
    }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [])

  // Back from the viewer on this clip: same time and mute; play only if it was playing.
  useEffect(() => {
    const el = ref.current
    if (!el || !resume) return
    setMuted(resume.muted)
    el.muted = resume.muted
    el.currentTime = resume.time
    state.setTime(resume.time)
    setStarted(true)
    if (resume.playing && !reducedMotion()) void el.play().catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resume?.nonce])

  const expand = () => {
    const el = ref.current
    if (!el) return
    const from = { time: el.currentTime, muted, playing: started && !el.paused }
    el.pause()
    onExpand(from)
  }

  // Safari can still put a <video> into its native player by itself (system
  // gesture, Touch Bar, media keys). On a desktop browser, leave it straight
  // away and open our viewer instead. iPhone (no element fullscreen) keeps it.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onBegin = () => {
      if (!elementFullscreenSupported()) return
      leaveNativeVideoFullscreen(el)
      expand()
    }
    // macOS WebKit reports its native player through the Fullscreen API with the <video> as the element.
    const onChange = () => {
      if (fullscreenElement() !== el) return
      exitFullscreen()
      onBegin()
    }
    el.addEventListener('webkitbeginfullscreen', onBegin)
    const off = onFullscreenChange(onChange)
    return () => {
      el.removeEventListener('webkitbeginfullscreen', onBegin)
      off()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const toggle = () => {
    const el = ref.current
    if (!el) return
    if (!started || el.paused) play()
    else el.pause()
  }

  const toggleMute = () => {
    const el = ref.current
    const next = !muted
    setMuted(next)
    if (el) el.muted = next
  }

  return (
    <div className="absolute inset-0 bg-[#14171d]">
      <video
        ref={ref}
        src={video.src}
        poster={video.poster}
        muted={muted}
        loop
        {...INLINE_ONLY}
        preload="metadata"
        aria-label={video.alt}
        className="size-full object-cover"
        onClick={toggle}
        onDoubleClick={(e) => e.preventDefault()}
        onError={() => setFailed(true)}
        {...state.bind}
      />

      {failed ? (
        <span className="absolute inset-0 grid place-items-center text-[#f4f0e8]/70">
          <ImageOff className="size-5" aria-hidden="true" />
        </span>
      ) : !started ? (
        <button
          type="button"
          onClick={play}
          aria-label={`Play video: ${video.alt}`}
          className="group/play absolute inset-0 grid place-items-center outline-none"
        >
          <span className="absolute inset-0 bg-gradient-to-t from-[#14171d]/45 via-transparent to-transparent" />
          <span
            className={cn(
              'relative grid size-14 place-items-center rounded-full shadow-[0_8px_28px_rgba(0,0,0,0.35)] transition-transform duration-200 group-hover/play:scale-105 group-active/play:scale-95 group-focus-visible/play:ring-2 group-focus-visible/play:ring-white/70',
              GLASS,
            )}
          >
            <Play className="ml-0.5 size-6 fill-current" aria-hidden="true" />
          </span>
          <span className={cn('absolute bottom-2 left-2 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums', GLASS)}>{clock(state.duration)}</span>
        </button>
      ) : (
        <VideoControls
          playing={state.playing}
          muted={muted}
          time={state.time}
          duration={state.duration}
          accent={accent}
          expanded={false}
          onToggle={toggle}
          onMute={toggleMute}
          onExpand={expand}
          onSeek={state.seek}
          onStep={state.step}
        />
      )}
      {/* Poster state: an expand button too, so a clip can be opened large without playing first. */}
      {!failed && !started && (
        <button type="button" onClick={expand} aria-label="Expand" className={cn('absolute right-2 bottom-2 grid size-7 place-items-center rounded-full', GLASS)}>
          <Maximize2 className="size-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

/** A clip inside the viewer's fixed frame: same rect as photos, our controls only. */
function ViewerVideo({
  video, accent, start, liveRef,
}: {
  video: IllustrativeVideo; accent: string
  start: VideoHandoff | null
  /** The live element, read when the viewer closes. */
  liveRef: { current: HTMLVideoElement | null }
}) {
  const ref = useRef<HTMLVideoElement>(null)
  const [muted, setMuted] = useState(start?.muted ?? true)
  const state = useVideoState(ref, video.duration)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    liveRef.current = el
    if (start) el.currentTime = start.time
    const novideo = document.documentElement.dataset.fx?.split(' ').includes('novideo')
    if (!reducedMotion() && !novideo && (start ? start.playing || start.time === 0 : true)) void el.play().catch(() => {})
    // Never Safari's native player from inside the viewer either.
    const onBegin = () => leaveNativeVideoFullscreen(el)
    const off = onFullscreenChange(() => {
      if (fullscreenElement() === el) exitFullscreen()
    })
    el.addEventListener('webkitbeginfullscreen', onBegin)
    return () => {
      // Leaving this item (navigate or close) pauses it.
      el.pause()
      if (liveRef.current === el) liveRef.current = null
      el.removeEventListener('webkitbeginfullscreen', onBegin)
      off()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const toggle = () => {
    const el = ref.current
    if (!el) return
    if (el.paused) void el.play().catch(() => {})
    else el.pause()
  }

  return (
    <>
      <video
        ref={ref}
        src={video.src}
        poster={video.poster}
        muted={muted}
        loop
        {...INLINE_ONLY}
        preload="auto"
        aria-label={video.alt}
        className="absolute inset-0 size-full object-cover"
        onClick={toggle}
        onDoubleClick={(e) => e.preventDefault()}
        {...state.bind}
      />
      {!state.playing && (
        <button
          type="button"
          onClick={toggle}
          aria-label={`Play video: ${video.alt}`}
          className={cn('absolute top-1/2 left-1/2 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full shadow-[0_8px_28px_rgba(0,0,0,0.35)]', GLASS)}
        >
          <Play className="ml-0.5 size-7 fill-current" aria-hidden="true" />
        </button>
      )}
      <VideoControls
        large
        playing={state.playing}
        muted={muted}
        time={state.time}
        duration={state.duration}
        accent={accent}
        expanded
        onToggle={toggle}
        onMute={() => {
          const next = !muted
          setMuted(next)
          if (ref.current) ref.current.muted = next
        }}
        onSeek={state.seek}
        onStep={state.step}
      />
    </>
  )
}

/**
 * The one enlarged viewer for a gallery: every item (photos and videos) in
 * panel order, in one fixed 4:3 frame sized only by the viewport, so each item
 * shows at exactly the same size. An in-page overlay, never a browser's
 * native fullscreen player (Safari flicker). Videos play inline in the frame.
 */
function MediaViewer({
  items, index, accent, start, onChange, onClose,
}: {
  items: readonly IllustrativeMedia[]
  index: number
  accent: string
  /** Hand-over from an inline clip at `index`, if opened from one. */
  start: VideoHandoff | null
  onChange: (index: number) => void
  onClose: (index: number, video: VideoHandoff | null) => void
}) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const live = useRef<HTMLVideoElement | null>(null)
  const total = items.length
  const safe = Math.min(Math.max(index, 0), total - 1)
  const item = items[safe]!
  const opened = useRef(safe)

  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true })
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [])

  const close = useCallback(() => {
    const el = items[safe]?.kind === 'video' ? live.current : null
    const at = el ? { time: el.currentTime, muted: el.muted, playing: !el.paused } : null
    el?.pause()
    onClose(safe, at)
  }, [items, onClose, safe])

  useEffect(() => {
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        close()
      } else if (event.key === 'ArrowLeft' && total > 1) {
        event.preventDefault()
        onChange((safe - 1 + total) % total)
      } else if (event.key === 'ArrowRight' && total > 1) {
        event.preventDefault()
        onChange((safe + 1) % total)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [close, onChange, safe, total])

  const arrow =
    'absolute top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-[#f0ebe3] ring-1 ring-white/25 transition hover:bg-white/25'
  const video = item.kind === 'video'

  return (
    <div
      data-photo-lightbox
      data-media-viewer
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[#0c0e12]/85 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={video ? 'Report video' : 'Report photo'}
      onClick={close}
    >
      <button
        ref={closeRef}
        type="button"
        className="absolute top-4 right-4 grid size-10 place-items-center rounded-full bg-white/15 text-[#f0ebe3] ring-1 ring-white/25 transition hover:bg-white/25"
        aria-label="Close viewer"
        onClick={close}
      >
        <X className="size-5" />
      </button>

      {total > 1 && (
        <>
          <button type="button" className={cn(arrow, 'left-3 md:left-6')} aria-label="Previous item" onClick={(e) => { e.stopPropagation(); onChange((safe - 1 + total) % total) }}>
            <ChevronLeft className="size-5" />
          </button>
          <button type="button" className={cn(arrow, 'right-3 md:right-6')} aria-label="Next item" onClick={(e) => { e.stopPropagation(); onChange((safe + 1) % total) }}>
            <ChevronRight className="size-5" />
          </button>
        </>
      )}

      <figure
        className="relative"
        style={{ width: 'min(92vw, 1100px, calc(min(82dvh, 880px) * 4 / 3))' }}
        onClick={(event) => event.stopPropagation()}
      >
        <div data-media-frame className="relative aspect-[4/3] w-full overflow-hidden rounded-[10px] bg-[#14171d] shadow-2xl">
          {video ? (
            <ViewerVideo
              key={`${item.src}-${safe}`}
              video={item}
              accent={accent}
              start={safe === opened.current ? start : null}
              liveRef={live}
            />
          ) : (
            <img
              key={item.src}
              src={item.src}
              alt={item.alt}
              width={1152}
              height={864}
              decoding="async"
              draggable={false}
              className="absolute inset-0 size-full object-cover"
            />
          )}
          <span data-media-counter className={cn('pointer-events-none absolute top-3 right-3 flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium tabular-nums', GLASS)}>
            {video && <Play className="size-2.5 fill-current" aria-hidden="true" />}
            {video ? 'Video' : 'Photo'}
            {total > 1 ? ` · ${safe + 1} / ${total}` : ''}
          </span>
        </div>
        <figcaption className="mt-2 text-center text-xs text-[#f0ebe3]/75">
          {video ? ILLUSTRATIVE_VIDEO_CAPTION : ILLUSTRATIVE_CAPTION}
        </figcaption>
      </figure>
    </div>
  )
}

export function IssuePhotos({
  photos: media,
  accent,
  label,
  issueId,
}: {
  photos: readonly IllustrativeMedia[]
  accent: string
  label: string
  /** For the ?media= review link. */
  issueId?: string
}) {
  const [linked] = useState(() => linkedMediaFor(issueId, media.length))
  const [index, setIndex] = useState(linked ?? 0)
  // Videos chosen from the strip play straight away (muted); one that opens the gallery waits for a tap.
  const [autoPlayAt, setAutoPlayAt] = useState<number | null>(linked)
  // The enlarged viewer: which item it shows, and an inline clip's hand-over.
  const [viewer, setViewer] = useState<{ index: number; start: VideoHandoff | null } | null>(null)
  const [resume, setResume] = useState<(VideoHandoff & { nonce: number }) | null>(null)
  const open = viewer !== null
  const total = media.length
  if (total === 0) return null
  const safe = Math.min(index, total - 1)
  const active = media[safe]!
  const select = (i: number) => {
    setIndex(i)
    setAutoPlayAt(i)
    setResume(null)
  }
  const go = (delta: number) => select((safe + delta + total) % total)

  const anyVideo = media.some((m) => m.kind === 'video')
  const caption = active.kind === 'video' ? ILLUSTRATIVE_VIDEO_CAPTION : anyVideo ? `${ILLUSTRATIVE_CAPTION} · video is simulated` : ILLUSTRATIVE_CAPTION

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (open || total < 2) return
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      go(-1)
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      go(1)
    }
  }

  const navButton =
    'absolute top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-ink/65 text-paper opacity-90 ring-1 ring-white/20 transition hover:bg-ink/70 focus-visible:opacity-100 md:opacity-0 md:group-hover:opacity-100'

  return (
    <figure className="mt-3" onKeyDown={onKeyDown} aria-roledescription="carousel" aria-label={`${label} ${anyVideo ? 'photos and video' : 'photos'}`}>
      <div className="group relative isolate aspect-[4/3] w-full overflow-hidden rounded-[8px] bg-paper-2 ring-1 ring-ink/10 [contain:layout_paint] [transform:translateZ(0)]">
        {active.kind === 'video' ? (
          <VideoFrame
            key={`${active.src}-${safe}`}
            video={active}
            autoPlay={autoPlayAt === safe}
            accent={accent}
            onExpand={(from) => setViewer({ index: safe, start: from })}
            resume={resume}
          />
        ) : (
          <PhotoFrame key={active.src} photo={active} eager={safe === 0} onOpen={() => setViewer({ index: safe, start: null })} />
        )}
        {total > 1 && (
          <>
            <button type="button" className={cn(navButton, 'left-2')} aria-label="Previous item" onClick={() => go(-1)}>
              <ChevronLeft className="size-4" />
            </button>
            <button type="button" className={cn(navButton, 'right-2')} aria-label="Next item" onClick={() => go(1)}>
              <ChevronRight className="size-4" />
            </button>
          </>
        )}
        {active.kind === 'video' ? (
          <span className={cn('pointer-events-none absolute top-2 right-2 flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums', GLASS)}>
            <Play className="size-2.5 fill-current" aria-hidden="true" />
            Video{total > 1 ? ` · ${safe + 1} / ${total}` : ''}
          </span>
        ) : (
          total > 1 && (
            <span className="pointer-events-none absolute right-2 bottom-2 rounded-full bg-ink/70 px-2 py-0.5 text-[11px] font-medium text-paper tabular-nums">
              {safe + 1} / {total}
            </span>
          )
        )}
      </div>

      {total > 1 && (
        <div className="mt-2 flex gap-1.5" role="tablist" aria-label="Choose photo or video">
          {media.map((item, i) => {
            const selected = i === safe
            const video = item.kind === 'video'
            return (
              <button
                key={item.src}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-label={`${video ? `Video, ${clock(item.duration)}` : 'Photo'} ${i + 1} of ${total}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => select(i)}
                className={cn(
                  'relative aspect-[4/3] w-14 shrink-0 overflow-hidden rounded-[6px] bg-paper-2 transition-opacity',
                  selected ? 'opacity-100' : 'opacity-60 hover:opacity-90',
                )}
                style={{
                  boxShadow: selected ? `0 0 0 2px ${accent}` : '0 0 0 1px color-mix(in srgb, var(--color-ink) 12%, transparent)',
                }}
              >
                <img src={item.thumb} alt="" width={320} height={240} loading="lazy" decoding="async" draggable={false} className="size-full object-cover" />
                {video && (
                  <>
                    <span className="absolute inset-0 grid place-items-center bg-[#14171d]/15">
                      <span className="grid size-5 place-items-center rounded-full bg-[#14171d]/70 text-[#f4f0e8] ring-1 ring-white/25">
                        <Play className="ml-px size-2.5 fill-current" aria-hidden="true" />
                      </span>
                    </span>
                    <span className="absolute right-0.5 bottom-0.5 rounded-[3px] bg-[#14171d]/70 px-1 text-[9px] leading-[13px] font-semibold text-[#f4f0e8] tabular-nums">
                      {clock(item.duration)}
                    </span>
                  </>
                )}
              </button>
            )
          })}
        </div>
      )}

      <figcaption className="mt-1.5 text-xs text-mist">{caption}</figcaption>

      {viewer &&
        createPortal(
          <MediaViewer
            items={media}
            index={viewer.index}
            accent={accent}
            start={viewer.start}
            onChange={(n) => setViewer((v) => (v ? { ...v, index: n } : v))}
            onClose={(n, at) => {
              setViewer(null)
              // The panel follows the viewer: it shows the item you closed on.
              setIndex(n)
              setAutoPlayAt(null)
              setResume(at ? { ...at, nonce: Date.now() } : null)
            }}
          />,
          document.body,
        )}
    </figure>
  )
}
