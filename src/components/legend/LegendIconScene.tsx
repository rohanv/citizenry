import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import type { IssueCategory } from '@/types/issue'
import { DelightVideoPlayer } from '@/components/legend/DelightVideoPlayer'
import { categoryIconSrc } from '@/components/CategoryIcon'
import { clipBlob, delightClip, type DelightClip } from '@/components/legend/delightClips'
import { SCENES } from './scenes'
import { useSceneTimeline } from './timeline'

/**
 * Plays one cinematic on a legend icon. Mount it with a fresh `key` per click.
 * Categories with a delight clip play a continuous video micro-delight
 * (Airbnb-style). Every other category is the SVG micro-scene. Parent swaps
 * back to the static icon once `SCENE_MS` elapses.
 */
export function LegendIconScene({
  category,
  onDone,
}: {
  category: IssueCategory
  /** Hold clips: called when the clip has played through (timed from load). */
  onDone?: () => void
}) {
  const clip = delightClip(category)
  if (clip?.hold) {
    return <HoldClipScene category={category} clip={clip} onDone={onDone} />
  }
  if (clip) {
    return (
      <span className={`lg-scene lg-scene--${category}`} aria-hidden="true">
        <DelightVideoPlayer src={clip.src} />
      </span>
    )
  }
  return <SvgLegendIconScene category={category} />
}

const INTRO_FADE_MS = 200

/**
 * Plays a hold clip once from a fresh blob URL and lands on its last frame
 * (= the static icon). Until the clip is decoded the static icon shows; then the
 * icon fades out over the clip's first frames, so the start is a short
 * cross-fade rather than a jump. Two plain images, opacity only (Safari-safe).
 */
function HoldClipScene({
  category,
  clip,
  onDone,
}: {
  category: IssueCategory
  clip: DelightClip
  onDone?: () => void
}) {
  const [url, setUrl] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)
  const done = useRef(onDone)
  done.current = onDone

  useEffect(() => {
    let cancelled = false
    let objectUrl: string | null = null
    clipBlob(clip.src)
      .then((blob) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      })
      .catch(() => {
        if (!cancelled) done.current?.()
      })
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [clip.src])

  useEffect(() => {
    if (!loaded) return
    const id = window.setTimeout(() => done.current?.(), clip.ms)
    return () => window.clearTimeout(id)
  }, [loaded, clip.ms])

  return (
    <span
      className={`lg-scene lg-scene--hold lg-scene--${category}`}
      data-hold-clip={loaded ? 'playing' : 'loading'}
      aria-hidden="true"
    >
      {url ? (
        <img
          src={url}
          alt=""
          draggable={false}
          onLoad={() => setLoaded(true)}
          onError={() => done.current?.()}
          className="absolute inset-0 size-full select-none object-contain"
          style={{ opacity: loaded ? 1 : 0 }}
        />
      ) : null}
      <img
        src={categoryIconSrc(category)}
        alt=""
        draggable={false}
        className="absolute inset-0 size-full select-none object-contain"
        style={{
          opacity: loaded ? 0 : 1,
          transition: loaded ? `opacity ${INTRO_FADE_MS}ms ease-out` : 'none',
        }}
      />
    </span>
  )
}

/** The layered micro-scene on its own (used by the Animation Lab to replay a replaced scene). */
export function SvgLegendIconScene({ category }: { category: IssueCategory }) {
  const scene = SCENES[category]
  const root = useRef<HTMLSpanElement>(null)
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  useSceneTimeline(root, scene.tracks, scene.ms)
  return (
    <span
      ref={root}
      className={`lg-scene lg-scene--${category}`}
      style={{ '--lg-d': `${scene.ms}ms` } as CSSProperties}
      aria-hidden="true"
    >
      {scene.render(uid)}
    </span>
  )
}
