/**
 * Council-informed guidance for the issue card (concept E — curated Q&A).
 *
 * Keyed by (category, borough). Every answer is built from three layers:
 *   1. CATEGORY_PROFILES   — generic service facts per category (mock, plausible London norms)
 *   2. BOROUGH_OVERRIDES   — per-council tweaks (SLA, page URL, service name, extra copy)
 *   3. the selected Issue  — status, severity, confirms, street, age, authority
 *
 * To plug in real council content later, replace `resolveProfile` with a fetch
 * (or a generated JSON pack per council) that returns the same `CategoryProfile`
 * shape, and keep `getCouncilGuidance` as the single entry point for the UI.
 */
import { CATEGORIES } from '@/data/categories'
import { SEVERITY_META, STATUS_META } from '@/lib/labels'
import type { Issue, IssueCategory, IssueSeverity } from '@/types/issue'

export type QaConfidence = 'high' | 'medium-high' | 'medium'

export type QaActionKind =
  | 'open_council'
  | 'notify'
  | 'add_photo'
  | 'confirm_still_there'
  | 'show_nearby'

export interface QaAction {
  kind: QaActionKind
  label: string
}

export interface QaItem {
  id: string
  question: string
  /** Paragraphs. `**bold**` marks emphasis; the UI renders it as <strong>. */
  answer: readonly string[]
  actions: readonly QaAction[]
  confidence: QaConfidence
  sources: string
  disclaimer: string
}

export interface CouncilGuidance {
  /** e.g. "Fly-tipping guide · Wandsworth" */
  agentName: string
  kicker: string
  title: string
  remit: string
  items: readonly QaItem[]
  composePlaceholder: string
  /** Real council page when known; the UI falls back to a toast when absent. */
  councilUrl?: string
  /** True while answers come from simulated/mock data. */
  simulated: boolean
}

export interface GuidanceContext {
  similarCount: number
  now?: number
}

/* ------------------------------------------------------------------ */
/* Profiles                                                            */
/* ------------------------------------------------------------------ */

type Range = readonly [number, number]

interface SpecificQa {
  id: string
  question: string
  answer: (f: Facts) => string[]
  confidence: QaConfidence
  sources: (f: Facts) => string
  disclaimer: string
  actions?: readonly QaAction[]
}

export interface CategoryProfile {
  /** Lower-case noun used mid-sentence: "fly-tipping", "potholes". */
  noun: string
  /** Short noun for one instance: "fly-tip", "pothole". */
  single: string
  /** Verb phrase for the fix: "clear", "repair". */
  fixVerb: string
  /** Council service that owns it: "street cleansing". */
  service: string
  /** Working-day target by severity (mock). */
  sla: Record<IssueSeverity, Range>
  /** Bullet-ish evidence tips (joined into one sentence). */
  evidence: readonly string[]
  safety: string
  councilPageLabel: string
  specific: SpecificQa
  councilUrl?: string
}

interface Facts {
  issue: Issue
  profile: CategoryProfile
  borough: string
  label: string
  statusLabel: string
  severityLabel: string
  ageWorkingDays: number
  ageText: string
  /** "4 weeks", "3 days" */
  ageDuration: string
  sla: Range
  pastWindow: boolean
  resolved: boolean
  /** True when the authority is not the borough council (TfL, Thames Water…). */
  thirdParty: boolean
  ref: string
  similarCount: number
}

const ACTION = {
  council: (p: CategoryProfile): QaAction => ({ kind: 'open_council', label: p.councilPageLabel }),
  notify: { kind: 'notify', label: 'Notify me' } as QaAction,
  photo: { kind: 'add_photo', label: 'Add a photo' } as QaAction,
  confirm: { kind: 'confirm_still_there', label: 'Still there' } as QaAction,
  nearby: { kind: 'show_nearby', label: 'Show nearest on map' } as QaAction,
}

const CATEGORY_PROFILES: Record<IssueCategory, CategoryProfile> = {
  fly_tipping: {
    noun: 'fly-tipping',
    single: 'fly-tip',
    fixVerb: 'clear',
    service: 'street cleansing',
    sla: { high: [1, 3], medium: [2, 5], low: [5, 10] },
    evidence: [
      'a clear photo of the pile **and** the street context',
      'approximate volume',
      'whether it’s on the footway or carriageway',
      'any vehicle or business details, if it’s safe to note them',
    ],
    safety: 'never open bags or handle waste to gather evidence',
    councilPageLabel: 'Open council fly-tipping page',
    specific: {
      id: 'enforcement',
      question: 'Will whoever dumped it be fined?',
      answer: (f) => [
        `${f.borough} can issue **fixed penalty notices of up to £1,000** for fly-tipping, and prosecute larger cases. Enforcement depends on evidence that links the waste to a person — addressed post, a vehicle registration or a witness.`,
        `Clearing the ${f.profile.single} on ${f.issue.street} and investigating who left it are separate tracks, so the pile can go before any fine is decided.`,
      ],
      confidence: 'medium-high',
      sources: (f) => `Based on ${f.borough} waste enforcement guidance (mock)`,
      disclaimer: 'Not official council advice — don’t confront anyone you suspect.',
    },
  },
  potholes: {
    noun: 'potholes',
    single: 'pothole',
    fixVerb: 'repair',
    service: 'highways',
    sla: { high: [1, 2], medium: [5, 28], low: [28, 90] },
    evidence: [
      'a photo with something for scale (a shoe or coin)',
      'rough depth and width',
      'whether it’s in a cycle lane or crossing point',
    ],
    safety: 'never stand in live traffic to take a photo',
    councilPageLabel: 'Open council roads page',
    specific: {
      id: 'claim',
      question: 'Can I claim if it damaged my car or bike?',
      answer: (f) => [
        `You can submit a claim to **${f.issue.authority}**, which owns this stretch of road. Claims usually need photos, the exact location, repair invoices and the date it happened.`,
        `Councils can defend claims if they inspected the road and responded within their own timescales — so an open report like this one (${f.ageText}) can strengthen a claim.`,
      ],
      confidence: 'medium',
      sources: (f) => `Based on ${f.borough} highways claims process (mock)`,
      disclaimer: 'Not official council advice — not legal advice.',
    },
  },
  broken_street_lights: {
    noun: 'street lights',
    single: 'street light',
    fixVerb: 'fix',
    service: 'street lighting',
    sla: { high: [1, 2], medium: [3, 7], low: [5, 10] },
    evidence: [
      'the column number (a small plate on the post)',
      'whether it’s out, flickering or on in daytime',
      'how many lamps in a row are affected',
    ],
    safety: 'don’t touch exposed wiring or open access doors',
    councilPageLabel: 'Open council lighting page',
    specific: {
      id: 'who-owns',
      question: 'Is this a council light or a TfL light?',
      answer: (f) => [
        f.issue.authority === 'Transport for London'
          ? `This one sits on the **TfL road network**, so Transport for London — not ${f.borough} Council — fixes it.`
          : `This report is with **${f.issue.authority}**, which looks after lights on most residential and local roads in ${f.borough}.`,
        'Red routes and major A-roads are usually TfL; private estates and housing blocks may be the landlord’s responsibility.',
      ],
      confidence: 'high',
      sources: () => 'Based on London highway authority split (mock)',
      disclaimer: 'Not official council advice — check the column plate if unsure.',
    },
  },
  graffiti: {
    noun: 'graffiti',
    single: 'tag',
    fixVerb: 'remove',
    service: 'graffiti removal',
    sla: { high: [1, 1], medium: [3, 5], low: [5, 10] },
    evidence: [
      'a photo of the full piece',
      'the surface (brick, shutter, glass)',
      'whether it’s offensive or racist — those are prioritised',
    ],
    safety: 'don’t use solvents yourself on painted or listed surfaces',
    councilPageLabel: 'Open council graffiti page',
    specific: {
      id: 'private',
      question: 'Will the council remove it from private property?',
      answer: (f) => [
        `${f.borough} typically removes graffiti from **council property** free of charge. On private walls and shutters it usually needs the owner’s permission, and some councils offer a free or low-cost service.`,
        '**Offensive or hateful** graffiti is normally removed quickly wherever it is.',
      ],
      confidence: 'medium-high',
      sources: (f) => `Based on ${f.borough} graffiti removal guidance (mock)`,
      disclaimer: 'Not official council advice — terms vary by council.',
    },
  },
  damaged_pavements: {
    noun: 'damaged pavements',
    single: 'defect',
    fixVerb: 'make safe',
    service: 'highways',
    sla: { high: [1, 2], medium: [5, 28], low: [28, 90] },
    evidence: [
      'a photo with something for scale',
      'how high the lip or gap is',
      'whether it’s near a crossing, bus stop or school',
    ],
    safety: 'don’t move barriers or cones',
    councilPageLabel: 'Open council pavements page',
    specific: {
      id: 'trip',
      question: 'What counts as a trip hazard?',
      answer: (f) => [
        `Most London councils treat a lip or hole of roughly **20–25mm or more** on a busy footway as an actionable defect. Lower thresholds can apply near crossings and schools.`,
        `This ${f.profile.single} is logged as **${f.severityLabel}** severity, which shapes how fast ${f.borough} is expected to respond.`,
      ],
      confidence: 'medium',
      sources: (f) => `Based on ${f.borough} highway inspection standards (mock)`,
      disclaimer: 'Not official council advice — thresholds vary.',
    },
  },
  overgrown_vegetation: {
    noun: 'overgrown vegetation',
    single: 'overgrowth',
    fixVerb: 'cut back',
    service: 'parks and highways',
    sla: { high: [2, 5], medium: [10, 20], low: [20, 40] },
    evidence: [
      'a photo showing how much footway is blocked',
      'whether it hides signs or sightlines',
      'which property it seems to grow from',
    ],
    safety: 'don’t prune other people’s hedges yourself',
    councilPageLabel: 'Open council vegetation page',
    specific: {
      id: 'owner',
      question: 'Who cuts back hedges from private gardens?',
      answer: (f) => [
        `The **property owner** is responsible. ${f.borough} usually writes to them first and can serve a notice if nothing happens.`,
        'Council trees and verges are cut back by the council directly.',
      ],
      confidence: 'medium-high',
      sources: (f) => `Based on ${f.borough} highway obstruction guidance (mock)`,
      disclaimer: 'Not official council advice — nesting-season rules may delay cutting.',
    },
  },
  abandoned_vehicles: {
    noun: 'abandoned vehicles',
    single: 'vehicle',
    fixVerb: 'inspect',
    service: 'parking and enforcement',
    sla: { high: [1, 3], medium: [5, 10], low: [10, 20] },
    evidence: [
      'the registration',
      'how long it’s been there',
      'signs like flat tyres, broken windows or no tax',
    ],
    safety: 'don’t open or touch the vehicle',
    councilPageLabel: 'Open council vehicles page',
    specific: {
      id: 'abandoned-test',
      question: 'How does the council decide a vehicle is abandoned?',
      answer: (f) => [
        `${f.borough} checks tax and ownership records and looks for signs of neglect. Untaxed vehicles can be clamped or removed by DVLA; others usually get a **7-day notice** before removal.`,
        'A vehicle that’s simply parked a long time but taxed and roadworthy is often not “abandoned”.',
      ],
      confidence: 'medium-high',
      sources: (f) => `Based on ${f.borough} abandoned vehicle process (mock)`,
      disclaimer: 'Not official council advice — DVLA rules apply too.',
    },
  },
  flooding_drainage: {
    noun: 'flooding and drainage',
    single: 'blocked drain',
    fixVerb: 'clear',
    service: 'drainage',
    sla: { high: [1, 2], medium: [5, 10], low: [10, 20] },
    evidence: [
      'a photo of the standing water and the gully',
      'whether it smells of sewage',
      'if it floods every time it rains',
    ],
    safety: 'never lift drain covers or walk through deep water',
    councilPageLabel: 'Open council drainage page',
    specific: {
      id: 'thames-water',
      question: 'Is this a council gully or a Thames Water problem?',
      answer: (f) => [
        f.issue.authority === 'Thames Water'
          ? 'This report is with **Thames Water**, which handles sewers and anything that smells of sewage.'
          : `This report is with **${f.issue.authority}**, which clears roadside gullies.`,
        'Surface water on the road is usually the council; sewage or water coming up from a manhole is Thames Water.',
      ],
      confidence: 'high',
      sources: () => 'Based on London drainage responsibility split (mock)',
      disclaimer: 'Not official council advice — report sewage to Thames Water directly.',
    },
  },
  broken_street_furniture: {
    noun: 'street furniture',
    single: 'item',
    fixVerb: 'repair',
    service: 'highways and parks',
    sla: { high: [1, 2], medium: [5, 15], low: [15, 30] },
    evidence: [
      'a photo of the damage',
      'what it is (bench, bin, bollard, railing)',
      'whether it’s sharp or unstable',
    ],
    safety: 'keep clear of anything loose or sharp',
    councilPageLabel: 'Open council street page',
    specific: {
      id: 'ownership',
      question: 'Who owns bins, benches and railings?',
      answer: (f) => [
        `Most street furniture on public roads belongs to **${f.borough}**. Bus shelters are usually TfL or an advertising contractor; furniture on estates often belongs to the housing provider.`,
      ],
      confidence: 'medium',
      sources: () => 'Based on London street asset ownership (mock)',
      disclaimer: 'Not official council advice — ownership varies by site.',
    },
  },
  noise_antisocial: {
    noun: 'noise and antisocial behaviour',
    single: 'noise issue',
    fixVerb: 'investigate',
    service: 'environmental health',
    sla: { high: [1, 2], medium: [5, 10], low: [10, 20] },
    evidence: [
      'dates and times it happens',
      'how long it lasts',
      'short audio or video, recorded from your own property',
    ],
    safety: 'don’t confront anyone — call 999 if you feel unsafe',
    councilPageLabel: 'Open council noise page',
    specific: {
      id: 'out-of-hours',
      question: 'Who handles noise late at night?',
      answer: (f) => [
        `Many councils, including ${f.borough}, run an **out-of-hours noise service** on busy nights. Otherwise, log each occurrence so officers can build a case.`,
        'If there’s a threat to safety, call the police rather than waiting for the council.',
      ],
      confidence: 'medium',
      sources: (f) => `Based on ${f.borough} noise service guidance (mock)`,
      disclaimer: 'Not official council advice — service hours vary.',
    },
  },
}

/**
 * Per-council overrides. Add a borough here when you have its real published
 * process; anything not overridden falls back to the category profile.
 */
const BOROUGH_OVERRIDES: Record<
  string,
  Partial<Record<IssueCategory, Partial<Omit<CategoryProfile, 'specific'>>>>
> = {
  Wandsworth: {
    fly_tipping: { service: 'street cleansing', sla: { high: [1, 3], medium: [2, 5], low: [5, 10] } },
  },
}

function resolveProfile(category: IssueCategory, borough: string): CategoryProfile {
  const base = CATEGORY_PROFILES[category]
  const override = BOROUGH_OVERRIDES[borough]?.[category]
  return override ? { ...base, ...override } : base
}

/* ------------------------------------------------------------------ */
/* Facts                                                               */
/* ------------------------------------------------------------------ */

function workingDaysBetween(fromMs: number, toMs: number): number {
  if (toMs <= fromMs) return 0
  let days = 0
  const cursor = new Date(fromMs)
  cursor.setHours(0, 0, 0, 0)
  const end = new Date(toMs)
  end.setHours(0, 0, 0, 0)
  while (cursor < end) {
    cursor.setDate(cursor.getDate() + 1)
    const day = cursor.getDay()
    if (day !== 0 && day !== 6) days++
  }
  return days
}

function ageText(fromMs: number, now: number): string {
  const days = Math.max(0, Math.round((now - fromMs) / 86_400_000))
  if (days === 0) return 'reported today'
  if (days === 1) return 'reported yesterday'
  if (days < 14) return `reported ${days} days ago`
  const weeks = Math.round(days / 7)
  if (weeks < 9) return `reported about ${weeks} weeks ago`
  return `reported about ${Math.round(days / 30)} months ago`
}

function ageDuration(fromMs: number, now: number): string {
  const days = Math.max(1, Math.round((now - fromMs) / 86_400_000))
  if (days < 14) return `${days} ${days === 1 ? 'day' : 'days'}`
  const weeks = Math.round(days / 7)
  if (weeks < 9) return `${weeks} weeks`
  return `${Math.round(days / 30)} months`
}

function rangeText([lo, hi]: Range): string {
  if (lo === hi) return `${lo} working ${lo === 1 ? 'day' : 'days'}`
  return `${lo}–${hi} working days`
}

export function reportRef(issue: Issue): string {
  const prefix = issue.borough.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase()
  const digits = issue.id.replace(/\D/g, '').padStart(4, '0')
  return `#${prefix}-${digits}`
}

function buildFacts(issue: Issue, ctx: GuidanceContext): Facts {
  const now = ctx.now ?? Date.now()
  const profile = resolveProfile(issue.category, issue.borough)
  const reported = Date.parse(issue.dateReported)
  const ageWorkingDays = workingDaysBetween(reported, now)
  const sla = profile.sla[issue.severity]
  const resolved = issue.status === 'resolved'
  return {
    issue,
    profile,
    borough: issue.borough,
    label: CATEGORIES[issue.category].label,
    statusLabel: STATUS_META[issue.status].label,
    severityLabel: SEVERITY_META[issue.severity].label,
    ageWorkingDays,
    ageText: ageText(reported, now),
    ageDuration: ageDuration(reported, now),
    sla,
    pastWindow: !resolved && ageWorkingDays > sla[1],
    resolved,
    thirdParty:
      !issue.authority.toLowerCase().includes(issue.borough.toLowerCase()) &&
      !/council|borough/i.test(issue.authority),
    ref: reportRef(issue),
    similarCount: ctx.similarCount,
  }
}

/* ------------------------------------------------------------------ */
/* Questions                                                           */
/* ------------------------------------------------------------------ */

function slaQa(f: Facts): QaItem {
  const { profile: p, issue } = f
  const owner = f.thirdParty ? issue.authority : f.borough
  const window = rangeText(f.sla)
  const status = `**${f.statusLabel}**, ${f.severityLabel}, with ${issue.residentsConfirming} neighbour ${issue.residentsConfirming === 1 ? 'confirm' : 'confirms'}`
  let fit: string
  if (f.resolved) fit = `This ${issue.street} report is already marked **Resolved**.`
  else if (f.pastWindow)
    fit = `This ${issue.street} report is ${status} — ${f.ageText.replace('reported', 'first reported')}, so it sits **past that usual window**.`
  else
    fit = `This ${issue.street} report is ${status} — ${f.ageText}, so it’s still **within that usual window**.`
  return {
    id: 'sla',
    question: `How long does ${owner} usually take to ${p.fixVerb} ${p.noun}?`,
    answer: [
      `For ${f.severityLabel.toLowerCase()}-severity ${p.noun}, ${owner} typically aims to ${p.fixVerb} within **${window}**. ${fit}`,
    ],
    actions: [ACTION.council(p), ACTION.notify],
    confidence: 'high',
    sources: `Based on ${owner} ${p.service} guidance (mock) · Common Ground report ${f.ref}`,
    disclaimer: `Not official council advice — check ${owner}’s site for the latest.`,
  }
}

function loggedQa(f: Facts): QaItem {
  const { issue, profile: p } = f
  const n = issue.residentsConfirming
  const answer = f.resolved
    ? `Yes — and it’s now marked **Resolved** by ${issue.authority}. If it’s come back, a fresh report with a new photo is better than reopening this one.`
    : issue.status === 'reported'
      ? `It’s on Common Ground as **Reported**, but ${issue.authority} hasn’t acknowledged it yet. Neighbour confirms (${n}) help it get noticed; a formal report through the council’s own form is still the surest route.`
      : `Yes. Common Ground shows this as an active ${issue.authority} case — status **${f.statusLabel}**, ${f.severityLabel} severity. Neighbour confirms (${n}) strengthen the signal that it’s still there; they don’t replace a formal ticket, but they help prioritise.`
  return {
    id: 'logged',
    question: 'Has this already been logged with the council?',
    answer: [
      answer,
      ...(f.thirdParty
        ? [`Note: this one sits with **${issue.authority}**, not ${f.borough} Council.`]
        : []),
    ],
    actions: f.resolved ? [ACTION.photo] : [ACTION.confirm, ACTION.council(p)],
    confidence: 'high',
    sources: `Based on Common Ground report ${f.ref} · ${issue.authority} case link (mock)`,
    disclaimer: 'Not official council advice — status can lag behind what’s on the street.',
  }
}

function escalateQa(f: Facts): QaItem {
  const { issue, profile: p } = f
  return {
    id: 'escalate',
    question: `What should I do if it’s still here after the usual ${p.fixVerb === 'clear' ? 'clearance' : 'response'} time?`,
    answer: [
      `If the ${p.single} on ${issue.street} is still there after the typical ${rangeText(f.sla)}, ${f.thirdParty ? issue.authority : f.borough} asks residents to **follow up on the existing report** rather than opening a duplicate.`,
      `Useful next steps: add a fresh photo dated today, note any safety impact, and use the council’s ${p.service} form to chase the open case. If that stalls, your ward councillor for ${issue.neighbourhood} can escalate.`,
    ],
    actions: [ACTION.photo, ACTION.council(p)],
    confidence: 'medium-high',
    sources: `Based on ${f.borough} ${p.service} escalation guidance (mock) · report ${f.ref}`,
    disclaimer: 'Not official council advice — processes can change.',
  }
}

function nearbyQa(f: Facts): QaItem {
  const n = f.similarCount
  const answer =
    n === 0
      ? `Common Ground has **no other ${f.label.toLowerCase()} reports within 350m** of this one right now. That makes this a one-off rather than part of a hotspot — worth saying when you chase it.`
      : `Common Ground shows **${n} similar ${n === 1 ? 'report' : 'reports'} within 350m**. Clusters like this help ${f.borough} spot hotspots — repeat ${f.profile.noun} in one area can trigger patrols or extra cleansing.`
  return {
    id: 'nearby',
    question: `Are there other ${f.profile.noun} reports nearby?`,
    answer: [answer],
    actions: n > 0 ? [ACTION.nearby] : [],
    confidence: 'high',
    sources: 'Based on Common Ground reports in view',
    disclaimer: 'Not official council advice — nearby history is from public reports.',
  }
}

function specificQa(f: Facts): QaItem {
  const s = f.profile.specific
  return {
    id: s.id,
    question: s.question,
    answer: s.answer(f),
    actions: s.actions ?? [ACTION.council(f.profile)],
    confidence: s.confidence,
    sources: s.sources(f),
    disclaimer: s.disclaimer,
  }
}

function evidenceQa(f: Facts): QaItem {
  const { profile: p, issue } = f
  const list = p.evidence
  const joined = list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list[0]
  return {
    id: 'evidence',
    question: 'What evidence helps the council act?',
    answer: [
      `${f.thirdParty ? issue.authority : f.borough} can act faster when reports include ${joined}.`,
      f.pastWindow
        ? `For this ${issue.street} report, a photo showing it’s **still there ${f.ageDuration} on** is especially useful.`
        : `For this ${issue.street} report, a clear daytime photo is the single most useful addition.`,
    ],
    actions: [ACTION.photo],
    confidence: 'high',
    sources: `Based on ${f.borough} ${p.service} guidance (mock)`,
    disclaimer: `Not official council advice — ${p.safety}.`,
  }
}

/* ------------------------------------------------------------------ */
/* Entry point                                                         */
/* ------------------------------------------------------------------ */

/** Usual council service for a category. Illustrative, from the curated guide — not a live publication. */
export function councilServiceName(category: IssueCategory): string {
  return CATEGORY_PROFILES[category].service
}

/** Illustrative service notes for a category, for the place expert. Mock norms, not a live publication. */
export interface CategoryNotes {
  noun: string
  single: string
  fixVerb: string
  service: string
  sla: Record<IssueSeverity, readonly [number, number]>
  evidence: readonly string[]
  safety: string
}

export function councilCategoryNotes(category: IssueCategory): CategoryNotes {
  const p = CATEGORY_PROFILES[category]
  return {
    noun: p.noun,
    single: p.single,
    fixVerb: p.fixVerb,
    service: p.service,
    sla: p.sla,
    evidence: p.evidence.map((tip) => tip.replace(/\*\*/g, '')),
    safety: p.safety,
  }
}

export function getCouncilGuidance(issue: Issue, ctx: GuidanceContext): CouncilGuidance {
  const f = buildFacts(issue, ctx)
  const p = f.profile
  const items: QaItem[] = [slaQa(f), loggedQa(f), escalateQa(f), nearbyQa(f), specificQa(f), evidenceQa(f)]
  // A resolved report doesn't need escalation advice.
  const visible = f.resolved ? items.filter((q) => q.id !== 'escalate') : items
  return {
    agentName: `${f.label} guide · ${f.borough}`,
    kicker: 'Council-informed guidance',
    title: `What ${f.borough} publishes about ${p.noun}`,
    remit: `Grounded in ${f.borough}’s ${p.service} process and the facts of this ${issue.street} report — not a general chatbot.`,
    items: visible,
    composePlaceholder: `Ask about this ${f.borough} ${p.single}…`,
    councilUrl: p.councilUrl,
    simulated: true,
  }
}

export const CONFIDENCE_LABEL: Record<QaConfidence, string> = {
  high: 'High confidence',
  'medium-high': 'Medium–high confidence',
  medium: 'Medium confidence',
}
