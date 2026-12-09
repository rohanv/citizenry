import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { after, describe, it } from 'node:test'
import { createApp } from './app.ts'
import { loadConfig, type ServerConfig } from './config.ts'
import { SessionGuard } from './guard.ts'

const SECRET = 'test-anam-key-DO-NOT-LEAK-0123456789'
const BODY = JSON.stringify({ systemPrompt: 'You are an expert on Croydon.', authorityId: 'croydon' })

type Upstream = { url: string; headers: Record<string, string>; body: any }

function setup(over: Partial<ServerConfig> = {}, upstream: { status?: number; token?: string | null } = {}) {
  const calls: Upstream[] = []
  const fetchFn = (async (url: string, init: RequestInit) => {
    calls.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) })
    const status = upstream.status ?? 200
    const token = upstream.token === undefined ? 'tok-abc' : upstream.token
    return new Response(JSON.stringify(token ? { sessionToken: token } : {}), { status })
  }) as unknown as typeof fetch
  const cfg: ServerConfig = {
    ...loadConfig({}),
    anamApiKey: SECRET,
    distDir: '/nonexistent',
    maxPerIpPerHour: 100,
    sessionBurstPerMinute: 100,
    ...over,
  }
  const { app } = createApp(cfg, { fetchFn, log: () => undefined })
  const server = app.listen(0)
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  after(() => server.close())
  const post = (headers: Record<string, string> = {}, body = BODY) =>
    fetch(`${base}/api/anam/session`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body })
  return { base, post, calls, cfg }
}

describe('config', () => {
  it('has safe defaults and clamps bad values', () => {
    const c = loadConfig({ ANAM_SESSION_SECONDS: '99999', ANAM_MAX_PER_DAY: 'abc' })
    assert.equal(c.sessionSeconds, 600)
    assert.equal(c.maxPerDay, 60)
    assert.equal(c.maxConcurrent, 3)
    assert.equal(c.anamApiKey, undefined)
  })
})

describe('session guard', () => {
  const limits = { maxConcurrent: 2, maxPerDay: 3, maxPerIpPerHour: 2, holdSeconds: 60 }
  it('caps concurrent sessions, frees slots after the hold, and refunds failures', () => {
    let t = Date.UTC(2026, 11, 9, 12)
    const g = new SessionGuard({ ...limits, maxPerIpPerHour: 9, maxPerDay: 9 }, () => t)
    const a = g.tryAcquire('1.1.1.1')
    const b = g.tryAcquire('2.2.2.2')
    assert.ok(a.ok && b.ok)
    const c = g.tryAcquire('3.3.3.3')
    assert.deepEqual(c.ok === false && c.reason, 'busy')
    if (a.ok) a.refund()
    assert.ok(g.tryAcquire('3.3.3.3').ok)
    t += 61_000
    assert.equal(g.stats().open, 0)
  })
  it('caps per IP per hour and per UTC day', () => {
    let t = Date.UTC(2026, 11, 9, 23, 30)
    const g = new SessionGuard({ ...limits, maxConcurrent: 50 }, () => t)
    assert.ok(g.tryAcquire('1.1.1.1').ok)
    assert.ok(g.tryAcquire('1.1.1.1').ok)
    const ip = g.tryAcquire('1.1.1.1')
    assert.equal(ip.ok === false && ip.reason, 'ip')
    assert.ok(g.tryAcquire('2.2.2.2').ok)
    const day = g.tryAcquire('3.3.3.3')
    assert.equal(day.ok === false && day.reason, 'daily')
    t = Date.UTC(2026, 11, 10, 0, 5)
    assert.ok(g.tryAcquire('3.3.3.3').ok)
  })
})

describe('anam session endpoint', () => {
  it('reports configured without exposing the key', async () => {
    const { base } = setup()
    const r = await fetch(`${base}/api/anam/session`)
    assert.deepEqual(await r.json(), { configured: true })
  })

  it('reports not configured and refuses to mint when the key is missing', async () => {
    const { base, post, calls } = setup({ anamApiKey: undefined })
    assert.deepEqual(await (await fetch(`${base}/api/anam/session`)).json(), { configured: false })
    const r = await post()
    assert.equal(r.status, 503)
    assert.equal(calls.length, 0)
  })

  it('mints a short-lived token with a max session length, and never returns the key', async () => {
    const { post, calls } = setup({ sessionSeconds: 150 })
    const r = await post()
    const text = await r.text()
    assert.equal(r.status, 200)
    assert.ok(!text.includes(SECRET))
    const j = JSON.parse(text)
    assert.equal(j.sessionToken, 'tok-abc')
    assert.equal(j.maxSessionSeconds, 150)
    assert.equal(calls.length, 1)
    assert.equal(calls[0]!.url, 'https://api.anam.ai/v1/auth/session-token')
    assert.equal(calls[0]!.headers.Authorization, `Bearer ${SECRET}`)
    assert.equal(calls[0]!.body.personaConfig.maxSessionLengthSeconds, 150)
    assert.equal(calls[0]!.body.expiresInSeconds, 180)
    assert.ok(calls[0]!.body.personaConfig.systemPrompt.includes('Croydon'))
  })

  it('rejects empty bodies, bad JSON and oversized bodies', async () => {
    const { post, calls } = setup()
    assert.equal((await post({}, '{}')).status, 400)
    assert.equal((await post({}, '{nope')).status, 400)
    assert.equal((await post({}, JSON.stringify({ systemPrompt: 'x'.repeat(40_000) }))).status, 413)
    assert.equal(calls.length, 0)
  })

  it('refuses cross-origin browsers but allows same-origin and no origin', async () => {
    const { post, base } = setup()
    assert.equal((await post({ Origin: 'https://evil.example' })).status, 403)
    assert.equal((await post({ Origin: base })).status, 200)
    assert.equal((await post()).status, 200)
  })

  it('caps concurrent sessions for everyone and tells the visitor why', async () => {
    const { post, calls } = setup({ maxConcurrent: 2 })
    assert.equal((await post({ 'CF-Connecting-IP': '9.9.9.1' })).status, 200)
    assert.equal((await post({ 'CF-Connecting-IP': '9.9.9.2' })).status, 200)
    const r = await post({ 'CF-Connecting-IP': '9.9.9.3' })
    assert.equal(r.status, 429)
    assert.ok(Number(r.headers.get('retry-after')) > 0)
    const j = (await r.json()) as Record<string, any>
    assert.equal(j.limited, 'busy')
    assert.equal(calls.length, 2)
  })

  it('caps sessions per day', async () => {
    const { post, calls } = setup({ maxPerDay: 2, maxConcurrent: 10 })
    await post({ 'CF-Connecting-IP': '8.8.0.1' })
    await post({ 'CF-Connecting-IP': '8.8.0.2' })
    const r = await post({ 'CF-Connecting-IP': '8.8.0.3' })
    assert.equal(r.status, 429)
    assert.equal(((await r.json()) as Record<string, any>).limited, 'daily')
    assert.equal(calls.length, 2)
  })

  it('caps sessions per IP; a spoofed X-Forwarded-For does not dodge it', async () => {
    // A proxy appends the address it saw, so the rightmost entry is the real client. Spoofed entries sit to its left.
    const { post, calls } = setup({ maxPerIpPerHour: 2, maxConcurrent: 10, maxPerDay: 50 })
    assert.equal((await post({ 'X-Forwarded-For': '5.5.5.1, 7.7.7.7' })).status, 200)
    assert.equal((await post({ 'X-Forwarded-For': '5.5.5.2, 7.7.7.7' })).status, 200)
    const r = await post({ 'X-Forwarded-For': '5.5.5.3, 7.7.7.7' })
    assert.equal(r.status, 429)
    assert.equal(((await r.json()) as Record<string, any>).limited, 'ip')
    assert.equal(calls.length, 2)
  })

  it('ignores forwarding headers from a peer that is not a trusted proxy', async () => {
    const { post, calls } = setup({ maxPerIpPerHour: 2, maxConcurrent: 10, maxPerDay: 50, trustProxy: '10.0.0.0/8', trustCloudflareHeader: false })
    assert.equal((await post({ 'X-Forwarded-For': '5.5.5.1', 'CF-Connecting-IP': '4.4.4.1' })).status, 200)
    assert.equal((await post({ 'X-Forwarded-For': '5.5.5.2', 'CF-Connecting-IP': '4.4.4.2' })).status, 200)
    assert.equal((await post({ 'X-Forwarded-For': '5.5.5.3', 'CF-Connecting-IP': '4.4.4.3' })).status, 429)
    assert.equal(calls.length, 2)
  })

  it('has a per-minute burst limit and a general API limit', async () => {
    const { post, base } = setup({ sessionBurstPerMinute: 2, maxConcurrent: 10, maxPerDay: 50, maxPerIpPerHour: 50 })
    assert.equal((await post()).status, 200)
    assert.equal((await post()).status, 200)
    assert.equal((await post()).status, 429)
    const g = setup({ apiPerMinute: 10 })
    const codes: number[] = []
    for (let i = 0; i < 12; i++) codes.push((await fetch(`${g.base}/api/anam/session`)).status)
    assert.ok(codes.includes(429))
    assert.equal(codes[0], 200)
    void base
  })

  it('does not burn a slot when Anam fails', async () => {
    const { post } = setup({ maxConcurrent: 1 }, { status: 500 })
    assert.equal((await post()).status, 502)
    assert.equal((await post()).status, 502) // slot was refunded, so this reached Anam again rather than 429
  })
})

describe('static hosting', () => {
  it('answers /healthz and 404s unknown API paths as JSON', async () => {
    const { base } = setup()
    assert.deepEqual(await (await fetch(`${base}/healthz`)).json(), { ok: true })
    const r = await fetch(`${base}/api/nope`)
    assert.equal(r.status, 404)
    assert.deepEqual(await r.json(), { error: 'Not found' })
  })
})
