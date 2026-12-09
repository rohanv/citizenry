import {
  PERSONA_AVATAR_MODEL,
  PERSONA_LLM_ID,
  isAuthorityId,
  personaFor,
  personaLabel,
  personaPrompt,
} from '../src/lib/place/personas.ts'

/**
 * Mints a short-lived Anam session token. ANAM_API_KEY stays in this process: the browser
 * only receives the token. The persona is sent inline (ephemeral), so nothing is saved to the
 * Anam account. Shared by the production server and the Vite dev middleware.
 */
export interface MintOptions {
  /** Anam ends the session after this many seconds. */
  sessionSeconds: number
  fetchFn?: typeof fetch
}

export interface MintResult {
  status: number
  body: Record<string, unknown>
}

/** Pulls the two fields we accept out of an untrusted body. */
export function parseSessionRequest(body: unknown): { systemPrompt: string; authorityId: string | null } | null {
  if (!body || typeof body !== 'object') return null
  const b = body as Record<string, unknown>
  const systemPrompt = typeof b.systemPrompt === 'string' ? b.systemPrompt.slice(0, 6000) : ''
  if (!systemPrompt.trim()) return null
  return { systemPrompt, authorityId: isAuthorityId(b.authorityId) ? b.authorityId : null }
}

export async function mintAnamToken(
  apiKey: string,
  request: { systemPrompt: string; authorityId: string | null },
  opts: MintOptions,
): Promise<MintResult> {
  const persona = personaFor(request.authorityId)
  const meta = { authorityId: persona.authorityId, name: personaLabel(persona) }
  const f = opts.fetchFn ?? fetch
  try {
    const response = await f('https://api.anam.ai/v1/auth/session-token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        clientLabel: 'citizenry-place-expert',
        // The SDK retries a failed start up to 3 times; each try counts against the token.
        maxSessions: 3,
        // The token only has to last until the browser starts the stream.
        expiresInSeconds: 180,
        personaConfig: {
          name: meta.name,
          avatarId: persona.avatar.id,
          avatarModel: PERSONA_AVATAR_MODEL,
          voiceId: persona.voice.id,
          llmId: PERSONA_LLM_ID,
          maxSessionLengthSeconds: opts.sessionSeconds,
          systemPrompt: `${personaPrompt(persona)}\n\n${request.systemPrompt}`,
        },
      }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) {
      return {
        status: 502,
        body: { configured: true, persona: meta, upstreamStatus: response.status, error: 'The avatar service did not start a session' },
      }
    }
    const data = (await response.json()) as { sessionToken?: string }
    if (!data.sessionToken) {
      return { status: 502, body: { configured: true, error: 'The avatar service returned no session' } }
    }
    return {
      status: 200,
      body: { configured: true, persona: meta, sessionToken: data.sessionToken, maxSessionSeconds: opts.sessionSeconds },
    }
  } catch {
    return { status: 502, body: { configured: true, error: 'The avatar service could not be reached' } }
  }
}
