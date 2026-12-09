import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type RefObject } from 'react'
import { LoaderCircle, Search, X } from 'lucide-react'
import {
  CURATED_PLACES,
  curatedByLabel,
  geocodePlaces,
  newSearchSession,
  retrievePlace,
  type PlaceResult,
} from '@/lib/geocode'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'

const SUGGESTIONS = CURATED_PLACES.map((place) => place.title)

export function SearchBar({
  token,
  inputRef,
  onSelect,
}: {
  token: string
  inputRef?: RefObject<HTMLInputElement | null>
  onSelect: (place: PlaceResult) => void
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const autoPick = useRef(false)
  const requestId = useRef(0)
  const sessionToken = useRef(newSearchSession())
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<PlaceResult[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'empty' | 'error'>('idle')

  const trimmed = query.trim()
  const showingSuggestions = trimmed.length < 2
  const visibleResults = showingSuggestions ? [] : results
  const visibleStatus = showingSuggestions ? 'idle' : status
  const rowCount = showingSuggestions ? SUGGESTIONS.length : visibleResults.length

  useEffect(() => {
    if (trimmed.length < 2) return

    const id = requestId.current + 1
    requestId.current = id
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setStatus('loading')
      geocodePlaces(trimmed, token, controller.signal, sessionToken.current)
        .then((found) => {
          if (id !== requestId.current) return
          setResults(found)
          setStatus(found.length ? 'ready' : 'empty')
          setActive(0)
          if (autoPick.current) {
            autoPick.current = false
            const first = found[0]
            if (first) void choose(first)
          }
        })
        .catch((error: unknown) => {
          if (id !== requestId.current) return
          if (error instanceof DOMException && error.name === 'AbortError') return
          autoPick.current = false
          setStatus('error')
        })
    }, 260)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [trimmed, token, onSelect])

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    window.addEventListener('pointerdown', onPointerDown)
    return () => window.removeEventListener('pointerdown', onPointerDown)
  }, [])

  async function choose(place: PlaceResult) {
    autoPick.current = false
    try {
      let resolved = place
      if (place.pending && place.mapboxId) {
        setStatus('loading')
        resolved = await retrievePlace(place.mapboxId, token, sessionToken.current, place)
        sessionToken.current = newSearchSession()
      }
      setQuery('')
      setResults([])
      setOpen(false)
      setStatus('idle')
      onSelect(resolved)
    } catch {
      setStatus('error')
    }
  }

  function applySuggestion(label: string) {
    const curated = curatedByLabel(label)
    if (curated) {
      void choose(curated)
      return
    }
    autoPick.current = true
    setQuery(label)
    setOpen(true)
    setActive(0)
  }


  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setOpen(true)
      setActive((index) => Math.min(index + 1, Math.max(rowCount - 1, 0)))
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((index) => Math.max(index - 1, 0))
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      if (showingSuggestions) {
        const suggestion = SUGGESTIONS[active]
        if (suggestion) applySuggestion(suggestion)
        return
      }
      const place = visibleResults[active]
      if (place) choose(place)
      return
    }
    if (event.key === 'Escape') {
      if (open) {
        event.stopPropagation()
        setOpen(false)
        return
      }
      if (query) {
        event.stopPropagation()
        autoPick.current = false
        setQuery('')
      }
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (showingSuggestions) {
      const suggestion = SUGGESTIONS[active] ?? SUGGESTIONS[0]
      if (suggestion) applySuggestion(suggestion)
      return
    }
    const place = visibleResults[active] ?? visibleResults[0]
    if (place) choose(place)
  }

  return (
    <div ref={rootRef} className="relative">
      <form role="search" onSubmit={onSubmit}>
        <label htmlFor="location-search" className="sr-only">
          Search an address or location
        </label>
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-mist"
          aria-hidden="true"
        />
        <Input
          ref={inputRef}
          id="location-search"
          role="combobox"
          aria-expanded={open}
          aria-controls="place-results"
          aria-autocomplete="list"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Search an address or location"
          value={query}
          onChange={(event) => {
            autoPick.current = false
            setQuery(event.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className="h-12 rounded-2xl border border-glass bg-paper/92 pr-16 pl-10 text-[15px] text-ink shadow-panel placeholder:text-mist md:h-[3.25rem]"
        />
        <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1">
          {visibleStatus === 'loading' && (
            <LoaderCircle className="size-4 animate-spin text-mist" aria-label="Searching" />
          )}
          {query && (
            <button
              type="button"
              className="grid size-7 place-items-center rounded-full text-mist hover:bg-ink/5 hover:text-ink"
              aria-label="Clear search"
              onClick={() => {
                autoPick.current = false
                setQuery('')
                sessionToken.current = newSearchSession()
                inputRef?.current?.focus()
              }}
            >
              <X className="size-3.5" />
            </button>
          )}
          {!query && (
            <kbd className="hidden rounded-md border border-line px-1.5 py-0.5 text-[10px] text-mist md:inline">
              /
            </kbd>
          )}
        </div>
      </form>

      {open && (
        <div
          id="place-results"
          role="listbox"
          className="absolute top-[calc(100%+6px)] right-0 left-0 z-50 overflow-hidden rounded-2xl border border-glass bg-paper text-ink shadow-panel"
        >
          {showingSuggestions && (
            <ul className="py-1">
              <li className="px-3 pt-1.5 pb-1 text-[11px] tracking-[0.14em] text-mist uppercase">
                Try an address or place
              </li>
              {SUGGESTIONS.map((suggestion, index) => (
                <li key={suggestion}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={index === active}
                    className={cn(
                      'flex w-full items-center justify-between px-3 py-2 text-left text-sm',
                      index === active ? 'bg-sea-soft' : 'hover:bg-paper-2',
                    )}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => applySuggestion(suggestion)}
                  >
                    <span>{suggestion}</span>
                    <span className="text-xs text-mist">Search</span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {!showingSuggestions && visibleStatus === 'loading' && visibleResults.length === 0 && (
            <p className="px-3 py-3 text-sm text-mist">Looking up places…</p>
          )}
          {!showingSuggestions && visibleStatus === 'empty' && (
            <p className="px-3 py-3 text-sm text-mist">No London matches for “{trimmed}”.</p>
          )}
          {!showingSuggestions && visibleStatus === 'error' && (
            <p className="px-3 py-3 text-sm text-mist">
              Search is unavailable. Check the connection and the Mapbox token.
            </p>
          )}
          {!showingSuggestions && visibleResults.length > 0 && (
            <ul className="max-h-72 overflow-y-auto py-1">
              {visibleResults.map((place, index) => (
                <li key={place.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={index === active}
                    className={cn(
                      'flex w-full items-start justify-between gap-3 px-3 py-2 text-left',
                      index === active ? 'bg-sea-soft' : 'hover:bg-paper-2',
                    )}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => choose(place)}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm">{place.title}</span>
                      {place.subtitle && (
                        <span className="block truncate text-xs text-mist">{place.subtitle}</span>
                      )}
                    </span>
                    <span className="shrink-0 pt-0.5 text-[11px] tracking-wide text-mist uppercase">
                      {place.kind}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
