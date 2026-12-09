import { useEffect, useRef, useState } from 'react'
import {
  FLYTIP_FRAME_COUNT,
  FLYTIP_FRAME_ENDS_MS,
  FLYTIP_FRAME_SRCS,
  FLYTIP_SEQUENCE_MS,
  flytipFrameIndexAt,
} from '@/components/legend/flytipSequence'

/**
 * Draws the fly-tipping roadside-dump frames in order.
 * One canvas; every tick crossfades between neighbouring frames so hard cuts
 * never show. On completion the last frame stays painted until unmount.
 */
export function FrameSequencePlayer({ announceMissing = false }: { announceMissing?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    let raf = 0
    const gate = { stop: false }

    const images = FLYTIP_FRAME_SRCS.map((src) => {
      const img = new Image()
      img.decoding = 'async'
      img.src = src
      return img
    })

    const fit = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      const w = Math.max(1, Math.round(rect.width * dpr))
      const h = Math.max(1, Math.round(rect.height * dpr))
      if (canvas.width === w && canvas.height === h) return
      canvas.width = w
      canvas.height = h
    }

    const drawFitted = (img: HTMLImageElement, alpha: number) => {
      if (!img || img.naturalWidth === 0) return
      const w = canvas.width
      const h = canvas.height
      const scale = Math.min(w / img.naturalWidth, h / img.naturalHeight)
      const dw = img.naturalWidth * scale
      const dh = img.naturalHeight * scale
      ctx.globalAlpha = alpha
      ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh)
      ctx.globalAlpha = 1
    }

    /** Smoothstep ease so blends feel less linear. */
    const ease = (t: number) => {
      const x = Math.min(1, Math.max(0, t))
      return x * x * (3 - 2 * x)
    }

    const paintAt = (elapsed: number) => {
      fit()
      const w = canvas.width
      const h = canvas.height
      ctx.clearRect(0, 0, w, h)
      ctx.imageSmoothingEnabled = true

      if (elapsed >= FLYTIP_SEQUENCE_MS) {
        drawFitted(images[FLYTIP_FRAME_COUNT - 1], 1)
        return
      }

      const index = flytipFrameIndexAt(elapsed)
      const prevEnd = index === 0 ? 0 : FLYTIP_FRAME_ENDS_MS[index - 1]
      const thisEnd = FLYTIP_FRAME_ENDS_MS[index]
      const span = Math.max(1, thisEnd - prevEnd)
      const local = (elapsed - prevEnd) / span
      // Crossfade occupies the whole slot into the next frame (hold final alone).
      const next = Math.min(FLYTIP_FRAME_COUNT - 1, index + 1)
      if (index === FLYTIP_FRAME_COUNT - 1 || next === index) {
        drawFitted(images[index], 1)
        return
      }
      const a = ease(local)
      drawFitted(images[index], 1)
      drawFitted(images[next], a)
    }

    const tick = (now: number, start: number) => {
      if (gate.stop) return
      const elapsed = now - start
      paintAt(elapsed)
      if (elapsed < FLYTIP_SEQUENCE_MS) raf = requestAnimationFrame((t) => tick(t, start))
    }

    const ready = Promise.all(
      images.map(async (img) => {
        try {
          if (typeof img.decode === 'function') await img.decode()
          else
            await new Promise<void>((resolve) => {
              if (img.complete) resolve()
              else {
                img.onload = () => resolve()
                img.onerror = () => resolve()
              }
            })
        } catch {
          // Missing PNG rejects decode(); playback still runs the clock.
        }
      }),
    )

    void ready.then(() => {
      if (gate.stop) return
      if (images[0]?.naturalWidth === 0) setMissing(true)
      raf = requestAnimationFrame((t) => tick(t, t))
    })

    return () => {
      gate.stop = true
      cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <span className="absolute inset-0 block">
      <canvas ref={canvasRef} className="h-full w-full" aria-hidden="true" />
      {announceMissing && missing ? (
        <span className="absolute inset-x-4 bottom-4 text-center text-[12px] leading-snug text-mist">
          Frames are not in this checkout. Expected `/icons/anim/flytip/01.png`–`20.png`.
        </span>
      ) : null}
    </span>
  )
}
