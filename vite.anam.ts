import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'
import { mintAnamToken, parseSessionRequest } from './server/anam.ts'

/**
 * Dev only: serves /api/anam/session from the Vite dev server so `npm run dev` works without
 * the production server. It uses the same minting code as server/app.ts (no rate limits,
 * since only you can reach it). ANAM_API_KEY stays in this process; the browser only gets a token.
 * In production the same route is served by server/index.ts.
 */
export function anamSessionPlugin(apiKey: string | undefined): Plugin {
  return {
    name: 'anam-session',
    configureServer(server) {
      server.middlewares.use('/api/anam/session', (req, res) => {
        void handle(req, res, apiKey?.trim() || undefined)
      })
    },
  }
}

async function handle(req: IncomingMessage, res: ServerResponse, apiKey: string | undefined) {
  res.setHeader('Content-Type', 'application/json')
  const send = (status: number, body: unknown) => {
    res.statusCode = status
    res.end(JSON.stringify(body))
  }
  if (req.method === 'GET') return send(200, { configured: Boolean(apiKey) })
  if (req.method !== 'POST') return send(405, { error: 'Method not allowed' })
  if (!apiKey) return send(503, { configured: false, error: 'Avatar connects when configured' })
  let body: unknown
  try {
    body = await readJson(req)
  } catch {
    return send(400, { error: 'Expected a JSON body' })
  }
  const parsed = parseSessionRequest(body)
  if (!parsed) return send(400, { error: 'A place understanding is required' })
  const result = await mintAnamToken(apiKey, parsed, { sessionSeconds: 180 })
  send(result.status, result.body)
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  const raw = Buffer.concat(chunks).toString('utf8')
  if (!raw) return {}
  return JSON.parse(raw) as unknown
}
