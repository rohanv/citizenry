/**
 * Web Speech API (speechSynthesis) voices for the scripted Broad Green panel.
 * Preferred names are the en-GB voices commonly available in Safari on macOS.
 * Voices often arrive asynchronously (voiceschanged) in Safari; callers should
 * use waitForVoices() before the first audible utterance.
 */
import type { TeamMemberId } from '@/lib/team/experts'

export type VoiceGender = 'female' | 'male'

export interface VoicePref {
  gender: VoiceGender
  /** Preferred Safari / macOS en-GB names, in order. */
  names: readonly string[]
  rate: number
  pitch: number
}

export interface ResolvedVoice {
  expert: TeamMemberId
  gender: VoiceGender
  /** Preference chain used for this expert. */
  requested: readonly string[]
  voice: SpeechSynthesisVoice | null
  voiceName: string | null
  voiceURI: string | null
  lang: string | null
  rate: number
  pitch: number
}

/** Known en-GB names, used to infer gender when we have to pick a fallback. */
const KNOWN_FEMALE = [
  'Kate',
  'Serena',
  'Martha',
  'Stephanie',
  'Moira',
  'Fiona',
  'Karen',
  'Catherine',
  'Matilda',
  'Eve',
  'Isabella',
]
const KNOWN_MALE = ['Daniel', 'Arthur', 'Oliver', 'Gordon', 'Jamie', 'George', 'Rishi', 'Aaron', 'Lee']

/**
 * Distinct, consistent preferences per expert, matched to gender and persona.
 * Kiara (lead, female, decisive) uses Kate; Daniel Wong uses the Daniel voice.
 * Pitch and rate stay slightly different so experts stay distinguishable if
 * several of them fall back to the same system voice.
 */
export const EXPERT_VOICE_PREFS: Record<Exclude<TeamMemberId, 'lead'>, VoicePref> = {
  council: { gender: 'male', names: ['Daniel', 'Oliver', 'Arthur'], rate: 0.98, pitch: 0.95 },
  safety: { gender: 'male', names: ['Arthur', 'Oliver', 'Daniel'], rate: 0.96, pitch: 0.92 },
  transport: { gender: 'female', names: ['Serena', 'Kate', 'Stephanie'], rate: 1.04, pitch: 1.08 },
  environment: { gender: 'female', names: ['Stephanie', 'Martha', 'Serena', 'Moira'], rate: 1.0, pitch: 1.06 },
  planning: { gender: 'female', names: ['Martha', 'Stephanie', 'Kate'], rate: 0.97, pitch: 1.0 },
  housing: { gender: 'male', names: ['Oliver', 'Arthur', 'Daniel'], rate: 0.99, pitch: 0.9 },
}

const LEAD_FEMALE: VoicePref = { gender: 'female', names: ['Kate', 'Serena', 'Stephanie', 'Martha'], rate: 1.02, pitch: 1.05 }
const LEAD_MALE: VoicePref = { gender: 'male', names: ['Daniel', 'Arthur', 'Oliver'], rate: 1.0, pitch: 0.97 }

export function voicePrefFor(expert: TeamMemberId, leadGender: VoiceGender = 'female'): VoicePref {
  if (expert === 'lead') return leadGender === 'male' ? LEAD_MALE : LEAD_FEMALE
  return EXPERT_VOICE_PREFS[expert]
}

export function expertGender(expert: TeamMemberId, leadGender: VoiceGender = 'female'): VoiceGender {
  return voicePrefFor(expert, leadGender).gender
}

function voiceNameOf(voice: SpeechSynthesisVoice): string {
  return voice.name.replace(/\s+\(.*\)$/, '').trim()
}

function isEn(voice: SpeechSynthesisVoice): boolean {
  return /^en\b/i.test(voice.lang) || /english/i.test(voice.name)
}

function isEnGb(voice: SpeechSynthesisVoice): boolean {
  return /en-GB/i.test(voice.lang) || /united kingdom|great britain|\buk\b/i.test(voice.name)
}

function matchesName(voice: SpeechSynthesisVoice, want: string): boolean {
  const name = voiceNameOf(voice)
  return name.toLowerCase() === want.toLowerCase() || voice.name.toLowerCase().startsWith(`${want.toLowerCase()} `)
}

function knownGender(voice: SpeechSynthesisVoice): VoiceGender | null {
  const name = voiceNameOf(voice)
  if (KNOWN_FEMALE.some((item) => item.toLowerCase() === name.toLowerCase())) return 'female'
  if (KNOWN_MALE.some((item) => item.toLowerCase() === name.toLowerCase())) return 'male'
  return null
}

function findNamed(voices: readonly SpeechSynthesisVoice[], want: string): SpeechSynthesisVoice | null {
  const enGb = voices.filter(isEnGb)
  const en = voices.filter(isEn)
  return enGb.find((voice) => matchesName(voice, want)) ?? en.find((voice) => matchesName(voice, want)) ?? voices.find((voice) => matchesName(voice, want)) ?? null
}

/** Prefer an enhanced / premium / local variant when the same name appears twice. */
function preferQuality(voice: SpeechSynthesisVoice, all: readonly SpeechSynthesisVoice[]): SpeechSynthesisVoice {
  const named = all.filter((item) => matchesName(item, voiceNameOf(voice)))
  if (named.length <= 1) return voice
  return (
    named.find((item) => /premium|enhanced|siri|neural/i.test(item.name)) ??
    named.find((item) => item.localService) ??
    named.find(isEnGb) ??
    voice
  )
}

export function pickVoice(voices: readonly SpeechSynthesisVoice[], pref: VoicePref): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null
  for (const name of pref.names) {
    const hit = findNamed(voices, name)
    if (hit) return preferQuality(hit, voices)
  }
  const enGb = voices.filter(isEnGb)
  const en = voices.filter(isEn)
  const byGender = (pool: readonly SpeechSynthesisVoice[]) => pool.find((voice) => knownGender(voice) === pref.gender)
  return byGender(enGb) ?? enGb[0] ?? byGender(en) ?? en[0] ?? voices[0] ?? null
}

export function resolveVoice(
  expert: TeamMemberId,
  leadGender: VoiceGender,
  voices: readonly SpeechSynthesisVoice[],
): ResolvedVoice {
  const pref = voicePrefFor(expert, leadGender)
  const voice = pickVoice(voices, pref)
  return {
    expert,
    gender: pref.gender,
    requested: pref.names,
    voice,
    voiceName: voice ? voiceNameOf(voice) : null,
    voiceURI: voice?.voiceURI ?? null,
    lang: voice?.lang ?? null,
    rate: pref.rate,
    pitch: pref.pitch,
  }
}

export function getVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !window.speechSynthesis) return []
  return window.speechSynthesis.getVoices()
}

export function isSpeechAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined' && typeof window.SpeechSynthesisUtterance === 'function'
}

/** Resolve when Safari has populated voices, or after a short timeout. */
export function waitForVoices(timeoutMs = 800): Promise<SpeechSynthesisVoice[]> {
  const now = getVoices()
  if (now.length > 0) return Promise.resolve(now)
  if (!isSpeechAvailable()) return Promise.resolve([])
  return new Promise((resolve) => {
    const synth = window.speechSynthesis
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      synth.removeEventListener('voiceschanged', finish)
      resolve(getVoices())
    }
    synth.addEventListener('voiceschanged', finish)
    // A getVoices poke is what Safari often needs to start loading.
    synth.getVoices()
    window.setTimeout(finish, timeoutMs)
  })
}

/**
 * Unlock speechSynthesis on a user gesture. Safari will not start audible
 * speech later in the session unless speak() has already run in a tap.
 */
export function primeSpeech(): void {
  if (!isSpeechAvailable()) return
  const synth = window.speechSynthesis
  try {
    synth.resume()
  } catch {
    // resume is best-effort; some engines throw if nothing is paused.
  }
  synth.getVoices()
  const utt = new SpeechSynthesisUtterance(' ')
  utt.volume = 0
  utt.rate = 1
  utt.pitch = 1
  try {
    synth.speak(utt)
  } catch {
    // Ignore engines that reject an empty prompt.
  }
}

export function cancelSpeech(): void {
  if (!isSpeechAvailable()) return
  try {
    window.speechSynthesis.cancel()
  } catch {
    // Nothing was speaking.
  }
}

/** Speak only the expert's lines: drop markup and anything that looks like a chip label. */
export function stripForSpeech(text: string): string {
  return text
    .replace(/<[^>]+>/g, ' ')
    .replace(/`+[^`]*`+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function spokenLinesForTurn(turn: { text: string; takeaway?: { lines: readonly [string, string] } | null }): string {
  const parts = [turn.text]
  if (turn.takeaway) parts.push(turn.takeaway.lines[0], turn.takeaway.lines[1])
  return stripForSpeech(parts.join(' '))
}

export interface SpeakHandle {
  cancel: () => void
}

export function speakTurn(opts: {
  text: string
  expert: TeamMemberId
  leadGender: VoiceGender
  onStart?: (resolved: ResolvedVoice) => void
  onEnd?: () => void
  onError?: () => void
}): SpeakHandle {
  let cancelled = false
  let ended = false
  const finish = (fn?: () => void) => {
    if (cancelled || ended) return
    ended = true
    fn?.()
  }

  const run = (voices: SpeechSynthesisVoice[]) => {
    if (cancelled) return
    if (!isSpeechAvailable()) {
      finish(opts.onEnd)
      return
    }
    const text = stripForSpeech(opts.text)
    if (!text) {
      finish(opts.onEnd)
      return
    }
    const resolved = resolveVoice(opts.expert, opts.leadGender, voices)
    const synth = window.speechSynthesis
    try {
      synth.resume()
    } catch {
      // See primeSpeech.
    }
    const utt = new SpeechSynthesisUtterance(text)
    if (resolved.voice) utt.voice = resolved.voice
    utt.lang = resolved.lang ?? 'en-GB'
    utt.rate = resolved.rate
    utt.pitch = resolved.pitch
    utt.volume = 1
    let started = false
    const watchStart = window.setTimeout(() => {
      // Headless engines (and some Safari stalls) never fire onstart/onend.
      if (!started) finish(opts.onEnd)
    }, 700)
    const watchEnd = window.setTimeout(() => finish(opts.onEnd), 12_000)
    const done = (fn?: () => void) => {
      window.clearTimeout(watchStart)
      window.clearTimeout(watchEnd)
      finish(fn)
    }
    utt.onstart = () => {
      if (cancelled) return
      started = true
      window.clearTimeout(watchStart)
      opts.onStart?.(resolved)
    }
    utt.onend = () => done(opts.onEnd)
    utt.onerror = () => {
      if (cancelled) return
      done(opts.onError ?? opts.onEnd)
    }
    try {
      // Drop a leftover silent prime so it cannot block the queue. The earlier
      // gesture has already unlocked Safari.
      synth.cancel()
      synth.speak(utt)
    } catch {
      done(opts.onError ?? opts.onEnd)
    }
  }

  const voices = getVoices()
  if (voices.length > 0) run(voices)
  else void waitForVoices().then((loaded) => run(loaded))

  return {
    cancel: () => {
      cancelled = true
      cancelSpeech()
    },
  }
}
