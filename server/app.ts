import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import compression from 'compression'
import express, { type NextFunction, type Request, type Response } from 'express'
import { rateLimit } from 'express-rate-limit'
import { mintAnamToken, parseSessionRequest } from './anam.ts'
import type { ServerConfig } from './config.ts'
import { SessionGuard } from './guard.ts'

export interface AppDeps {
  fetchFn?: typeof fetch
  now?: () => number
  log?: (line: string) => void
}

const IP_RE = /^[0-9a-fA-F:.]{3,45}$/

/**
 * Who is calling. Render sits behind Cloudflare, which sets CF-Connecting-IP itself, so that
 * header is trusted when TRUST_CF_HEADER is on. Otherwise Express works it out from the proxy chain.
 */
export function clientIp(req: Request, trustCf: boolean): string {
  if (trustCf) {
    const cf = req.get('cf-connecting-ip')?.trim()
    if (cf && IP_RE.test(cf)) return cf
  }
  return req.ip || req.socket.remoteAddress || 'unknown'
}

function who(ip: string): string {
  return createHash('sha256').update(ip).digest('hex').slice(0, 8)
}

function sameOriginOrAllowed(req: Request, cfg: ServerConfig): boolean {
  const origin = req.get('origin')
  if (!origin) return true
  let host: string
  try {
    host = new URL(origin).host
  } catch {
    return false
  }
  if (host === req.get('host')) return true
  if (cfg.allowedOrigins.includes(origin.replace(/\/$/, ''))) return true
  return /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.get('host') ?? '')
}

export function createApp(cfg: ServerConfig, deps: AppDeps = {}) {
  const log = deps.log ?? ((line: string) => console.log(line))
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', cfg.trustProxy)

  const guard = new SessionGuard(
    {
      maxConcurrent: cfg.maxConcurrent,
      maxPerDay: cfg.maxPerDay,
      maxPerIpPerHour: cfg.maxPerIpPerHour,
      holdSeconds: cfg.sessionSeconds + 30,
    },
    deps.now,
  )

  const keyGenerator = (req: Request) => clientIp(req, cfg.trustCloudflareHeader)
  const limiterBase = {
    keyGenerator,
    standardHeaders: 'draft-7' as const,
    legacyHeaders: false,
    // Our own keyGenerator decides the IP, so the library's proxy-header checks do not apply.
    validate: false as const,
    handler: (_req: Request, res: Response) => {
      res.status(429).json({ error: 'Too many requests. Please slow down and try again shortly.' })
    },
  }
  const apiLimiter = rateLimit({ ...limiterBase, windowMs: 60_000, limit: cfg.apiPerMinute })
  const sessionBurst = rateLimit({ ...limiterBase, windowMs: 60_000, limit: cfg.sessionBurstPerMinute })

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    next()
  })

  // Render's health check. Reveals nothing but whether the server is up.
  app.get('/healthz', (_req, res) => {
    res.json({ ok: true })
  })

  app.use(compression())

  const api = express.Router()
  api.use(apiLimiter)

  // Is the avatar available? The browser uses this to choose avatar or still portrait.
  api.get('/anam/session', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.json({ configured: Boolean(cfg.anamApiKey) })
  })

  api.post(
    '/anam/session',
    sessionBurst,
    express.json({ limit: '16kb', type: () => true }),
    async (req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store')
      if (!sameOriginOrAllowed(req, cfg)) {
        res.status(403).json({ error: 'Not allowed from this origin' })
        return
      }
      if (!cfg.anamApiKey) {
        res.status(503).json({ configured: false, error: 'Avatar connects when configured' })
        return
      }
      const parsed = parseSessionRequest(req.body)
      if (!parsed) {
        res.status(400).json({ error: 'A place understanding is required' })
        return
      }
      const ip = keyGenerator(req)
      const slot = guard.tryAcquire(ip)
      if (!slot.ok) {
        res.setHeader('Retry-After', String(slot.retryAfterSeconds))
        const error =
          slot.reason === 'busy'
            ? 'The expert avatars are all in use right now. Please try again in a few minutes.'
            : slot.reason === 'daily'
              ? 'The demo has reached its daily limit for live avatar sessions. The rest of the map still works.'
              : 'You have started several avatar sessions already. Please try again later.'
        log(`anam session denied reason=${slot.reason} ip=${who(ip)}`)
        res.status(429).json({ configured: true, limited: slot.reason, retryAfterSeconds: slot.retryAfterSeconds, error })
        return
      }
      const result = await mintAnamToken(cfg.anamApiKey, parsed, { sessionSeconds: cfg.sessionSeconds, fetchFn: deps.fetchFn })
      if (result.status !== 200) slot.refund()
      else log(`anam session minted authority=${String(parsed.authorityId ?? 'default')} ip=${who(ip)} open=${guard.stats().open} today=${guard.stats().today}`)
      res.status(result.status).json(result.body)
    },
  )

  api.use((_req, res) => {
    res.status(404).json({ error: 'Not found' })
  })
  // Malformed JSON and the like: a plain 400, never a stack trace.
  api.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status = typeof (err as { status?: unknown })?.status === 'number' ? (err as { status: number }).status : 500
    res.status(status >= 400 && status < 600 ? status : 500).json({ error: status === 413 ? 'Request too large' : 'Bad request' })
  })
  app.use('/api', api)

  // Static app. Hashed build assets are immutable; index.html is always revalidated.
  if (existsSync(join(cfg.distDir, 'index.html'))) {
    app.use(
      express.static(cfg.distDir, {
        index: false,
        setHeaders(res, filePath) {
          if (/[\\/]assets[\\/]/.test(filePath)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
          else if (/\.html$/.test(filePath)) res.setHeader('Cache-Control', 'no-cache')
          else res.setHeader('Cache-Control', 'public, max-age=3600')
        },
      }),
    )
    // Client-side routes such as /animation-lab. Anything that looks like a missing file is a real 404.
    app.use((req, res) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.status(405).end()
        return
      }
      if (/\.[a-z0-9]{1,8}$/i.test(req.path)) {
        res.status(404).type('text/plain').send('Not found')
        return
      }
      res.setHeader('Cache-Control', 'no-cache')
      res.sendFile(join(cfg.distDir, 'index.html'))
    })
  } else {
    app.use((_req, res) => {
      res.status(503).type('text/plain').send('The app has not been built yet. Run npm run build.')
    })
  }

  return { app, guard }
}
