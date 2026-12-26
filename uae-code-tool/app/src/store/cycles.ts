import type { Config, Cycle, Snapshot } from '../types'
import { freezeAssignments } from './scoring'
import type { IntakeShared } from './intake'

/* Moving the whole team from one cycle to the next. Answers, reviews and evidence verdicts already belong to a cycle; what
 * does not follow by itself is who evaluates each code (assignments made by hand belong to the cycle they were made in),
 * the decisions on the focal points' files, and the cycle each person has open. startCycle settles all of it in one save. */
export interface StartOptions { from: string | null; people: boolean; carry: boolean; fresh: boolean; test: boolean }

export const currentCycle = (cfg: Config): Cycle | null => cfg.cycles.find(c => c.id === cfg.currentCycleId) || null
/** The cycle before this one: the one its answers are carried from, else the latest one that began before it, else any other. */
export function cycleBefore(cfg: Config, id: string): Cycle | null {
  const c = cfg.cycles.find(x => x.id === id); const rest = cfg.cycles.filter(x => x.id !== id).sort((a, b) => b.start.localeCompare(a.start))
  return rest.find(x => x.id === c?.prefillFrom) || rest.find(x => !c || after(cfg, c, x)) || rest[0] || null
}
/** Later by its dates, or added later when both cover the same time. */
const after = (cfg: Config, a: Cycle, b: Cycle) => a.start > b.start || (a.start === b.start && cfg.cycles.indexOf(a) > cfg.cycles.indexOf(b))
/** What the administrator still has to settle: a newer cycle the team is not working in yet, or a current cycle that was never set up although an earlier one was used. */
export function cycleToStart(cfg: Config, today = new Date().toISOString().slice(0, 10)): Cycle | null {
  const cur = currentCycle(cfg); if (cfg.cycles.length < 2 || !cur) return null
  const newer = cfg.cycles.filter(c => c.id !== cur.id && !c.startedAt && !c.test && c.status !== 'closed' && after(cfg, c, cur) && c.start <= today).sort((a, b) => b.start.localeCompare(a.start))[0]
  if (newer) return newer
  const prev = cycleBefore(cfg, cur.id)
  return !cur.startedAt && cur.status !== 'closed' && prev && after(cfg, cur, prev) && !cfg.overrides[cur.id] && Object.keys(cfg.overrides[prev.id] || {}).length ? cur : null
}
export function cycleUse(snap: Snapshot, id: string): { codes: number; people: number } {
  const codes = new Set<string>(); let people = 0
  for (const f of Object.values(snap.answers)) { const k = Object.keys(f.cycles?.[id] || {}); if (k.length) people++; k.forEach(c => codes.add(c)) }
  return { codes: codes.size, people }
}
/** Assignments made by hand in one cycle that the other does not have. */
export const missingPeople = (cfg: Config, from: string | null, to: string) => from ? Object.keys(cfg.overrides[from] || {}).filter(c => !cfg.overrides[to]?.[c]).length : 0

export function startCycle(cfg: Config, id: string, o: StartOptions, now: string): Config {
  const n = JSON.parse(JSON.stringify(cfg)) as Config; const c = n.cycles.find(x => x.id === id)!; const src = o.from ? n.cycles.find(x => x.id === o.from) : undefined
  // what is already assigned in the new cycle wins over what is copied
  n.overrides[id] = { ...(o.people && src ? n.overrides[src.id] : {}), ...(n.overrides[id] || {}) }
  c.prefillFrom = o.carry && src ? src.id : null
  if (o.fresh) c.intakeSince = c.intakeSince || now; else delete c.intakeSince
  if (c.status === 'closed') delete c.assignments
  if (c.status !== 'review') c.status = 'open'
  c.startedAt = c.startedAt || now; delete c.test; n.currentCycleId = id
  if (o.test && src) { if (src.status !== 'closed') src.assignments = freezeAssignments(src.id, cfg); src.status = 'closed'; src.test = true }
  return n
}
/** Decisions on the focal points' files that count in a cycle: all of them, or only those made since the cycle was started afresh. */
export function intakeFor(v: IntakeShared | null, since?: string): IntakeShared | null {
  if (!v || !since) return v
  return { ...v, intake: { ...v.intake, codes: Object.fromEntries(Object.entries(v.intake.codes).map(([k, l]) => [k, l.filter(x => x.at >= since)] as const).filter(x => x[1].length)) } }
}
