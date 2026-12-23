import type { Code, Config, Snapshot, CodeAnswer, Review, WorkState, Impact, AnswerStatus, EvidenceEdit, ItemAnswer, Partner } from '../types'
import masterJson from '../data/master.json'
import partnersSeed from '../data/partners-seed.json'
import type { Master, Item } from '../types'

export const master = masterJson as unknown as Master

/* Monitoring criteria shown under each requirement. Most codes list one criterion per requirement (paired by order).
 * Ten codes in the UAE Code list fewer or more criteria than requirements; for those each requirement is linked to the
 * official criterion that evidences it (requirement n -> criterion numbers). No criterion text is added or changed. */
const CRIT_LINK: Record<string, number[][]> = {
  '5.1.2': [[1], [1]], '5.1.3': [[1], [1], [2], [1]], '5.2.1': [[1], [2], [1]], '5.3.1': [[1], [2], [1]],
  '5.4.1': [[3], [2], [1], [1]], '5.6.1': [[1], [2], [1]], '5.7.1': [[1], [2], [1]], '6.2.1': [[1], [2], [1]],
  '8.2.1': [[1], [2], [2]], '8.8.1': [[1, 2]],
}
export function criteriaOf(code: Code, i: number): Item[] {
  if (code.criteria.length === code.requirements.length) return code.criteria[i] ? [code.criteria[i]] : []
  const link = CRIT_LINK[code.id]?.[i]
  if (link) return link.map(n => code.criteria.find(c => c.n === n)).filter((c): c is Item => !!c)
  return i === 0 ? code.criteria : []
}
export const codeById = new Map(master.codes.map(c => [c.id, c]))
export const subById = new Map(master.subpillars.map(s => [s.id, s]))
export const pillarById = new Map(master.pillars.map(p => [p.id, p]))

export function effectiveImpact(code: Code, cfg: Config): Impact | 'none' {
  return cfg.impactOverrides[code.id] || code.impact || 'none'
}

/** Who evaluates a code in a cycle: frozen assignment of a closed cycle > manual override > owner of the first linked
 *  active project > the project manager (settings.defaultAssigneeId). Inactive or unknown people are skipped. */
export function assigneeOf(codeId: string, cycleId: string, cfg: Config): string | null {
  const active = (id?: string | null) => !!id && cfg.users.some(u => u.id === id && u.active) ? id as string : null
  const frozen = cfg.cycles.find(c => c.id === cycleId)?.assignments?.[codeId]
  if (frozen) return frozen
  const ov = active(cfg.overrides[cycleId]?.[codeId])
  if (ov) return ov
  for (const pid of cfg.mapping[codeId] || []) {
    const p = cfg.projects.find(x => x.id === pid && x.active)
    const o = active(p?.ownerId); if (o) return o
  }
  return active(cfg.settings.defaultAssigneeId)
}
/** Snapshot of every code's assignee, stored on a cycle when it is closed. */
export function freezeAssignments(cycleId: string, cfg: Config): Record<string, string> {
  const out: Record<string, string> = {}
  for (const c of master.codes) { const a = assigneeOf(c.id, cycleId, cfg); if (a) out[c.id] = a }
  return out
}
/** Does this review belong to this exact submission? New reviews carry the submission identity; old ones fall back to time order. */
export function reviewApplies(review: Review | null, answer: CodeAnswer | null, userId: string | null): boolean {
  if (!review || !answer || answer.state !== 'submitted') return false
  if (review.userId || review.submittedAt) return review.userId === userId && review.submittedAt === (answer.submittedAt || answer.updatedAt)
  return review.reviewedAt >= (answer.submittedAt || answer.updatedAt)
}

const SEED_PARTNERS: Partner[] = (partnersSeed as { partners: { deptId: string; name: string }[] }).partners.map((p, i) => ({ id: 'n-seed-' + String(i + 1).padStart(2, '0'), deptId: p.deptId, name_ar: p.name, name_en: p.name, active: true }))
/** The partner list. Until the admin saves a change to it, this is the starting list of names the departments gave; after that only the saved list counts (an emptied list stays empty). */
export function listedPartners(cfg: Config): Partner[] { return cfg.partners ?? SEED_PARTNERS.map(p => ({ ...p })) }

/** The active partners of a department (the people in its own team who provide its evidence), main contact first. A merged department's partners count for the one that replaced it. */
export function partnersOf(cfg: Config, deptId: string | null | undefined): Partner[] { const id = resolveDept(cfg, deptId); if (!id) return []
  return listedPartners(cfg).filter(p => p.active && resolveDept(cfg, p.deptId) === id).sort((a, b) => Number(!!b.lead) - Number(!!a.lead) || a.name_ar.localeCompare(b.name_ar, 'ar')) }
export const partnerName = (p: Partner, lang: 'ar' | 'en') => lang === 'ar' ? p.name_ar : (p.name_en || p.name_ar)
/** Responsible department for a code: the owner's own choice (in their answers file) wins over the configured primary department. */
/** A department that was merged into another resolves to the one that replaced it. */
export function resolveDept(cfg: Config, id: string | null | undefined): string | null {
  let cur = id || null
  for (let i = 0; i < 6 && cur; i++) {
    const d = cfg.departments?.find(x => x.id === cur)
    if (!d) { cur = cfg.deptAlias?.[cur] || null; continue }
    if (!d.mergedInto || d.mergedInto === cur) break
    cur = d.mergedInto
  }
  return cur
}
export function departmentOf(snap: Snapshot, cycleId: string, codeId: string): string | null {
  const cfg = snap.config; const assignee = assigneeOf(codeId, cycleId, cfg)
  const own = assignee && !cfg.deptLocked?.[codeId] ? resolveDept(cfg, snap.answers[assignee]?.departments?.[codeId]) : null
  const def = resolveDept(cfg, cfg.deptMapping?.[codeId]?.[0])
  const id = own || def
  return id && cfg.departments?.some(d => d.id === id && d.active) ? id : def
}
/** Fulfilment scoring: every requirement is worth the points of its code's impact (default 30/20/10); Yes earns all,
 *  Partial half, No nothing; N/A is excluded from both earned and possible; an unanswered requirement earns nothing. */
export interface FulfilRow { code: Code; n: number; pts: number; status: AnswerStatus | null; earned: number; counted: boolean; assignee: string | null; dept: string | null; state: WorkState }
export function fulfilRows(snap: Snapshot, cycleId: string, approvedOnly: boolean, codes: Code[] = master.codes): FulfilRow[] {
  const cfg = snap.config; const P = cfg.settings.points || { high: 30, medium: 20, low: 10, none: 20 }; const out: FulfilRow[] = []
  for (const c of codes) {
    const e = effective(snap, cycleId, c.id); const a = approvedOnly && e.state !== 'approved' ? null : e.answer
    const pts = P[effectiveImpact(c, cfg)]; const assignee = assigneeOf(c.id, cycleId, cfg); const cd = departmentOf(snap, cycleId, c.id)
    for (const r of c.requirements) {
      const it = a?.items[String(r.n)]; const st = it?.status ?? null
      const earned = st === 'yes' ? pts : st === 'partial' ? pts / 2 : 0
      out.push({ code: c, n: r.n, pts, status: st, earned, counted: st !== 'na', assignee, dept: resolveDept(cfg, it?.departmentId) || cd, state: e.state })
    }
  }
  return out
}
export interface Fulfil { earned: number; possible: number; pct: number | null; counted: number; na: number; unanswered: number; yes: number; partial: number; no: number; codes: number }
export function fulfilSum(rows: FulfilRow[]): Fulfil {
  const f: Fulfil = { earned: 0, possible: 0, pct: null, counted: 0, na: 0, unanswered: 0, yes: 0, partial: 0, no: 0, codes: new Set(rows.map(r => r.code.id)).size }
  for (const r of rows) { if (!r.counted) { f.na++; continue } f.counted++; f.possible += r.pts; f.earned += r.earned; if (r.status === 'yes') f.yes++; else if (r.status === 'partial') f.partial++; else if (r.status === 'no') f.no++; else f.unanswered++ }
  f.pct = f.possible ? (f.earned / f.possible) * 100 : null
  return f
}
export const supportDepartments = (cfg: Config, codeId: string) => { const m = (cfg.deptMapping?.[codeId] || []).map(d => resolveDept(cfg, d) as string); return [...new Set(m.slice(1))].filter(d => d !== m[0]) }
export function deptName(cfg: Config, id: string | null | undefined, lang: 'ar' | 'en'): string { const d = cfg.departments?.find(x => x.id === id); return d ? (lang === 'ar' ? d.name_ar : d.name_en) : '' }
export interface Effective { answer: CodeAnswer | null; userId: string | null; review: Review | null; state: WorkState; edited?: EvidenceEdit }

const RANK: Record<WorkState, number> = { approved: 4, submitted: 3, returned: 2, draft: 1, none: 0 }
/** The answer that counts for a code in a cycle. Candidates are every known person's answer; the one in the most advanced
 *  state wins (approved > submitted > returned > draft), then the assignee's, then the most recently updated. */
export function effective(snap: Snapshot, cycleId: string, codeId: string): Effective {
  const cfg = snap.config
  const assignee = assigneeOf(codeId, cycleId, cfg)
  const review = snap.reviews.cycles?.[cycleId]?.[codeId] || null
  const known = new Set(cfg.users.map(u => u.id))
  let best: Effective | null = null
  for (const [uid, f] of Object.entries(snap.answers)) {
    const a = f.cycles?.[cycleId]?.[codeId]; if (!a || !known.has(uid)) continue
    const state: WorkState = reviewApplies(review, a, uid) ? review!.state : a.state
    const cand: Effective = { answer: a, userId: uid, review, state }
    if (!best) { best = cand; continue }
    const d = RANK[state] - RANK[best.state]
    if (d > 0 || (d === 0 && (uid === assignee || (best.userId !== assignee && (a.updatedAt > best.answer!.updatedAt || (a.updatedAt === best.answer!.updatedAt && uid < (best.userId || ''))))))) best = cand
  }
  // an administrator's evidence adjustment applies only to the exact submission it was made on, while that answer is still the submitted one
  const ed = snap.reviews.evidenceEdits?.[cycleId]?.[codeId]
  if (best?.answer && ed && best.answer.state === 'submitted' && ed.userId === best.userId && ed.submittedAt === (best.answer.submittedAt || best.answer.updatedAt)) {
    const items = { ...best.answer.items }
    for (const [n, p] of Object.entries(ed.items)) if (items[n]) {
      // links the owner added after the adjustment (evidence filed late into the code's folder) stay visible
      const later = items[n].evidence.filter(e => e.addedAt > p.at && !p.evidence.some(x => x.url === e.url))
      items[n] = { ...items[n], evidence: [...p.evidence, ...later], ...(p.evidenceParts ? { evidenceParts: p.evidenceParts } : {}) }
    }
    best = { ...best, answer: { ...best.answer, items }, edited: ed }
  }
  return best || { answer: null, userId: null, review, state: 'none' }
}

/** Weekly days off when the setting is empty: Saturday and Sunday, the federal government weekend. */
export const DEFAULT_WEEKEND = [6, 0]
/** Working days from tomorrow up to and including the due date, leaving out the weekly days off and the listed holidays. */
export function workdaysUntil(due: string, cfg: Config, from = new Date()): number {
  const off = new Set(cfg.settings.weekend ?? DEFAULT_WEEKEND), hol = new Set(cfg.settings.holidays || [])
  const d = new Date(from); d.setHours(12, 0, 0, 0); const end = new Date(due + 'T23:59:59'); let n = 0
  const iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
  for (let i = 0; i < 800; i++) { d.setDate(d.getDate() + 1); if (d > end) break; if (!off.has(d.getDay()) && !hol.has(iso(d))) n++ }
  return n
}
export type ClarStatus = 'pending' | 'replied' | 'closed'
/** Where a clarification request stands: waiting for the reviewer's reply; replied and waiting for the evaluator to close
 *  it; or closed (the evaluator cleared the flag after the reply). A question raised again after a reply is pending again. */
export function clarStatus(it: ItemAnswer | undefined, ans: { answer?: string; answeredAt?: string } | undefined): ClarStatus | null {
  const has = !!ans?.answer
  if (it?.clarify?.flag) return has && !(it.clarify.raisedAt && ans!.answeredAt && it.clarify.raisedAt > ans!.answeredAt) ? 'replied' : 'pending'
  return has && it?.clarify?.question ? 'closed' : null
}
export function itemScore(status: AnswerStatus | null, cfg: Config): number | null {
  if (!status || status === 'na') return null
  return cfg.settings.scores[status]
}
export function codeScore(answer: CodeAnswer | null, code: Code, cfg: Config): number | null {
  if (!answer) return null
  const vals: number[] = []
  for (const r of code.requirements) { const s = itemScore(answer.items[String(r.n)]?.status ?? null, cfg); if (s !== null) vals.push(s) }
  if (!vals.length) return null
  return vals.reduce((a, b) => a + b, 0) / vals.length
}
export function isComplete(answer: CodeAnswer | null, code: Code): boolean {
  return !!answer && code.requirements.every(r => !!answer.items[String(r.n)]?.status)
}

/** `score`: weighted compliance of the codes that count (approved, or answered). `overall`: the same weighted score taken
 *  over ALL the codes passed in — an approved code counts with its score, every other code counts as zero, and an
 *  approved code that is entirely not-applicable is left out. It is what the entity has actually secured so far. */
/** The points a code is worth by its impact (High 30 · Medium 20 · Low 10 unless changed in the settings). Compliance and fulfilment both count in these points. */
export const codePoints = (cfg: Config, imp: Impact | 'none'): number => (cfg.settings.points || { high: 30, medium: 20, low: 10, none: 20 })[imp]
/** `overall` = points earned ÷ points of all codes; `earned` / `possible` are those two sums. A code earns its score × its points once it is approved. */
export interface Rollup { total: number; answered: number; submitted: number; approved: number; scored: number; score: number | null; weight: number; gaps: number; clarifications: number; overall: number | null; earned: number; possible: number; /** points earned and possible over the assessed codes (what `score` is made of) */ scoredEarned: number; scoredPossible: number }
export function rollup(snap: Snapshot, cycleId: string, codes: Code[], approvedOnly: boolean): Rollup {
  const cfg = snap.config
  let answered = 0, submitted = 0, approved = 0, scored = 0, wsum = 0, wtot = 0, gaps = 0, clar = 0, onum = 0, oden = 0
  for (const c of codes) {
    const e = effective(snap, cycleId, c.id)
    { const w = codePoints(cfg, effectiveImpact(c, cfg)); const s = e.state === 'approved' ? codeScore(e.answer, c, cfg) : 0; if (s !== null) { onum += s * w; oden += w } }
    if (e.answer) {
      if (isComplete(e.answer, c)) answered++
      if (e.state === 'submitted' || e.state === 'approved') submitted++
      if (e.state === 'approved') approved++
      for (const r of c.requirements) if (e.answer.items[String(r.n)]?.clarify?.flag) clar++
    }
    const counts = approvedOnly ? e.state === 'approved' : isComplete(e.answer, c)
    if (counts) {
      const s = codeScore(e.answer, c, cfg)
      if (s !== null) { const w = codePoints(cfg, effectiveImpact(c, cfg)); wsum += s * w; wtot += w; scored++; if (s < 100) gaps++ }
    }
  }
  return { total: codes.length, answered, submitted, approved, scored, score: wtot ? wsum / wtot : null, weight: wtot, gaps, clarifications: clar, overall: oden ? onum / oden : null, earned: onum / 100, possible: oden, scoredEarned: wsum / 100, scoredPossible: wtot }
}

export interface Standing { userId: string; rank: number; points: number; approvedPct: number; score: number | null; total: number; approved: number; answered: number }
/** Championship standings: evaluators ranked by points = 0.5 × approval rate + 0.5 × compliance on answered codes. */
export function standings(snap: Snapshot, cycleId: string): Standing[] {
  const cfg = snap.config
  const rows = cfg.users.filter(u => u.active && u.role !== 'viewer').map(u => {
    const codes = master.codes.filter(c => assigneeOf(c.id, cycleId, cfg) === u.id)
    const r = rollup(snap, cycleId, codes, false)
    const approvedPct = r.total ? (r.approved / r.total) * 100 : 0
    const points = r.total ? 0.5 * approvedPct + 0.5 * (r.score ?? 0) : 0
    return { userId: u.id, rank: 0, points, approvedPct, score: r.score, total: r.total, approved: r.approved, answered: r.answered }
  }).filter(s => s.total > 0).sort((a, b) => b.points - a.points || b.approved - a.approved)
  // competition ranking: identical results share a rank
  rows.forEach((s, i) => { const prev = rows[i - 1]; s.rank = prev && prev.points === s.points && prev.approved === s.approved ? prev.rank : i + 1 })
  return rows
}

/** Has the reviewer accepted the evidence of this requirement? It has a link, and the reviewer did not rate all the rated links weak. Only asked of approved codes. */
export function evidenceAccepted(snap: Snapshot, cycleId: string, codeId: string, it: ItemAnswer | undefined): boolean {
  const ev = it?.evidence || []; if (!ev.length) return false
  const vs = ev.map(x => snap.reviews.evidenceRatings?.[cycleId]?.[codeId]?.[x.id]?.rating).filter(Boolean)
  return !vs.length || vs.includes('strong')
}
/** What a code earns in the department competition, 0–100: the code score, where a Yes or Partial without accepted evidence earns nothing. A code not yet
 *  approved earns 0; an approved code that is wholly not applicable is null (left out). `unbacked` counts the answers that lost their points for want of accepted evidence. */
export function competitionScore(snap: Snapshot, cycleId: string, code: Code): { score: number | null; unbacked: number; approved: boolean } {
  const e = effective(snap, cycleId, code.id); if (e.state !== 'approved' || !e.answer) return { score: 0, unbacked: 0, approved: false }
  let sum = 0, n = 0, unbacked = 0
  for (const r of code.requirements) { const it = e.answer.items[String(r.n)]; const s = itemScore(it?.status ?? null, snap.config); if (s === null) continue; n++
    if (needsEvidence(it?.status) && !evidenceAccepted(snap, cycleId, code.id, it)) unbacked++; else sum += s }
  return { score: n ? sum / n : null, unbacked, approved: true }
}
/** Departments have from 1 to 190 codes, so each is scored out of its own codes and compared by size as well. Below MIN_RANKED codes one code moves the
 *  score by more than 10 points: such a department is ranked among the small ones only, not in the overall list. */
export type DeptSize = 'large' | 'medium' | 'small'
export const LARGE_FROM = 50, MIN_RANKED = 10
export const sizeOf = (codes: number): DeptSize => codes >= LARGE_FROM ? 'large' : codes >= MIN_RANKED ? 'medium' : 'small'
export interface DeptStanding { dept: string; rank: number | null; size: DeptSize; codes: Code[]; approved: number; earned: number; possible: number; score: number; unbacked: number }
/** The department competition: points earned ÷ points possible over the department's own codes, each code worth its impact points. Equal scores share a rank;
 *  a department that has earned nothing yet has no rank. */
export function deptStandings(snap: Snapshot, cycleId: string, group: DeptSize | 'all' = 'all'): DeptStanding[] {
  const by = new Map<string, Code[]>(); for (const c of master.codes) { const d = departmentOf(snap, cycleId, c.id); if (d) by.set(d, [...(by.get(d) || []), c]) }
  const rows: DeptStanding[] = [...by].map(([dept, codes]) => { let earned = 0, possible = 0, approved = 0, unbacked = 0
    for (const c of codes) { const s = competitionScore(snap, cycleId, c); if (s.approved) approved++; unbacked += s.unbacked; if (s.score === null) continue; const w = codePoints(snap.config, effectiveImpact(c, snap.config)); earned += s.score / 100 * w; possible += w }
    return { dept, rank: null, size: sizeOf(codes.length), codes, approved, earned, possible, score: possible ? Math.round(earned / possible * 1000) / 10 : 0, unbacked } })
    .filter(r => group === 'all' || r.size === group)
  const ranks = (r: DeptStanding) => r.score > 0 && (group !== 'all' || r.size !== 'small')
  rows.sort((a, b) => Number(ranks(b)) - Number(ranks(a)) || b.score - a.score || b.codes.length - a.codes.length)
  rows.forEach((r, i) => { if (ranks(r)) r.rank = i && rows[i - 1].score === r.score ? rows[i - 1].rank : i + 1 })
  return rows
}

export function sortIds(a: string, b: string) {
  const ka = a.replace(/b$/, '').split('.').map(Number), kb = b.replace(/b$/, '').split('.').map(Number)
  for (let i = 0; i < 3; i++) if (ka[i] !== kb[i]) return (ka[i] ?? -1) - (kb[i] ?? -1)
  return a === b ? 0 : a.endsWith('b') ? 1 : -1
}
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
export const now = () => new Date().toISOString()

export interface EvidenceFact { code: Code; n: number; status: AnswerStatus | null; state: WorkState; assignee: string | null; dept: string | null; hasEv: boolean; evType: 'conclusive' | 'editable' | 'unspecified' | null; verdict: 'strong' | 'weak' | null; doc: boolean; exec: boolean; monitor: boolean }
/** One row per requirement on the fulfilment basis: evidence present, the evaluator's type, and the reviewer's verdict (strong if any link is rated strong, weak if rated and none strong). */
export function evidenceFacts(snap: Snapshot, cycleId: string, approvedOnly: boolean, codes: Code[] = master.codes): EvidenceFact[] {
  const cfg = snap.config; const out: EvidenceFact[] = []; const ratings = snap.reviews.evidenceRatings?.[cycleId] || {}
  for (const c of codes) {
    const e = effective(snap, cycleId, c.id); const a = approvedOnly && e.state !== 'approved' ? null : e.answer; const assignee = assigneeOf(c.id, cycleId, cfg); const cd = departmentOf(snap, cycleId, c.id)
    for (const r of c.requirements) {
      const it = a?.items[String(r.n)]; const ev = it?.evidence || []
      const evType = ev.length === 0 ? null : ev.some(x => x.strength === 'conclusive') ? 'conclusive' : ev.some(x => x.strength === 'editable') ? 'editable' : 'unspecified'
      const vs = ev.map(x => ratings[c.id]?.[x.id]?.rating).filter(Boolean) as ('strong' | 'weak')[]
      const verdict = vs.length === 0 ? null : vs.includes('strong') ? 'strong' : 'weak'
      out.push({ code: c, n: r.n, status: it?.status ?? null, state: e.state, assignee, dept: resolveDept(cfg, it?.departmentId) || cd, hasEv: ev.length > 0, evType, verdict, doc: it?.evidenceParts?.doc === true, exec: it?.evidenceParts?.exec === true, monitor: it?.evidenceParts?.monitor === true })
    }
  }
  return out
}

const EVK = ['doc', 'exec', 'monitor'] as const
/** True when the three evidence questions of a requirement all carry an answer (yes or no). */
export const evPartsAnswered = (it?: { evidenceParts?: { doc?: boolean | null; exec?: boolean | null; monitor?: boolean | null } } | null) => EVK.every(k => typeof it?.evidenceParts?.[k] === 'boolean')
/** Number of Yes requirements in an answer whose three evidence questions are not all answered yet. */
/** An answer that claims something is in place (Yes or Partial) has to be backed: an evidence link, the three evidence questions, and the reviewer's verdict on each link. */
export const needsEvidence = (status?: string | null) => status === 'yes' || status === 'partial'
export function evPartsPending(a: CodeAnswer | null | undefined): number { if (!a) return 0; return Object.values(a.items).filter(it => needsEvidence(it.status) && !evPartsAnswered(it)).length }
