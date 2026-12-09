/** Public token from `.env`. Empty when the map should show the setup state. */
export function readMapboxToken(): string {
  const raw = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN
  if (typeof raw !== 'string') return ''
  const token = raw.trim()
  if (token.length < 20) return ''
  if (/your_token|changeme|placeholder|example/i.test(token)) return ''
  return token
}

/** Style/token rejection. A single forbidden tile should not take the whole map down. */
export function isMapboxAuthError(error: { message?: string; status?: number }): boolean {
  if (error.status === 401) return true
  return /unauthorized|invalid access token|invalid token|not authorized/i.test(error.message ?? '')
}
