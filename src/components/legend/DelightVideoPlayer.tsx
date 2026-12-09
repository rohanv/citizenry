import { useEffect, useRef, useState } from 'react'

/**
 * Plays a continuous micro-delight once, then holds the last frame.
 * Clips are pre-matted transparent WebP (or legacy MP4 on black — keyed).
 */
export function DelightVideoPlayer({
  src,
  announceMissing = false,
}: {
  src: string
  announceMissing?: boolean
}) {
  const isWebp = /\.webp(\?|$)/i.test(src)
  if (isWebp) {
    return <DelightWebpPlayer src={src} announceMissing={announceMissing} />
  }
  return <DelightMp4Player src={src} announceMissing={announceMissing} />
}

function DelightWebpPlayer({
  src,
  announceMissing,
}: {
  src: string
  announceMissing: boolean
}) {
  const [missing, setMissing] = useState(false)
  return (
    <span className="absolute inset-0 block">
      <img
        src={src}
        alt=""
        draggable={false}
        className="pointer-events-none h-full w-full select-none object-contain"
        aria-hidden="true"
        onError={() => setMissing(true)}
      />
      {announceMissing && missing ? (
        <span className="absolute inset-x-4 bottom-4 text-center text-[12px] leading-snug text-mist">
          Delight clip missing. Expected `{src}`.
        </span>
      ) : null}
    </span>
  )
}

function DelightMp4Player({
  src,
  announceMissing,
}: {
  src: string
  announceMissing: boolean
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas) return

    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return

    let cancelled = false
    let raf = 0

    const keyFrame = () => {
      if (cancelled || !video.videoWidth) return
      if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
        canvas.width = video.videoWidth
        canvas.height = video.videoHeight
      }
      ctx.drawImage(video, 0, 0)
      const frame = ctx.getImageData(0, 0, canvas.width, canvas.height)
      const data = frame.data
      for (let i = 0; i < data.length; i += 4) {
        if (Math.max(data[i], data[i + 1], data[i + 2]) < 16) {
          data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0
        }
      }
      ctx.putImageData(frame, 0, 0)
    }

    const tick = () => {
      keyFrame()
      if (!cancelled && !video.paused && !video.ended) {
        raf = requestAnimationFrame(tick)
      }
    }

    const onPlay = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(tick)
    }
    const onEnded = () => {
      cancelAnimationFrame(raf)
      keyFrame()
    }
    const onError = () => {
      if (!cancelled) setMissing(true)
    }

    video.addEventListener('play', onPlay)
    video.addEventListener('ended', onEnded)
    video.addEventListener('error', onError)
    video.addEventListener('seeked', keyFrame)

    const play = async () => {
      try {
        video.currentTime = 0
        await video.play()
      } catch {
        if (!cancelled) setMissing(true)
      }
    }
    void play()

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      video.removeEventListener('play', onPlay)
      video.removeEventListener('ended', onEnded)
      video.removeEventListener('error', onError)
      video.removeEventListener('seeked', keyFrame)
      video.pause()
    }
  }, [src])

  return (
    <span className="absolute inset-0 block">
      <video
        ref={videoRef}
        className="pointer-events-none absolute h-px w-px opacity-0"
        src={src}
        muted
        playsInline
        preload="auto"
        aria-hidden="true"
      />
      <canvas
        ref={canvasRef}
        className="h-full w-full object-contain"
        aria-hidden="true"
      />
      {announceMissing && missing ? (
        <span className="absolute inset-x-4 bottom-4 text-center text-[12px] leading-snug text-mist">
          Delight clip missing. Expected `{src}`.
        </span>
      ) : null}
    </span>
  )
}
