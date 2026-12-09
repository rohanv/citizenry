/**
 * Caps on how many avatar sessions can start. Every session costs Anam credits, so the public
 * demo is limited three ways: sessions open at once, sessions per day, and sessions per IP per hour.
 *
 * The server cannot see when a browser hangs up, so a slot is held for the session's maximum
 * length (plus a little slack) and then freed. That is deliberately conservative.
 */
export type Denied = { ok: false; reason: 'busy' | 'daily' | 'ip'; retryAfterSeconds: number }
export type Granted = { ok: true; refund: () => void }

export interface GuardLimits {
  maxConcurrent: number
  maxPerDay: number
  maxPerIpPerHour: number
  /** How long a granted slot stays occupied, in seconds. */
  holdSeconds: number
}

const HOUR = 3_600_000

export class SessionGuard {
  private slots: Array<{ until: number; id: number }> = []
  private perIp = new Map<string, number[]>()
  private day = ''
  private today = 0
  private seq = 0

  private readonly limits: GuardLimits
  private readonly now: () => number

  constructor(limits: GuardLimits, now: () => number = Date.now) {
    this.limits = limits
    this.now = now
  }

  private dayKey(t: number): string {
    return new Date(t).toISOString().slice(0, 10)
  }

  private roll(t: number) {
    const k = this.dayKey(t)
    if (k !== this.day) {
      this.day = k
      this.today = 0
    }
    this.slots = this.slots.filter((s) => s.until > t)
    if (this.perIp.size > 5000) {
      for (const [ip, hits] of this.perIp) if (!hits.some((h) => h > t - HOUR)) this.perIp.delete(ip)
    }
  }

  tryAcquire(ip: string): Granted | Denied {
    const t = this.now()
    this.roll(t)
    const hits = (this.perIp.get(ip) ?? []).filter((h) => h > t - HOUR)
    if (hits.length >= this.limits.maxPerIpPerHour) {
      return { ok: false, reason: 'ip', retryAfterSeconds: Math.max(1, Math.ceil((hits[0]! + HOUR - t) / 1000)) }
    }
    if (this.today >= this.limits.maxPerDay) {
      const midnight = Date.UTC(new Date(t).getUTCFullYear(), new Date(t).getUTCMonth(), new Date(t).getUTCDate() + 1)
      return { ok: false, reason: 'daily', retryAfterSeconds: Math.max(1, Math.ceil((midnight - t) / 1000)) }
    }
    if (this.slots.length >= this.limits.maxConcurrent) {
      const soonest = Math.min(...this.slots.map((s) => s.until))
      return { ok: false, reason: 'busy', retryAfterSeconds: Math.max(1, Math.ceil((soonest - t) / 1000)) }
    }
    const id = ++this.seq
    this.slots.push({ until: t + this.limits.holdSeconds * 1000, id })
    hits.push(t)
    this.perIp.set(ip, hits)
    this.today += 1
    return {
      ok: true,
      refund: () => {
        this.slots = this.slots.filter((s) => s.id !== id)
        const cur = this.perIp.get(ip)
        if (cur) {
          const i = cur.lastIndexOf(t)
          if (i >= 0) cur.splice(i, 1)
        }
        if (this.dayKey(t) === this.day && this.today > 0) this.today -= 1
      },
    }
  }

  /** For tests and the health check: counts only, no addresses. */
  stats() {
    this.roll(this.now())
    return { open: this.slots.length, today: this.today }
  }
}
