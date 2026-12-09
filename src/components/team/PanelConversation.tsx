import type { EvidenceChip, NextChip, PanelScript, ScriptInsight, ScriptTurn } from '@/lib/experts/scripts/types'
import type { Team, TeamMemberId } from '@/lib/team/experts'
import { memberTitle } from '@/lib/team/experts'
import { cn } from '@/lib/utils'
import { Face, TypingDots } from './TeamUI'

/**
 * A playable, scripted panel conversation: one turn at a time, with a thinking
 * cue, evidence chips, an optional clarifying branch, and a two-line takeaway.
 */
export interface PanelSpeechControls {
  on: boolean
  paused: boolean
  primed: boolean
  playing: boolean
  expert: TeamMemberId | null
  voiceName: string | null
  available: boolean
  onMute: () => void
  onUnmute: () => void
  onSkip: () => void
  onStop: () => void
  onListen: () => void
}

export interface PanelConversationModel {
  script: PanelScript
  team: Team
  placeName: string
  revealed: readonly string[]
  thinking: TeamMemberId | null
  stub: TeamMemberId | null
  evidenceId: string | null
  onEvidence: (id: string | null) => void
  onClarify: (go: string) => void
  onNext: (chip: NextChip) => void
  onAsk: (id: TeamMemberId) => void
  onCloseStub: () => void
  speech?: PanelSpeechControls
}

export function PanelConversation({ play }: { play: PanelConversationModel }) {
  const { script, team, placeName, revealed, thinking, stub, evidenceId, speech } = play
  const byId = new Map(script.turns.map((turn) => [turn.id, turn]))
  const turns = revealed.flatMap((id) => (byId.get(id) ? [byId.get(id)!] : []))
  const last = turns[turns.length - 1]
  const thinker = thinking ? team[thinking] : null
  const asked = last && !thinking ? directAsks(last) : []
  const speechState = !speech ? 'off' : speech.paused ? 'stopped' : speech.on ? 'on' : 'muted'

  return (
    <div
      className="mt-2 flex flex-col gap-3"
      data-panel-script={script.id}
      data-panel-ready={thinking ? 'thinking' : last?.clarify ? 'clarify' : last?.takeaway ? 'takeaway' : 'talking'}
      data-panel-speech={speechState}
      data-speech-playing={speech?.playing ? 'true' : 'false'}
      data-speech-expert={speech?.expert ?? undefined}
      data-speech-voice={speech?.voiceName ?? undefined}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-medium tracking-[0.16em] text-mist uppercase">Simulated panel · Broad Green</p>
        {speech && <SpeechBar speech={speech} />}
      </div>
      <ol className="flex flex-col gap-3" aria-live="polite" aria-relevant="additions">
        {turns.map((turn) => (
          <TurnBlock
            key={turn.id}
            turn={turn}
            team={team}
            placeName={placeName}
            evidenceId={evidenceId}
            onEvidence={play.onEvidence}
            onClarify={thinking ? undefined : play.onClarify}
            onNext={thinking ? undefined : play.onNext}
          />
        ))}
      </ol>
      {thinker && (
        <p className="ql-fade text-sm text-mist" data-panel-thinking={thinking}>
          {thinker.firstName} is thinking <TypingDots />
        </p>
      )}
      {stub && <AskStub memberId={stub} team={team} placeName={placeName} onClose={play.onCloseStub} />}
      {!thinking && !stub && asked.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span className="text-mist">Ask directly:</span>
          {asked.map((id) => (
            <button
              key={id}
              type="button"
              data-ask-direct={id}
              onClick={() => play.onAsk(id)}
              className="text-sea hover:underline"
            >
              Ask {team[id].firstName} directly
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function SpeechBar({ speech }: { speech: PanelSpeechControls }) {
  const listen = speech.available && speech.on && !speech.primed
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5" data-speech-controls>
      {listen && (
        <button
          type="button"
          data-panel-listen
          onClick={speech.onListen}
          className="rounded-full border border-line bg-paper px-2 py-0.5 text-[11px] text-ink hover:border-ink/20 hover:bg-elevated"
        >
          Tap to listen
        </button>
      )}
      <button
        type="button"
        data-panel-mute
        aria-pressed={!speech.on}
        aria-label={speech.on ? 'Mute speech' : 'Unmute speech'}
        onClick={speech.on ? speech.onMute : speech.onUnmute}
        className="rounded-full border border-line bg-paper px-2 py-0.5 text-[11px] text-ink hover:border-ink/20 hover:bg-elevated"
      >
        {speech.on ? 'Mute' : 'Unmute'}
      </button>
      <button
        type="button"
        data-panel-skip
        aria-label="Skip to the next turn"
        onClick={speech.onSkip}
        className="rounded-full border border-line bg-paper px-2 py-0.5 text-[11px] text-ink hover:border-ink/20 hover:bg-elevated"
      >
        Skip
      </button>
      <button
        type="button"
        data-panel-stop
        aria-label="Stop speech"
        onClick={speech.onStop}
        className="rounded-full border border-line bg-paper px-2 py-0.5 text-[11px] text-ink hover:border-ink/20 hover:bg-elevated"
      >
        Stop
      </button>
    </div>
  )
}

function TurnBlock({
  turn,
  team,
  placeName,
  evidenceId,
  onEvidence,
  onClarify,
  onNext,
}: {
  turn: ScriptTurn
  team: Team
  placeName: string
  evidenceId: string | null
  onEvidence: (id: string | null) => void
  onClarify?: (go: string) => void
  onNext?: (chip: NextChip) => void
}) {
  const speaker = team[turn.speaker]
  const lead = team.lead
  return (
    <li
      className="ql-fade flex items-start gap-2.5"
      data-panel-turn={turn.id}
      data-speaker={turn.speaker}
      data-handoff={turn.handoff ? 'true' : 'false'}
    >
      <span className="mt-0.5 shrink-0" title={`${speaker.firstName} · ${memberTitle(speaker, placeName)}`}>
        <Face id={turn.speaker} size={22} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-medium tracking-[0.16em] uppercase" style={{ color: turn.speaker === 'lead' ? 'var(--color-mist)' : speaker.color }}>
          {speaker.firstName} · {speaker.stageRole}
        </p>
        {turn.handoff && (
          <p className="mt-0.5 text-xs leading-snug text-mist" data-handoff-reason={turn.handoff.reason}>
            {lead.firstName} to {speaker.firstName}: {turn.handoff.reason}
          </p>
        )}
        <p className="mt-1 text-[15px] leading-relaxed text-ink">{turn.text}</p>
        {turn.insights?.map((insight) => (
          <Insight key={insight.hook} insight={insight} />
        ))}
        {turn.evidence && turn.evidence.length > 0 && (
          <div className="mt-2 flex flex-col gap-1.5">
            <div className="flex flex-wrap gap-1.5">
              {turn.evidence.map((chip) => (
                <EvidenceButton
                  key={chip.id}
                  chip={chip}
                  open={evidenceId === chip.id}
                  onToggle={() => onEvidence(evidenceId === chip.id ? null : chip.id)}
                />
              ))}
            </div>
            {turn.evidence.map((chip) =>
              evidenceId === chip.id ? (
                <p key={`${chip.id}-detail`} className="ql-fade text-xs leading-relaxed text-mist" data-evidence-detail={chip.id}>
                  {chip.detail}
                </p>
              ) : null,
            )}
          </div>
        )}
        {turn.clarify && (
          <div className="mt-2.5" data-clarify>
            <p className="text-[11px] font-medium tracking-[0.16em] text-mist uppercase">{turn.clarify.prompt}</p>
            <div className="mt-1.5 flex flex-col gap-1.5">
              {turn.clarify.options.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  data-clarify-option={option.id}
                  disabled={!onClarify}
                  onClick={() => onClarify?.(option.go)}
                  className="flex w-full items-center justify-between rounded-[6px] border border-line bg-elevated/45 px-2.5 py-2 text-left text-sm leading-snug text-ink transition-all duration-200 hover:-translate-y-px hover:border-ink/15 hover:bg-elevated disabled:cursor-default disabled:opacity-60"
                >
                  <span>{option.label}</span>
                  <span aria-hidden className="text-sea">›</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {turn.takeaway && (
          <div className="mt-2.5 rounded-[8px] border border-line bg-elevated/70 px-2.5 py-2" data-takeaway>
            <p className="text-[11px] font-medium tracking-[0.16em] text-mist uppercase">Takeaway</p>
            <p className="mt-1 text-[15px] leading-relaxed text-ink">{turn.takeaway.lines[0]}</p>
            <p className="mt-1 text-[15px] leading-relaxed text-ink">{turn.takeaway.lines[1]}</p>
            {turn.takeaway.next.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {turn.takeaway.next.map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    data-next-chip={chip.id}
                    disabled={!onNext}
                    onClick={() => onNext?.(chip)}
                    className="rounded-full border border-line bg-paper px-2.5 py-1 text-xs text-ink hover:border-ink/20 hover:bg-elevated disabled:cursor-default disabled:opacity-60"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </li>
  )
}

function Insight({ insight }: { insight: ScriptInsight }) {
  return (
    <div className="mt-2 rounded-[6px] border-l-2 border-sea/70 bg-elevated/50 py-1.5 pl-2.5 pr-2" data-insight>
      <p className="text-[11px] font-medium tracking-[0.16em] text-sea uppercase">I never knew that</p>
      <p className="mt-0.5 text-sm font-medium leading-snug text-ink">{insight.hook}</p>
      <p className="mt-0.5 text-sm leading-relaxed text-ink/85">{insight.text}</p>
    </div>
  )
}

function EvidenceButton({ chip, open, onToggle }: { chip: EvidenceChip; open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      data-evidence-chip={chip.id}
      aria-expanded={open}
      onClick={onToggle}
      className={cn(
        'rounded-full border px-2 py-0.5 text-[11px] leading-snug transition-colors',
        open ? 'border-ink/25 bg-elevated text-ink' : 'border-line bg-paper text-mist hover:text-ink',
      )}
    >
      {chip.label}
    </button>
  )
}

function AskStub({
  memberId,
  team,
  placeName,
  onClose,
}: {
  memberId: TeamMemberId
  team: Team
  placeName: string
  onClose: () => void
}) {
  const member = team[memberId]
  return (
    <div className="ql-fade rounded-[8px] border border-line bg-elevated/70 px-2.5 py-2" data-ask-direct-stub={memberId}>
      <p className="text-[11px] font-medium tracking-[0.16em] uppercase" style={{ color: memberId === 'lead' ? 'var(--color-mist)' : member.color }}>
        Ask {member.firstName} directly
      </p>
      <p className="mt-1 text-sm leading-relaxed text-ink">
        This mockup can&apos;t take a free-form question to {member.firstName} yet. In the live version you could ask {member.firstName} directly about {memberTitle(member, placeName).toLowerCase()} — {member.knows}
      </p>
      <p className="mt-1 text-sm leading-relaxed text-mist">For now, pick a starter question and {member.firstName} will join when the lead hands over.</p>
      <button type="button" onClick={onClose} className="mt-1.5 text-xs text-sea hover:underline">
        Back to the panel
      </button>
    </div>
  )
}

function directAsks(last: ScriptTurn): TeamMemberId[] {
  const ids: TeamMemberId[] = []
  const add = (id: TeamMemberId) => {
    if (id === 'lead' || ids.includes(id)) return
    ids.push(id)
  }
  add(last.speaker)
  for (const chip of last.takeaway?.next ?? []) {
    if (chip.ask) add(chip.ask)
  }
  if (ids.length === 0) add('safety')
  add('transport')
  add('safety')
  add('council')
  return ids.slice(0, 3)
}

export function scriptQuestionKey(id: string): string {
  return `script:${id}`
}

export function isScriptQuestionKey(key: string): boolean {
  return key.startsWith('script:')
}
