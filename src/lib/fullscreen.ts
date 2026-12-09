/**
 * Fullscreen helpers that cover standard and WebKit-prefixed APIs.
 *
 * Gallery video never uses a browser's native video player for fullscreen:
 * on macOS Safari that player (AVKit) is what left the page flickering after
 * exit. Fullscreen is an in-page theatre (a fixed overlay outside the panels)
 * which is then made element-fullscreen when the browser allows it. Only a
 * browser with no element fullscreen at all (iPhone Safari) may use
 * `webkitEnterFullscreen` on the video.
 */

type WebkitDocument = Document & {
  webkitFullscreenElement?: Element | null
  webkitExitFullscreen?: () => void
}
type WebkitElement = HTMLElement & { webkitRequestFullscreen?: () => void }
type WebkitVideo = HTMLVideoElement & {
  webkitEnterFullscreen?: () => void
  webkitExitFullscreen?: () => void
  webkitDisplayingFullscreen?: boolean
}

export function fullscreenElement(): Element | null {
  const doc = document as WebkitDocument
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null
}

/** True when the browser can fullscreen an ordinary element (every desktop browser; not iPhone Safari). */
export function elementFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false
  const root = document.documentElement as WebkitElement
  return typeof root.requestFullscreen === 'function' || typeof root.webkitRequestFullscreen === 'function'
}

/** Element fullscreen only (never the native video player). Resolves false if refused. */
export async function requestElementFullscreen(el: HTMLElement): Promise<boolean> {
  const target = el as WebkitElement
  try {
    if (typeof target.requestFullscreen === 'function') {
      await target.requestFullscreen()
      return true
    }
    if (typeof target.webkitRequestFullscreen === 'function') {
      target.webkitRequestFullscreen()
      return true
    }
  } catch {
    // Refused (no user activation, policy): the caller keeps its in-page view.
  }
  return false
}

/** Native video player: only for browsers without element fullscreen (iPhone). */
export function nativeVideoFullscreen(video: HTMLVideoElement): boolean {
  if (elementFullscreenSupported()) return false
  const v = video as WebkitVideo
  if (typeof v.webkitEnterFullscreen !== 'function') return false
  v.webkitEnterFullscreen()
  return true
}

/** If a video is in the native player (e.g. Safari's own gesture), leave it. */
export function leaveNativeVideoFullscreen(video: HTMLVideoElement): void {
  const v = video as WebkitVideo
  if (v.webkitDisplayingFullscreen) v.webkitExitFullscreen?.()
}

export function exitFullscreen(): void {
  const doc = document as WebkitDocument
  if (doc.fullscreenElement && doc.exitFullscreen) void doc.exitFullscreen().catch(() => {})
  else if (doc.webkitFullscreenElement) doc.webkitExitFullscreen?.()
}

/**
 * Calls `onChange(active)` when anything on the page enters or leaves
 * fullscreen, including a native video player (whose begin/end events do not
 * bubble, hence capture).
 */
export function onFullscreenChange(onChange: (active: boolean) => void): () => void {
  const element = () => onChange(fullscreenElement() !== null)
  const begin = () => onChange(true)
  const end = () => onChange(false)
  document.addEventListener('fullscreenchange', element)
  document.addEventListener('webkitfullscreenchange', element)
  document.addEventListener('webkitbeginfullscreen', begin, true)
  document.addEventListener('webkitendfullscreen', end, true)
  return () => {
    document.removeEventListener('fullscreenchange', element)
    document.removeEventListener('webkitfullscreenchange', element)
    document.removeEventListener('webkitbeginfullscreen', begin, true)
    document.removeEventListener('webkitendfullscreen', end, true)
  }
}
