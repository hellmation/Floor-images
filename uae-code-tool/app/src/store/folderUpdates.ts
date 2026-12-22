import type { Snapshot } from '../types'
import { assigneeOf, departmentOf } from './scoring'
import { intakeOf, type IntakeShared } from './intake'

/* What the departments' focal points have put in their shared folder and nobody has reviewed yet, per department.
 * It is worked out from what everyone already shares (the last reading of that folder and the record of accepted and
 * not-accepted files), so every evaluator sees the same numbers without opening the folder. */
export interface DeptUpdate { dept: string; files: number; codes: string[]; mine: number; /** when the newest of these files was first seen; empty for files already there at the first reading */ newest: string }
export interface FolderUpdates { depts: DeptUpdate[]; files: number; codes: number; mineFiles: number; mineCodes: number; newest: string; /** files in code folders, and how many of them were accepted or not accepted */ received: number; reviewed: number; at: string }

export function folderUpdates(snap: Snapshot, cycleId: string, shared: IntakeShared | null, userId: string): FolderUpdates | null {
  const focal = shared?.focal; if (!focal) return null
  type F = (typeof focal.files)[number]; const by = new Map<string, F[]>()
  for (const f of focal.files) if (f.codeId) { const a = by.get(f.codeId); if (a) a.push(f); else by.set(f.codeId, [f]) }
  const g = new Map<string, DeptUpdate>(); const out: FolderUpdates = { depts: [], files: 0, codes: 0, mineFiles: 0, mineCodes: 0, newest: '', received: 0, reviewed: 0, at: focal.at }
  for (const [code, files] of by) { const v = intakeOf(files, shared!.intake.codes[code]); out.received += files.length; out.reviewed += v.taken.size + v.declined.size
    if (!v.waiting.length) continue
    const dept = departmentOf(snap, cycleId, code) || '_none'; const mine = assigneeOf(code, cycleId, snap.config) === userId
    const d = g.get(dept) || { dept, files: 0, codes: [], mine: 0, newest: '' }; g.set(dept, d)
    d.files += v.waiting.length; d.codes.push(code); out.files += v.waiting.length; out.codes++
    if (mine) { d.mine += v.waiting.length; out.mineFiles += v.waiting.length; out.mineCodes++ }
    for (const f of v.waiting) if (f.seen && f.seen > d.newest) d.newest = f.seen
    if (d.newest > out.newest) out.newest = d.newest }
  /* the reader's own codes first, then the department with the latest files, then the largest number */
  out.depts = [...g.values()].sort((a, b) => (b.mine > 0 ? 1 : 0) - (a.mine > 0 ? 1 : 0) || b.newest.localeCompare(a.newest) || b.files - a.files)
  return out
}
