import { Compass, LocateFixed, Minus, Moon, Plus, RotateCcw, RotateCw, Sun, Waves } from 'lucide-react'
import { useEffect, type ReactNode, type RefObject } from 'react'
import type { MapRef } from 'react-map-gl/mapbox'
import { LONDON, LONDON_MAX_BOUNDS, type BasemapLight } from '@/data/london'
import { motionDuration } from '@/lib/motion'
import { cn } from '@/lib/utils'

function PanelButton({
  label,
  title,
  onClick,
  children,
  className,
  pressed,
}: {
  label: string
  title?: string
  onClick: () => void
  children: ReactNode
  className?: string
  pressed?: boolean
}) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex size-9 shrink-0 items-center justify-center rounded-xl text-ink transition-colors hover:bg-ink/5',
        pressed && 'bg-ink text-paper hover:bg-ink',
        className,
      )}
      aria-label={label}
      aria-pressed={pressed}
      title={title ?? label}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

function BarButton({
  label,
  title,
  onClick,
  children,
  pressed,
}: {
  label: string
  title?: string
  onClick: () => void
  children: ReactNode
  pressed?: boolean
}) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[6px] border border-line bg-elevated/45 px-1.5 text-[11px] font-medium text-ink transition-[background-color,color,border-color] hover:bg-elevated',
        pressed && 'border-ink/25 bg-ink text-paper hover:border-ink/25 hover:bg-ink',
      )}
      aria-label={label}
      aria-pressed={pressed}
      title={title ?? label}
      onClick={onClick}
    >
      {children}
      <span className="truncate">{label}</span>
    </button>
  )
}

function insideGreaterLondon(longitude: number, latitude: number): boolean {
  const [[west, south], [east, north]] = LONDON_MAX_BOUNDS
  return longitude >= west && longitude <= east && latitude >= south && latitude <= north
}

export function MapControlsPanel({
  mapRef,
  lightPreset,
  onLightPreset,
  heatOn,
  onHeatOn,
  onToast,
  className,
  layout = 'bar',
}: {
  mapRef: RefObject<MapRef | null>
  lightPreset: BasemapLight
  onLightPreset: (next: BasemapLight) => void
  heatOn: boolean
  onHeatOn: (next: boolean) => void
  onToast: (message: string) => void
  className?: string
  /** `bar` = labelled row inside the legend card; `tower` = compact vertical for mobile. */
  layout?: 'bar' | 'tower'
}) {
  function zoomBy(delta: number) {
    const map = mapRef.current
    if (!map) return
    map.easeTo({
      zoom: map.getZoom() + delta,
      duration: motionDuration(320),
      essential: true,
    })
  }

  function rotate(delta: number) {
    const map = mapRef.current
    if (!map) return
    map.easeTo({
      bearing: map.getBearing() + delta,
      duration: motionDuration(450),
      essential: true,
    })
  }

  function resetNorth() {
    const map = mapRef.current
    if (!map) return
    map.easeTo({
      bearing: 0,
      pitch: Math.max(map.getPitch(), LONDON.pitch),
      duration: motionDuration(550),
      essential: true,
    })
  }

  function locateMe() {
    if (!navigator.geolocation) {
      onToast('Location is not available in this browser')
      return
    }
    onToast('Finding you…')
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { longitude, latitude } = position.coords
        const map = mapRef.current
        if (!map) return
        if (!insideGreaterLondon(longitude, latitude)) {
          onToast('Reports cover Greater London only')
          return
        }
        map.flyTo({
          center: [longitude, latitude],
          zoom: 15.6,
          pitch: Math.max(map.getPitch(), LONDON.pitch),
          bearing: map.getBearing(),
          duration: motionDuration(1400),
          essential: true,
          curve: 1.35,
        })
        onToast('Your location')
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          onToast('Location permission denied')
          return
        }
        if (error.code === error.TIMEOUT) {
          onToast('Location timed out')
          return
        }
        onToast('Could not find your location')
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 30_000 },
    )
  }

  useEffect(() => {
    function isTypingTarget(target: EventTarget | null): boolean {
      if (!(target instanceof HTMLElement)) return false
      if (target.isContentEditable) return true
      const tag = target.tagName
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (isTypingTarget(event.target)) return
      // Lightbox owns left/right while open.
      if (document.querySelector('[data-photo-lightbox]')) return
      // An open marker fan owns the arrows while focus is inside it.
      if (document.querySelector('[data-marker-fan]')?.contains(document.activeElement)) return

      if (event.key === 'ArrowUp') {
        event.preventDefault()
        zoomBy(1)
        return
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        zoomBy(-1)
        return
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        rotate(-45)
        return
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault()
        rotate(45)
      }
    }

    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [mapRef])

  if (layout === 'tower') {
    return (
      <div
        className={cn(
          'w-[9.5rem] overflow-hidden rounded-2xl border border-glass bg-paper/94 text-ink shadow-panel backdrop-blur-md',
          className,
        )}
        role="toolbar"
        aria-label="Map controls"
      >
        <div className="flex items-center gap-0.5 p-1.5" role="group" aria-label="Map style">
          <button
            type="button"
            className={cn(
              'inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-xl text-[12px] font-medium transition-colors',
              lightPreset === 'day' ? 'bg-ink text-paper' : 'text-ink/70 hover:bg-ink/5 hover:text-ink',
            )}
            aria-pressed={lightPreset === 'day'}
            onClick={() => onLightPreset('day')}
          >
            <Sun className="size-3.5" strokeWidth={2.25} />
            Light
          </button>
          <button
            type="button"
            className={cn(
              'inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-xl text-[12px] font-medium transition-colors',
              lightPreset === 'night' ? 'bg-ink text-paper' : 'text-ink/70 hover:bg-ink/5 hover:text-ink',
            )}
            aria-pressed={lightPreset === 'night'}
            onClick={() => onLightPreset('night')}
          >
            <Moon className="size-3.5" strokeWidth={2.25} />
            Dark
          </button>
        </div>

        <div className="mx-1.5 border-t border-ink/8" />

        <div className="flex" role="group" aria-label="Locate and heat">
          <PanelButton label="Locate me" className="flex-1 rounded-none border-r border-ink/8" onClick={locateMe}>
            <LocateFixed className="size-4" strokeWidth={2.25} />
          </PanelButton>
          <PanelButton
            label={heatOn ? 'Hide heat map' : 'Show heat map'}
            className="flex-1 rounded-none"
            pressed={heatOn}
            onClick={() => onHeatOn(!heatOn)}
          >
            <Waves className="size-4" strokeWidth={2.25} />
          </PanelButton>
        </div>

        <div className="mx-1.5 border-t border-ink/8" />

        <div className="flex" role="group" aria-label="Zoom">
          <PanelButton
            label="Zoom in"
            title="Zoom in (↑)"
            className="flex-1 rounded-none border-r border-ink/8"
            onClick={() => zoomBy(1)}
          >
            <Plus className="size-4" strokeWidth={2.25} />
          </PanelButton>
          <PanelButton
            label="Zoom out"
            title="Zoom out (↓)"
            className="flex-1 rounded-none"
            onClick={() => zoomBy(-1)}
          >
            <Minus className="size-4" strokeWidth={2.25} />
          </PanelButton>
        </div>

        <div className="mx-1.5 border-t border-ink/8" />

        <div className="flex" role="group" aria-label="Rotate">
          <PanelButton
            label="Rotate left"
            title="Rotate left (←)"
            className="flex-1 rounded-none border-r border-ink/8"
            onClick={() => rotate(-45)}
          >
            <RotateCcw className="size-4" strokeWidth={2.25} />
          </PanelButton>
          <PanelButton
            label="Rotate right"
            title="Rotate right (→)"
            className="flex-1 rounded-none"
            onClick={() => rotate(45)}
          >
            <RotateCw className="size-4" strokeWidth={2.25} />
          </PanelButton>
        </div>

        <div className="mx-1.5 border-t border-ink/8" />

        <PanelButton label="Reset north" className="w-full rounded-none" onClick={resetNorth}>
          <Compass className="size-4" strokeWidth={2.25} />
        </PanelButton>
      </div>
    )
  }

  // layout === 'bar' — labelled equal-width buttons spanning the legend card
  return (
    <div
      className={cn('flex w-full items-center gap-1.5 text-ink', className)}
      role="toolbar"
      aria-label="Map controls"
    >
      <BarButton
        label="Light"
        title="Light map"
        pressed={lightPreset === 'day'}
        onClick={() => onLightPreset('day')}
      >
        <Sun className="size-3.5 shrink-0" strokeWidth={2.25} />
      </BarButton>
      <BarButton
        label="Dark"
        title="Dark map"
        pressed={lightPreset === 'night'}
        onClick={() => onLightPreset('night')}
      >
        <Moon className="size-3.5 shrink-0" strokeWidth={2.25} />
      </BarButton>
      <BarButton label="Locate" title="Locate me" onClick={locateMe}>
        <LocateFixed className="size-3.5 shrink-0" strokeWidth={2.25} />
      </BarButton>
      <BarButton
        label="Heat"
        title={heatOn ? 'Hide heat map' : 'Show heat map'}
        pressed={heatOn}
        onClick={() => onHeatOn(!heatOn)}
      >
        <Waves className="size-3.5 shrink-0" strokeWidth={2.25} />
      </BarButton>
      <BarButton label="Zoom in" title="Zoom in (↑)" onClick={() => zoomBy(1)}>
        <Plus className="size-3.5 shrink-0" strokeWidth={2.25} />
      </BarButton>
      <BarButton label="Zoom out" title="Zoom out (↓)" onClick={() => zoomBy(-1)}>
        <Minus className="size-3.5 shrink-0" strokeWidth={2.25} />
      </BarButton>
      <BarButton label="Left" title="Rotate left (←)" onClick={() => rotate(-45)}>
        <RotateCcw className="size-3.5 shrink-0" strokeWidth={2.25} />
      </BarButton>
      <BarButton label="Right" title="Rotate right (→)" onClick={() => rotate(45)}>
        <RotateCw className="size-3.5 shrink-0" strokeWidth={2.25} />
      </BarButton>
      <BarButton label="North" title="Reset north" onClick={resetNorth}>
        <Compass className="size-3.5 shrink-0" strokeWidth={2.25} />
      </BarButton>
    </div>
  )
}
