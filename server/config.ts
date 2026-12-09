/** Server settings, all from env with safe defaults. Nothing here is a secret except ANAM_API_KEY. */
function int(env: NodeJS.ProcessEnv, name: string, fallback: number, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  const raw = env[name]
  if (raw === undefined || raw.trim() === '') return fallback
  const n = Number(raw)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, Math.floor(n)))
}

export interface ServerConfig {
  port: number
  /** Server-side only. Never sent to the browser. */
  anamApiKey: string | undefined
  /** Anam ends the session after this many seconds (personaConfig.maxSessionLengthSeconds, 60-7200). */
  sessionSeconds: number
  /** Most avatar sessions that may be open at once, across everyone. */
  maxConcurrent: number
  /** Most avatar sessions started per UTC day, across everyone. */
  maxPerDay: number
  /** Most avatar sessions one IP may start per hour. */
  maxPerIpPerHour: number
  /** Burst limit on the session endpoint, per IP per minute. */
  sessionBurstPerMinute: number
  /** General per-IP limit for every /api request, per minute. */
  apiPerMinute: number
  /** Extra browser origins (comma separated) allowed to call the API; same-origin is always allowed. */
  allowedOrigins: string[]
  /** Read the client IP from CF-Connecting-IP (Render sits behind Cloudflare). */
  trustCloudflareHeader: boolean
  trustProxy: string
  distDir: string
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const key = env.ANAM_API_KEY?.trim()
  return {
    port: int(env, 'PORT', 4721, 1, 65535),
    anamApiKey: key || undefined,
    sessionSeconds: int(env, 'ANAM_SESSION_SECONDS', 180, 60, 600),
    maxConcurrent: int(env, 'ANAM_MAX_CONCURRENT', 3, 1, 50),
    maxPerDay: int(env, 'ANAM_MAX_PER_DAY', 60, 1, 5000),
    maxPerIpPerHour: int(env, 'ANAM_MAX_PER_IP_PER_HOUR', 8, 1, 200),
    sessionBurstPerMinute: int(env, 'ANAM_BURST_PER_MINUTE', 4, 1, 60),
    apiPerMinute: int(env, 'API_RATE_PER_MINUTE', 120, 10, 6000),
    allowedOrigins: (env.ALLOWED_ORIGINS ?? '')
      .split(',')
      .map((s) => s.trim().replace(/\/$/, ''))
      .filter(Boolean),
    trustCloudflareHeader: (env.TRUST_CF_HEADER ?? 'true').toLowerCase() !== 'false',
    trustProxy: env.TRUST_PROXY?.trim() || 'loopback, linklocal, uniquelocal',
    distDir: env.DIST_DIR?.trim() || new URL('../dist', import.meta.url).pathname,
  }
}
