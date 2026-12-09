import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { StickDock, useScrolled } from '@/components/wards/StickDesigns'
import type { PanelConversationModel } from '@/components/team/PanelConversation'
import {
  cancelSpeech,
  isSpeechAvailable,
  primeSpeech,
  resolveVoice,
  speakTurn,
  spokenLinesForTurn,
  waitForVoices,
  type SpeakHandle,
  type VoiceGender,
} from '@/lib/experts/speech'
import { scriptQuestionKey } from '@/components/team/PanelConversation'
import { TeamPathCard, ownerOf, type BranchLink, type TeamPathModel, type TeamStep, type Tile, type TileGroup } from '@/components/team/TeamPathCard'
import { STAGE_H, SpecialistStage, StageFrame, StagePortrait, TeamContext, TeamRoster, speakingMs as simulatedMs, stageMs, stagesFor, type StageMode } from '@/components/team/TeamUI'
import { buildBroadGreenScript, buildBroadGreenScripts, isBroadGreenWard, PANEL_SCRIPT_IDS, scriptContext, type NextChip, type PanelScriptId } from '@/lib/experts/scripts'
import { motionDuration } from '@/lib/motion'
import { personaForBorough, personaLabel, personaPortrait } from '@/lib/place/personas'
import type { AuthorityPersona } from '@/lib/place/personas'
import { askQuestion, cueForStep, nextQuestions, rootQuestions } from '@/lib/place/questions'
import type { QuestionOffer, QuestionStep } from '@/lib/place/questions'
import { buildTeamBank, type TeamNode } from '@/lib/team/bank'
import { buildTeam, TEAM_ORDER, type SpecialistId, type TeamMember, type TeamMemberId } from '@/lib/team/experts'
import type { PlaceCue, PlaceUnderstanding } from '@/types/place'

type AnamClient = {
  streamToVideoElement: (id: string) => Promise<void>
  talk: (content: string) => Promise<void>
  sendUserMessage: (content: string) => void
  interruptPersona: () => void
  stopStreaming: () => Promise<void>
}

/**
 * Account-level refusals (monthly minutes used up, spend cap, no plan). They hold
 * for every persona until the plan changes, so they outlive place changes and
 * stop questions from retrying a session that cannot start. Cleared on reload.
 */
let accountBlock: string | null = null

/** Turn an SDK or network failure into a short, honest line for the panel. */
function describeFailure(error: unknown): { message: string; account: boolean } {
  const code = String((error as { code?: unknown } | null)?.code ?? '')
  const status = Number((error as { statusCode?: unknown } | null)?.statusCode ?? 0)
  if (code.endsWith('USAGE_LIMIT_REACHED')) {
    return { message: 'The avatar is paused: this month’s Anam minutes are used up. Answers still appear here and on the map.', account: true }
  }
  if (code.endsWith('SPEND_CAP_REACHED')) {
    return { message: 'The avatar is paused: the Anam spend cap is reached. Answers still appear here and on the map.', account: true }
  }
  if (code.endsWith('NO_PLAN_FOUND')) {
    return { message: 'The avatar is paused: the Anam account has no active plan. Answers still appear here and on the map.', account: true }
  }
  if (code.endsWith('MAX_CONCURRENT_SESSIONS_REACHED')) {
    return { message: 'Another avatar session is still closing. Try again in a moment.', account: false }
  }
  if (code.endsWith('SERVICE_BUSY') || status === 503) {
    return { message: 'The avatar service is busy. Try again in a moment.', account: false }
  }
  if (code.includes('MICROPHONE') || (error instanceof DOMException && error.name === 'NotAllowedError')) {
    return { message: 'The avatar needs microphone access to start. Answers still appear here and on the map.', account: false }
  }
  return { message: 'The avatar could not connect. Answers still appear here and on the map.', account: false }
}

/** Rough time the avatar spends reading a scripted answer, so its own turn events don't re-cue the map. */
function speakingMs(text: string): number {
  const words = text.split(/\s+/).filter(Boolean).length
  return Math.round((words / 2.6) * 1000) + 1800
}

/**
 * The place expert. The Anam key never enters this file.
 * A session token is minted by the Vite dev server when ANAM_API_KEY is set.
 *
 * Each London authority has its own persona (face, British voice, name). The
 * client sends the place's authority id and the server picks the persona, so a
 * session always belongs to one borough. Any place change already ends the
 * session; when the next one starts it belongs to the new place's borough.
 * Tapped answers are read verbatim with talk(), so the LLM only shapes replies
 * when a resident speaks to the avatar directly.
 *
 * The expert team. The borough persona leads; six simulated specialists
 * (council, safety, getting around, environment, planning, housing) sit in the
 * roster. Only the lead has an Anam session. When the lead hands a question to
 * the team, the specialists' notes play in the panel and the lead reads the
 * composed answer. When a resident asks a specialist directly, the lead is
 * interrupted and a still of the specialist with a simulated speaking state
 * covers the video; the lead's session stays connected underneath, so coming
 * back to the lead is instant and no second session is ever opened.
 */
export function PlaceExpert({
  understanding,
  onCue,
  onToast,
  night = false,
  active = true,
}: {
  understanding: PlaceUnderstanding
  /** Fired for a suggested question, or when the connected avatar begins a spoken turn. */
  onCue?: (cue: PlaceCue) => void
  /** Shows a short message, for the experts' simulated actions. */
  onToast?: (message: string) => void
  /** Night theme, so the docked separator matches the Wards tab. */
  night?: boolean
  /** False while the Wards tab (or another view) hides Overview, so panel speech must stop. */
  active?: boolean
}) {
  const videoId = useId().replace(/:/g, '') + '-place-expert'
  const clientRef = useRef<AnamClient | null>(null)
  const onCueRef = useRef(onCue)
  const lastUser = useRef('')
  const personaTurn = useRef(false)
  /** Answer waiting for the avatar to come live. Latest question wins. */
  const queuedSpeech = useRef<string | null>(null)
  /** Until this time, persona turn events belong to a scripted answer. */
  const scriptedUntil = useRef(0)
  /** Bumped when the place changes, so a late connection for the old place is dropped. */
  const connectGen = useRef(0)
  /** Set after a failed connection, so questions don't keep retrying it. */
  const autoFailed = useRef(false)
  /** The previous session's shutdown, awaited before a new one starts so sessions never overlap. */
  const stopping = useRef<Promise<void>>(Promise.resolve())
  const [configured, setConfigured] = useState<boolean | null>(null)
  const [blocked, setBlocked] = useState<string | null>(accountBlock)
  const [phase, setPhase] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle')
  const [note, setNote] = useState<string | null>(null)
  const [hasFrame, setHasFrame] = useState(false)
  const [path, setPath] = useState<readonly TeamStep[]>([])
  const [asked, setAsked] = useState<ReadonlySet<string>>(() => new Set())
  const [focus, setFocus] = useState<TeamMemberId>('lead')
  /** Playback position in the current handoff. */
  const [stageAt, setStageAt] = useState(0)
  /** The specialist answer being "spoken" (simulated), by step key. */
  const [simSpeaking, setSimSpeaking] = useState<string | null>(null)
  const [play, setPlay] = useState<{
    scriptId: PanelScriptId
    revealed: string[]
    thinking: TeamMemberId | null
    pending: string | null
    stub: TeamMemberId | null
    evidenceId: string | null
  } | null>(null)
  const [speechOn, setSpeechOn] = useState(true)
  const [speechPaused, setSpeechPaused] = useState(false)
  const [speechPrimed, setSpeechPrimed] = useState(false)
  const [uttering, setUttering] = useState<TeamMemberId | null>(null)
  const [speechVoice, setSpeechVoice] = useState<string | null>(null)
  const [voiceMap, setVoiceMap] = useState<Partial<Record<TeamMemberId, string>>>({})
  const focusRef = useRef<TeamMemberId>('lead')
  const playRef = useRef(play)
  const primedRef = useRef(false)
  const speechHandle = useRef<SpeakHandle | null>(null)
  const advanceTimer = useRef<number | null>(null)
  /** Freezes playback at a stage, for review links (?stage=). */
  const holdAt = useRef<number | null>(null)
  const deliveredFor = useRef<string | null>(null)
  const [seenPlace, setSeenPlace] = useState(understanding.place.id)
  const [seenWindow, setSeenWindow] = useState(understanding.windowId)
  if (seenPlace !== understanding.place.id) {
    setSeenPlace(understanding.place.id)
    setSeenWindow(understanding.windowId)
    setNote(null)
    setPhase('idle')
    setHasFrame(false)
    setPath([])
    setAsked(new Set())
    setFocus('lead')
    setStageAt(0)
    setSimSpeaking(null)
    setPlay(null)
  } else if (seenWindow !== understanding.windowId) {
    setSeenWindow(understanding.windowId)
    setPath([])
    setAsked(new Set())
    setStageAt(0)
    setSimSpeaking(null)
    setPlay(null)
  }

  const persona = useMemo(() => personaForBorough(understanding.place.borough), [understanding.place.borough])
  const team = useMemo(() => buildTeam(persona), [persona])
  const bank = useMemo(() => buildTeamBank(understanding, persona, team), [understanding, persona, team])
  const current = path[path.length - 1] ?? null
  const leadSteps = useMemo(() => path.flatMap((s) => (s.kind === 'lead' ? [s.step] : [])), [path])
  const lists = useMemo(() => nextQuestions(understanding, leadSteps), [understanding, leadSteps])
  const roots = useMemo(() => rootQuestions(understanding), [understanding])
  const signature = play
    ? `${understanding.place.id}:${understanding.windowId}:script:${play.scriptId}`
    : `${understanding.place.id}:${understanding.windowId}:${focus}:${path.map((step) => step.key).join('>') || 'start'}`
  const currentNode: TeamNode | null = current?.kind === 'team' ? current.node : null
  const stages = useMemo(() => stagesFor(currentNode), [currentNode])
  const stage = stages[Math.min(stageAt, stages.length - 1)]!
  focusRef.current = focus

  useEffect(() => {
    onCueRef.current = onCue
  }, [onCue])

  useEffect(() => {
    queuedSpeech.current = null
  }, [understanding.windowId])

  useEffect(() => {
    let cancelled = false
    fetch('/api/anam/session')
      .then((response) => response.json())
      .then((body: { configured?: boolean }) => {
        if (!cancelled) setConfigured(Boolean(body.configured))
      })
      .catch(() => {
        if (!cancelled) setConfigured(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    connectGen.current += 1
    queuedSpeech.current = null
    autoFailed.current = false
    const client = clientRef.current
    clientRef.current = null
    if (!client) return
    stopping.current = client.stopStreaming().catch(() => undefined)
  }, [understanding.place.id])

  useEffect(() => {
    return () => {
      connectGen.current += 1
      const client = clientRef.current
      clientRef.current = null
      if (client) void client.stopStreaming().catch(() => undefined)
    }
  }, [])

  const speak = (client: AnamClient, text: string, attempt = 0) => {
    try {
      client.interruptPersona()
    } catch {
      // Nothing was speaking.
    }
    scriptedUntil.current = Date.now() + speakingMs(text)
    client.talk(text).catch(() => {
      if (attempt === 0) {
        window.setTimeout(() => {
          if (clientRef.current === client) speak(client, text, 1)
        }, 700)
        return
      }
      setNote('The avatar could not read that answer aloud. It is shown above.')
    })
  }

  const connect = async () => {
    if (accountBlock) {
      setBlocked(accountBlock)
      queuedSpeech.current = null
      return
    }
    const gen = ++connectGen.current
    const stale = () => gen !== connectGen.current
    setPhase('connecting')
    setNote(null)
    let started: AnamClient | null = null
    try {
      // Let the previous borough's session close first, so two never run at once.
      await stopping.current
      if (stale()) return
      const response = await fetch('/api/anam/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ systemPrompt: understanding.systemPrompt, authorityId: persona.authorityId }),
      })
      const body = (await response.json()) as { sessionToken?: string; error?: string; configured?: boolean }
      if (stale()) return
      if (!response.ok || !body.sessionToken) {
        autoFailed.current = true
        queuedSpeech.current = null
        setConfigured(body.configured ?? false)
        setPhase('idle')
        setNote(body.error ?? 'Avatar connects when configured')
        return
      }
      const sdk = await import('@anam-ai/js-sdk')
      if (stale()) return
      const client = sdk.createClient(body.sessionToken)
      started = client
      client.addListener(sdk.AnamEvent.CONNECTION_CLOSED, (reason: unknown, details?: unknown) => {
        // The engine ended the session (plan length limit, network, or minutes running out).
        if (clientRef.current !== (client as AnamClient)) return
        console.warn('[PlaceExpert] avatar session closed', reason, typeof details === 'string' ? details.slice(0, 200) : '')
        clientRef.current = null
        setPhase('idle')
        setHasFrame(false)
        setNote('The avatar session ended. Ask another question or tap the portrait to start again.')
      })
      client.addListener(sdk.AnamEvent.MESSAGE_HISTORY_UPDATED, (payload: unknown) => {
        personaTurn.current = false
        if (!Array.isArray(payload)) return
        const last = [...payload].reverse().find((item) => {
          return Boolean(item && typeof item === 'object' && (item as { role?: string }).role === 'user')
        }) as { content?: string } | undefined
        if (last?.content) lastUser.current = last.content
      })
      client.addListener(sdk.AnamEvent.MESSAGE_STREAM_EVENT_RECEIVED, (payload: unknown) => {
        const event = payload as { role?: string; content?: string } | null
        if (event?.role !== 'persona' || personaTurn.current) return
        personaTurn.current = true
        // A scripted answer already cued the map when its question was tapped.
        if (Date.now() < scriptedUntil.current) return
        onCueRef.current?.({ text: lastUser.current || event.content || understanding.greeting })
      })
      clientRef.current = client
      await client.streamToVideoElement(videoId)
      if (stale() || clientRef.current !== (client as AnamClient)) {
        stopping.current = client.stopStreaming().catch(() => undefined)
        return
      }
      setPhase('live')
      const queued = queuedSpeech.current
      queuedSpeech.current = null
      // A specialist has the floor: stay connected and quiet until the lead is asked again.
      if (focusRef.current !== 'lead') return
      speak(client, queued ?? understanding.greeting)
    } catch (error) {
      // Close anything half-open so a failed start never holds the account's only session slot.
      if (started) stopping.current = started.stopStreaming().catch(() => undefined)
      const failure = describeFailure(error)
      console.warn(
        '[PlaceExpert] avatar connection failed',
        String((error as { code?: unknown } | null)?.code ?? ''),
        error instanceof Error ? error.message : String(error),
      )
      if (failure.account) {
        accountBlock = failure.message
        setBlocked(failure.message)
      }
      if (stale()) return
      autoFailed.current = true
      queuedSpeech.current = null
      clientRef.current = null
      setPhase('error')
      setNote(failure.account ? null : failure.message)
    }
  }

  /** Read the answer aloud, waking the avatar first if it isn't live. */
  const deliver = (answer: string) => {
    // The scripted panel uses the Web Speech API, never Anam, and the two must not overlap.
    if (playRef.current) return
    const client = clientRef.current
    if (phase === 'live' && client) {
      speak(client, answer)
      return
    }
    if (phase === 'connecting') {
      queuedSpeech.current = answer
      return
    }
    if (configured === false || autoFailed.current || accountBlock) return
    queuedSpeech.current = answer
    void connect()
  }

  /** Stop the lead mid-sentence without ending the session. */
  const hush = () => {
    queuedSpeech.current = null
    const client = clientRef.current
    if (phase === 'live' && client) {
      try {
        client.interruptPersona()
      } catch {
        // Nothing was speaking.
      }
    }
  }

  const record = (key: string) => setAsked((prev) => new Set(prev).add(key))

  /** Show a step's answer now, cue the map and have the avatar (or a specialist) answer. */
  const present = (step: TeamStep, nextPath: readonly TeamStep[], replay = true) => {
    setPath(nextPath)
    record(step.key)
    const owner = ownerOf(step)
    setFocus(owner)
    if (step.kind === 'lead') {
      setSimSpeaking(null)
      lastUser.current = step.step.label
      onCueRef.current?.(cueForStep(step.step, understanding))
      deliver(step.step.answer)
      return
    }
    const node = step.node
    if (node.cue) onCueRef.current?.(node.cue)
    const playback = replay && Boolean(node.parts?.length)
    setStageAt(playback ? 0 : stagesFor(node).length - 1)
    deliveredFor.current = playback ? null : step.key
    if (owner === 'lead') {
      setSimSpeaking(null)
      lastUser.current = node.label
      // The lead reads the composed answer once the team has replied.
      if (playback) hush()
      else deliver(node.answer)
      return
    }
    // A specialist answers. They have no live avatar, so the lead goes quiet.
    hush()
    setSimSpeaking(step.key)
  }

  const askLead = (offer: QuestionOffer, base: readonly TeamStep[]) => {
    const step = askQuestion(understanding, offer)
    present({ kind: 'lead', key: step.key, step }, [...base, { kind: 'lead', key: step.key, step }])
  }

  const askTeam = (id: string, base: readonly TeamStep[]) => {
    const node = bank.nodes.get(id)
    if (!node) return
    const step: TeamStep = { kind: 'team', key: node.id, node }
    present(step, [...base, step])
  }

  /** Back to the opening greeting. Drops any answer still waiting for the avatar. */
  const restart = () => {
    setPath([])
    setFocus('lead')
    setSimSpeaking(null)
    setPlay(null)
    setSpeechPaused(false)
    setUttering(null)
    setSpeechVoice(null)
    speechHandle.current?.cancel()
    speechHandle.current = null
    hush()
  }

  const pick = (id: TeamMemberId) => {
    if (id === focus) return
    setFocus(id)
    if (id !== 'lead') {
      setSimSpeaking(null)
      hush()
    }
  }

  const act = (id: TeamMemberId) => {
    const m = team[id]
    onToast?.(`Simulated: ${m.action.label} would ${m.action.hint}.`)
  }

  // Handoff playback. At the last stage the lead reads the composed answer.
  useEffect(() => {
    if (!currentNode || !current) return
    const last = stages.length - 1
    if (stageAt >= last) {
      if (deliveredFor.current === current.key) return
      deliveredFor.current = current.key
      if (currentNode.to === 'lead' && focusRef.current === 'lead') deliver(currentNode.answer)
      return
    }
    if (holdAt.current !== null && stageAt >= holdAt.current) return
    const timer = window.setTimeout(() => setStageAt((i) => i + 1), stageMs(stages[stageAt]!, currentNode))
    return () => window.clearTimeout(timer)
    // deliver reads the latest phase each render; the stage is what drives this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentNode, current, stageAt, stages])

  // A specialist's simulated speaking state lasts about as long as reading the answer.
  useEffect(() => {
    if (!simSpeaking || currentNode?.to === 'lead' || !currentNode || holdAt.current !== null) return
    const timer = window.setTimeout(() => setSimSpeaking(null), simulatedMs(currentNode.answer))
    return () => window.clearTimeout(timer)
  }, [simSpeaking, currentNode])


  const broadGreen = isBroadGreenWard(understanding)
  const panelCtx = useMemo(() => scriptContext(understanding, team), [understanding, team])
  const panelScripts = useMemo(() => (broadGreen ? buildBroadGreenScripts(panelCtx) : []), [broadGreen, panelCtx])
  const activeScript = play ? buildBroadGreenScript(play.scriptId, panelCtx) : null

  const leadGender: VoiceGender = persona.voice.gender === 'male' ? 'male' : 'female'
  playRef.current = play

  const clearAdvance = () => {
    if (advanceTimer.current !== null) {
      window.clearTimeout(advanceTimer.current)
      advanceTimer.current = null
    }
  }

  const stopPanelSpeech = () => {
    clearAdvance()
    speechHandle.current?.cancel()
    speechHandle.current = null
    setUttering(null)
  }

  const primeFromGesture = () => {
    primeSpeech()
    primedRef.current = true
    setSpeechPrimed(true)
  }

  const startScript = (id: PanelScriptId, fromGesture = true) => {
    const script = buildBroadGreenScript(id, panelCtx)
    const first = script.turns.find((turn) => turn.id === script.start) ?? script.turns[0]
    if (!first) return
    hush()
    stopPanelSpeech()
    if (fromGesture) primeFromGesture()
    setSpeechPaused(false)
    setSimSpeaking(null)
    setFocus('lead')
    setPlay({ scriptId: id, revealed: [], thinking: first.speaker, pending: first.id, stub: null, evidenceId: null })
    const step: QuestionStep = {
      key: scriptQuestionKey(id),
      id: scriptQuestionKey(id),
      focus: null,
      intent: 'about',
      label: script.label,
      crumb: script.crumb,
      answer: '',
    }
    setPath([{ kind: 'lead', key: step.key, step }])
    record(step.key)
  }

  const queueTurn = (id: string) => {
    const turn = activeScript?.turns.find((item) => item.id === id)
    if (!turn) return
    setFocus(turn.speaker)
    setPlay((current) =>
      current ? { ...current, thinking: turn.speaker, pending: turn.id, stub: null, evidenceId: null } : current,
    )
  }

  // Reveal the pending turn after a short thinking cue.
  useEffect(() => {
    if (!play?.thinking || !play.pending) return
    const pending = play.pending
    const timer = window.setTimeout(() => {
      setPlay((current) => {
        if (!current || current.pending !== pending) return current
        return {
          ...current,
          thinking: null,
          pending: null,
          revealed: current.revealed.includes(pending) ? current.revealed : [...current.revealed, pending],
        }
      })
    }, Math.max(40, motionDuration(900)))
    return () => window.clearTimeout(timer)
  }, [play?.thinking, play?.pending])

  const advanceAfter = (lastId: string, scriptId: PanelScriptId, delay: number) => {
    clearAdvance()
    const script = buildBroadGreenScript(scriptId, panelCtx)
    const last = script.turns.find((turn) => turn.id === lastId)
    if (!last?.next || last.clarify || last.takeaway) return
    const next = script.turns.find((turn) => turn.id === last.next)
    if (!next) return
    advanceTimer.current = window.setTimeout(() => {
      advanceTimer.current = null
      setFocus(next.speaker)
      setPlay((current) =>
        current && current.revealed[current.revealed.length - 1] === lastId && !current.thinking
          ? { ...current, thinking: next.speaker, pending: next.id, evidenceId: null }
          : current,
      )
    }, delay)
  }

  const speechKey = play
    ? `${play.scriptId}:${play.revealed[play.revealed.length - 1] ?? ''}:${play.thinking ?? ''}:${play.pending ?? ''}:${play.stub ?? ''}`
    : ''

  // Speak the revealed turn, then wait for onend (plus a short gap) before the next thinking cue.
  useEffect(() => {
    if (!play || play.thinking || play.stub || speechPaused || !active) return
    const script = buildBroadGreenScript(play.scriptId, panelCtx)
    const lastId = play.revealed[play.revealed.length - 1]
    if (!lastId) return
    const last = script.turns.find((turn) => turn.id === lastId)
    if (!last) return
    const gap = Math.max(0, motionDuration(400))
    const mutedDelay = Math.max(40, motionDuration(1600))
    const scriptId = play.scriptId

    // Speak only after a user gesture and when speech is on. Otherwise keep the
    // conversation moving on a timer, including the Safari "not yet primed" case
    // and engines with no speechSynthesis, so a silent playthrough still works.
    if (!speechOn || !primedRef.current || !isSpeechAvailable()) {
      if (last.next && !last.clarify && !last.takeaway) {
        advanceAfter(lastId, scriptId, mutedDelay)
        return () => clearAdvance()
      }
      return
    }

    const handle = speakTurn({
      text: spokenLinesForTurn(last),
      expert: last.speaker,
      leadGender,
      onStart: (resolved) => {
        setUttering(last.speaker)
        setSpeechVoice(resolved.voiceName)
      },
      onEnd: () => {
        setUttering(null)
        advanceAfter(lastId, scriptId, gap)
      },
    })
    speechHandle.current = handle
    return () => {
      handle.cancel()
      if (speechHandle.current === handle) speechHandle.current = null
      clearAdvance()
    }
    // speechKey captures the turn identity; evidence-chip taps must not cancel speech.
    // speechPrimed is included so "Tap to listen" can start the current turn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speechKey, panelCtx, speechOn, speechPaused, speechPrimed, active, leadGender])

  useEffect(() => {
    if (!play || play.thinking) return
    const script = buildBroadGreenScript(play.scriptId, panelCtx)
    const lastId = play.revealed[play.revealed.length - 1]
    const last = script.turns.find((turn) => turn.id === lastId)
    if (last?.cue) onCueRef.current?.({ text: last.cue.text, streets: last.cue.streets, points: last.cue.points, ids: last.cue.ids })
  }, [play, panelCtx])

  // Stop browser speech when leaving the panel, changing place, or unmounting.
  useEffect(() => {
    if (play && active) return
    stopPanelSpeech()
    if (!active) setSpeechPaused(true)
    if (!play) {
      setUttering(null)
      setSpeechVoice(null)
    }
  }, [play, active])

  useEffect(() => () => {
    stopPanelSpeech()
    cancelSpeech()
  }, [])

  useEffect(() => {
    if (!isSpeechAvailable()) return
    const apply = (voices: SpeechSynthesisVoice[]) => {
      const next: Partial<Record<TeamMemberId, string>> = {}
      for (const id of TEAM_ORDER) {
        const resolved = resolveVoice(id, leadGender, voices)
        if (resolved.voiceName) next[id] = resolved.voiceName
      }
      setVoiceMap(next)
    }
    apply(window.speechSynthesis.getVoices())
    const onChange = () => apply(window.speechSynthesis.getVoices())
    window.speechSynthesis.addEventListener('voiceschanged', onChange)
    void waitForVoices().then(apply)
    return () => window.speechSynthesis.removeEventListener('voiceschanged', onChange)
  }, [leadGender])

  useEffect(() => {
    const record = window as Window & { __panelSpeech?: unknown; __panelVoiceMap?: unknown }
    record.__panelVoiceMap = voiceMap
    record.__panelSpeech = {
      muted: !speechOn,
      paused: speechPaused,
      primed: primedRef.current,
      uttering,
      voice: speechVoice,
      available: isSpeechAvailable(),
    }
  }, [speechOn, speechPaused, uttering, speechVoice, voiceMap, play])

  // Review links: ?expert=<id>, ?team=<question id>, &stage=<n> freezes a handoff.
  const linked = useRef(false)
  useEffect(() => {
    if (linked.current) return
    const params = new URLSearchParams(window.location.search)
    // With ?issue= too, wait for the street report so the place change doesn't clear the link.
    if (params.has('issue') && understanding.place.kind !== 'street') return
    if (params.has('q') && understanding.place.origin !== 'search') return
    if (params.has('script') && !isBroadGreenWard(understanding)) return
    linked.current = true
    const stageParam = params.get('stage')
    if (stageParam !== null && Number.isFinite(Number(stageParam))) holdAt.current = Number(stageParam)
    const id = params.get('team')
    if (id && bank.nodes.has(id)) {
      askTeam(id, [])
      return
    }
    const expert = params.get('expert') as TeamMemberId | null
    if (expert && expert in team) setFocus(expert)
    const scriptParam = params.get('script')
    if (scriptParam && isBroadGreenWard(understanding) && (PANEL_SCRIPT_IDS as readonly string[]).includes(scriptParam)) {
      startScript(scriptParam as PanelScriptId, false)
      return
    }
    // Runs once, for the first matching place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [understanding.place.id])

  const tileFor = (id: string, base: readonly TeamStep[]): Tile | null => {
    const node = bank.nodes.get(id)
    if (!node) return null
    const faces: TeamMemberId[] = node.to === 'lead' && node.parts?.length ? ['lead', ...node.parts.map((p) => p.expert)] : [node.to]
    return { key: node.id, label: node.label, asked: asked.has(node.id), faces, run: () => askTeam(node.id, base) }
  }
  const leadTile = (o: QuestionOffer, run: () => void): Tile => ({ key: o.key, label: o.label, asked: asked.has(o.key), faces: ['lead'], run })
  const teamTiles = (ids: readonly string[], base: readonly TeamStep[]) => ids.flatMap((id) => tileFor(id, base) ?? [])

  const depth = path.length
  const owner = current ? ownerOf(current) : null
  const inThread = current !== null && owner === focus && !play
  const groups: TileGroup[] = []
  const branch: BranchLink[] = []
  const lead = team.lead.firstName
  if (play) {
    // Next steps live in the conversation takeaway; keep the path clear.
  } else if (broadGreen && focus === 'lead' && depth === 0) {
    groups.push({
      title: 'Begin with',
      tiles: panelScripts.map((script) => ({
        key: scriptQuestionKey(script.id),
        label: script.label,
        asked: asked.has(scriptQuestionKey(script.id)),
        faces: script.faces,
        run: () => startScript(script.id),
      })),
    })
    groups.push({ title: `Or ask ${lead}`, tiles: roots.map((o) => leadTile(o, () => askLead(o, path))) })
    groups.push({ title: `${lead} asks the team`, tiles: teamTiles(bank.cross, path) })
  } else if (focus === 'lead') {
    if (inThread && current?.kind === 'lead') {
      groups.push({ title: lists.deeper.length ? 'Continue this path' : 'This path ends here', tiles: lists.deeper.map((o) => leadTile(o, () => askLead(o, path))) })
      const cross = bank.cross.filter((id) => !asked.has(id)).slice(0, 2)
      if (cross.length) groups.push({ title: `${lead} asks the team`, tiles: teamTiles(cross, path) })
      for (const o of lists.related) branch.push({ key: o.key, crumb: o.crumb, label: o.label, run: () => askLead(o, path.slice(0, -1)) })
    } else if (inThread && currentNode) {
      groups.push({ title: currentNode.next.length ? 'Continue this path' : 'This path ends here', tiles: teamTiles(currentNode.next, path) })
      for (const id of bank.cross) {
        const n = bank.nodes.get(id)
        if (n && id !== currentNode.id) branch.push({ key: id, crumb: n.crumb, label: n.label, run: () => askTeam(id, path.slice(0, -1)) })
      }
    } else {
      groups.push({ title: depth === 0 ? 'Begin with' : `Ask ${lead}`, tiles: roots.map((o) => leadTile(o, () => askLead(o, path))) })
      groups.push({ title: `${lead} asks the team`, tiles: teamTiles(bank.cross, path) })
    }
  } else {
    const spec = focus as SpecialistId
    const name = team[spec].firstName
    if (inThread && currentNode) {
      groups.push({ title: currentNode.next.length ? `Continue with ${name}` : 'This path ends here', tiles: teamTiles(currentNode.next, path) })
      for (const id of bank.roots[spec]) {
        const n = bank.nodes.get(id)
        if (n && id !== currentNode.id) branch.push({ key: id, crumb: n.crumb, label: n.label, run: () => askTeam(id, path.slice(0, -1)) })
      }
    } else {
      groups.push({ title: `Ask ${name}`, tiles: teamTiles(bank.roots[spec], path) })
    }
  }

  const tree: TeamPathModel = {
    team,
    placeName: understanding.place.name,
    rootLabel: understanding.place.address ?? understanding.place.name,
    path,
    focus,
    stage: currentNode && inThread ? stage : { kind: 'done' },
    groups,
    branch,
    greeting: understanding.greeting,
    intro: focus !== 'lead' && !inThread && !play ? { id: focus, text: bank.greetings[focus] } : null,
    sig: signature,
    to: (n) => {
      if (n <= 0) return restart()
      const kept = path.slice(0, n)
      const step = kept[kept.length - 1]
      if (step) present(step, kept, false)
    },
    pick,
  }

  const consulted = useMemo(() => {
    const set = new Set<SpecialistId>()
    for (const s of path) {
      if (s.kind !== 'team') continue
      if (s.node.to !== 'lead') set.add(s.node.to)
      for (const p of s.node.parts ?? []) set.add(p.expert)
    }
    if (play && activeScript) {
      for (const id of play.revealed) {
        const turn = activeScript.turns.find((item) => item.id === id)
        if (turn && turn.speaker !== 'lead') set.add(turn.speaker as SpecialistId)
      }
    }
    return set
  }, [path, play, activeScript])

  const lastPlayTurn = play && activeScript ? activeScript.turns.find((item) => item.id === play.revealed[play.revealed.length - 1]) : null
  const playSpeaker = play ? (play.thinking ?? play.stub ?? lastPlayTurn?.speaker ?? 'lead') : null

  const conversation: PanelConversationModel | null =
    play && activeScript
      ? {
          script: activeScript,
          team,
          placeName: understanding.place.name,
          revealed: play.revealed,
          thinking: play.thinking,
          stub: play.stub,
          evidenceId: play.evidenceId,
          onEvidence: (id) => setPlay((current) => (current ? { ...current, evidenceId: id } : current)),
          onClarify: (go) => {
            primeFromGesture()
            setSpeechPaused(false)
            queueTurn(go)
          },
          onNext: (chip: NextChip) => {
            primeFromGesture()
            setSpeechPaused(false)
            if (chip.go) queueTurn(chip.go)
            else if (chip.script) startScript(chip.script, true)
            else if (chip.ask) {
              stopPanelSpeech()
              setFocus(chip.ask)
              setPlay((current) => (current ? { ...current, stub: chip.ask ?? null, evidenceId: null } : current))
            }
          },
          onAsk: (id) => {
            setFocus(id)
            setPlay((current) => (current ? { ...current, stub: id, evidenceId: null } : current))
          },
          onCloseStub: () => setPlay((current) => (current ? { ...current, stub: null } : current)),
          speech: {
            on: speechOn,
            paused: speechPaused,
            primed: speechPrimed,
            playing: Boolean(uttering),
            expert: uttering,
            voiceName: speechVoice,
            available: isSpeechAvailable(),
            onMute: () => {
              setSpeechOn(false)
              speechHandle.current?.cancel()
              speechHandle.current = null
              setUttering(null)
            },
            onUnmute: () => {
              primeFromGesture()
              setSpeechOn(true)
              setSpeechPaused(false)
            },
            onStop: () => {
              stopPanelSpeech()
              setSpeechPaused(true)
            },
            onListen: () => {
              primeFromGesture()
              setSpeechOn(true)
              setSpeechPaused(false)
            },
            onSkip: () => {
              primeFromGesture()
              setSpeechPaused(false)
              stopPanelSpeech()
              if (!play || !activeScript) return
              if (play.thinking && play.pending) {
                const pending = play.pending
                setPlay((current) =>
                  current && current.pending === pending
                    ? {
                        ...current,
                        thinking: null,
                        pending: null,
                        revealed: current.revealed.includes(pending) ? current.revealed : [...current.revealed, pending],
                      }
                    : current,
                )
                return
              }
              const lastId = play.revealed[play.revealed.length - 1]
              if (!lastId) return
              const last = activeScript.turns.find((turn) => turn.id === lastId)
              if (!last?.next || last.clarify || last.takeaway) return
              const next = activeScript.turns.find((turn) => turn.id === last.next)
              if (!next) return
              setFocus(next.speaker)
              setPlay((current) =>
                current && current.revealed[current.revealed.length - 1] === lastId
                  ? { ...current, thinking: next.speaker, pending: next.id, evidenceId: null }
                  : current,
              )
            },
          },
        }
      : null

  // Who has the floor in the dark area. Null means the lead's own video or portrait.
  let floor: { speaker: TeamMemberId; mode: StageMode; handoffTo: SpecialistId | null } | null = null
  if (play && playSpeaker) {
    const mode: StageMode = play.thinking ? 'thinking' : uttering ? 'speaking' : play.stub ? 'idle' : 'idle'
    floor = {
      speaker: playSpeaker,
      mode,
      handoffTo: play.thinking && playSpeaker !== 'lead' ? (playSpeaker as SpecialistId) : null,
    }
  } else if (focus !== 'lead') {
    floor = { speaker: focus, mode: inThread && simSpeaking === current?.key ? 'speaking' : 'idle', handoffTo: null }
  } else if (inThread && currentNode?.parts?.length && stage.kind !== 'done') {
    const parts = currentNode.parts
    if (stage.kind === 'ask') floor = { speaker: 'lead', mode: 'handoff', handoffTo: parts[stage.i]!.expert }
    else if (stage.kind === 'part') floor = { speaker: parts[stage.i]!.expert, mode: 'speaking', handoffTo: null }
    else floor = { speaker: 'lead', mode: 'thinking', handoffTo: null }
  }

  const live = phase === 'live'
  const connecting = phase === 'connecting'
  const status = play
    ? 'A simulated panel conversation for Broad Green. Figures come from the seeded map and are labelled simulated. No live feeds are fetched.'
    : focus !== 'lead'
    ? `${team[focus].firstName} is simulated: scripted answers, no live avatar.${live ? ` ${lead}’s session stays connected and quiet.` : ''}`
    : live
    ? 'Live. Answers are read from the simulated understanding.'
    : connecting
      ? current
        ? 'Waking the avatar. It will read this answer as soon as it is live.'
        : 'Connecting the avatar…'
      : blocked
        ? blocked
        : configured && !autoFailed.current
        ? 'A simulated understanding. Ask a question and the avatar joins to answer.'
        : 'A simulated understanding. The avatar connects when configured.'

  const pathScrollRef = useRef<HTMLDivElement>(null)
  const scrolled = useScrolled(pathScrollRef, true)

  return (
    <TeamContext.Provider value={{ team, act }}>
      <section aria-label="Place expert" className="flex min-h-0 flex-1 flex-col">
        <StickDock scrolled={scrolled} night={night} className="px-4 pt-3" data-overview-tools>
          <div className="flex flex-col gap-2">
        <div className={`relative ${STAGE_H} w-full shrink-0 overflow-hidden rounded-[8px] bg-[#14171d]`}>
          <video id={videoId} className="size-full object-cover" autoPlay playsInline onPlaying={() => setHasFrame(true)} />
          {!live && !hasFrame && (
            <div className="absolute inset-0">
              <ExpertPortrait
                persona={persona}
                member={team.lead}
                placeName={understanding.place.name}
                canConnect={Boolean(configured)}
                blocked={Boolean(blocked)}
                connecting={connecting}
                onConnect={() => {
                  stopPanelSpeech()
                  setSpeechPaused(true)
                  void connect()
                }}
              />
            </div>
          )}
          {(live || hasFrame) && !floor && (
            <div className="pointer-events-none absolute bottom-2 left-2 flex h-[22px] items-center gap-1.5 rounded-full bg-[#14171d]/55 pr-2.5 pl-1 backdrop-blur-md">
              <img src={personaPortrait(persona)} alt="" className="block size-4 shrink-0 overflow-hidden rounded-full object-cover object-[50%_28%]" />
              <span className="text-[11px] font-medium text-[#f0ebe3]/85">{personaLabel(persona)}</span>
            </div>
          )}
          {floor && (
            <SpecialistStage speaker={floor.speaker} mode={floor.mode} handoffTo={floor.handoffTo} placeName={understanding.place.name} leadHeld={live} />
          )}
        </div>

        <TeamRoster
          focus={playSpeaker ?? focus}
          consulted={consulted}
          speaking={play ? uttering : floor?.mode === 'speaking' ? floor.speaker : null}
          listening={Boolean(play)}
          onPick={
            play
              ? (id) => {
                  setFocus(id)
                  setPlay((current) => (current ? { ...current, stub: id, evidenceId: null } : current))
                }
              : pick
          }
        />
          </div>
        </StickDock>

        <TeamPathCard
          t={tree}
          conversation={conversation}
          className="min-h-[12rem] px-4 pt-3 pb-4"
          rootRef={pathScrollRef}
          overviewScroll
          footer={
            <>
              <p className="text-xs leading-relaxed text-mist">{status}</p>
              {note && <p className="mt-0.5 text-xs leading-relaxed text-mist">{note}</p>}
            </>
          }
        />
      </section>
    </TeamContext.Provider>
  )
}

/** The lead before the video is live (idle, connecting, paused), in the shared stage layout. */
function ExpertPortrait({
  persona,
  member,
  placeName,
  canConnect,
  blocked,
  connecting,
  onConnect,
}: {
  persona: AuthorityPersona
  member: TeamMember
  placeName: string
  canConnect: boolean
  blocked: boolean
  connecting: boolean
  onConnect: () => void
}) {
  const label = personaLabel(persona)
  const face = (
    <img src={personaPortrait(persona)} alt="" draggable={false} className="block size-16 shrink-0 rounded-full object-cover object-[50%_28%]" />
  )
  const status = blocked ? 'Avatar paused · plan limit reached' : connecting ? 'Connecting…' : canConnect ? 'Tap to talk' : 'Avatar connects when configured'
  return (
    <StageFrame
      portrait={
        canConnect ? (
          <button
            type="button"
            onClick={onConnect}
            disabled={connecting || blocked}
            aria-label={blocked ? `${label} is paused: plan limit reached` : connecting ? `Connecting to ${label}` : `Talk to ${label}`}
            className="group relative grid size-[70px] place-items-center rounded-full shadow-[0_0_30px_6px_rgba(255,244,228,0.08)] transition-transform duration-300 hover:scale-105 active:scale-95 disabled:cursor-progress"
          >
            {!connecting && !blocked && <span className="absolute inset-0 rounded-full border border-[#f0ebe3]/25 motion-safe:animate-ping [animation-duration:2.4s]" />}
            <StagePortrait>{face}</StagePortrait>
            {connecting && (
              <span className="absolute inset-0 grid place-items-center rounded-full bg-[#14171d]/45">
                <span className="size-5 rounded-full border-2 border-[#f0ebe3]/30 border-t-[#f0ebe3] motion-safe:animate-spin" />
              </span>
            )}
          </button>
        ) : (
          <span className="opacity-80">
            <StagePortrait>{face}</StagePortrait>
          </span>
        )
      }
      name={persona.firstName}
      role={member.stageRole}
      place={`for ${placeName}`}
      knows={member.knows}
      status={status}
      statusIcon={
        <span className={blocked ? 'size-1.5 rounded-full bg-[#e0a96f]' : connecting ? 'tm-dot size-1.5 rounded-full bg-[#f0ebe3]/80' : 'size-1.5 rounded-full bg-[#f0ebe3]/40'} />
      }
    />
  )
}
