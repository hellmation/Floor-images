import type { Inventory } from './evidenceLog'

/* Intake of the focal points' evidence. The departments' focal points leave their files in their own shared folder; an
 * evaluator accepts a code's files, and the tool copies them into the same code's folder in the team's evidence folder.
 * The focal points' folder is never changed. What was copied is kept beside the tool's data on the shared folder, so
 * everyone sees the same state: which files are still waiting, which were taken over, by whom and when. */
export interface IntakeFile {
  /** the file as it was in the focal points' folder when it was copied */
  name: string; dir: string; size: number; modified: number
  /** the name it has in the team's folder, and the folder it went to (relative to the team's evidence folder) */
  savedAs: string; to: string
  /** the code's own folder in the team's evidence folder (relative), the one that is linked as evidence on the requirements */
  folder?: string
  at: string; by: string
  /** the same file was already in the team's folder, so nothing was copied */
  already?: boolean
  /** the evaluator looked at the file and did not accept it: nothing was copied (savedAs and to are empty); the reason is what they wrote */
  declined?: boolean; reason?: string
}
export interface Intake { updatedAt: string; codes: Record<string, IntakeFile[]> }
export const emptyIntake = (): Intake => ({ updatedAt: '', codes: {} })
/** A file counts as taken over only while it is exactly the file that was copied: a new version (other size or time) is waiting again. */
export const intakeSig = (f: { name: string; dir: string; size: number; modified: number }) => `${f.dir}/${f.name}|${f.size}|${f.modified}`
export type IntakeState = 'none' | 'waiting' | 'more' | 'done' | 'declined'
export interface IntakeView<F> { state: IntakeState; waiting: F[]; taken: Map<F, IntakeFile>; declined: Map<F, IntakeFile>; last: IntakeFile | null }
/** Where a code stands: nothing received, files waiting, new files since the last transfer, or everything taken over. */
export function intakeOf<F extends { name: string; dir: string; size: number; modified: number }>(files: F[], record: IntakeFile[] | undefined): IntakeView<F> {
  const by = new Map((record || []).map(x => [intakeSig(x), x])); const waiting: F[] = []; const taken = new Map<F, IntakeFile>(); const declined = new Map<F, IntakeFile>()
  for (const f of files) { const hit = by.get(intakeSig(f)); if (!hit) waiting.push(f); else if (hit.declined) declined.set(f, hit); else taken.set(f, hit) }
  const last = (record || []).reduce<IntakeFile | null>((m, x) => !m || x.at > m.at ? x : m, null)
  return { state: !files.length ? 'none' : waiting.length ? (taken.size || declined.size ? 'more' : 'waiting') : taken.size ? 'done' : 'declined', waiting, taken, declined, last }
}
/** Adds newly decided files to the shared record. A copied file is kept as it was first recorded; a file that was not accepted can be decided again (accepted later, or its reason changed).
 *  A decision from before `since` belongs to an earlier cycle: it stays in the record and the new one is added after it. */
export function mergeIntake(disk: Intake | null, add: Record<string, IntakeFile[]>, now: string, since = ''): Intake {
  const out: Intake = { updatedAt: now, codes: { ...(disk?.codes || {}) } }
  for (const [code, list] of Object.entries(add)) { const cur = [...(out.codes[code] || [])]
    for (const x of list) { const i = cur.findIndex(y => y.at >= since && intakeSig(y) === intakeSig(x)); if (i < 0) cur.push(x); else if (cur[i].declined) cur[i] = x }
    out.codes[code] = cur }
  return out
}
/** What everyone can see without opening the focal points' folder: the shared record and the last shared reading of that folder. */
export interface IntakeShared { intake: Intake; focal: Inventory | null }
/** The code's folder in the team's evidence folder, as recorded when its files were taken over. */
export const intakeFolder = (record: IntakeFile[] | undefined): string => { const r = (record || []).filter(x => !x.declined); return [...r].reverse().find(x => x.folder)?.folder || r.map(x => x.to).sort((a, b) => a.length - b.length)[0] || '' }
/** Network path of that folder under the configured evidence root. */
export const intakeFolderPath = (root: string, folder: string) => [root.replace(/[\\/]+$/, ''), ...folder.split(' / ')].join('\\')
