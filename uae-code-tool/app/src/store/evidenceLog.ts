import type { AuditChange, Snapshot } from '../types'
import type { ScanResult } from './evidenceFolder'
import { effective } from './scoring'

/* Change log of the shared evidence folder. Files copied into the folder by hand never pass through the tool, so the
 * only way to notice them is to compare one reading of the folder with the reading before it. The previous reading
 * (the "inventory") is kept beside the tool's data on the shared folder, so everyone compares against the same one and
 * a change is recorded once, by whoever's tool sees it first.
 * What a browser can know about a file is its name, size and last-modified time — not who put it there, and not when it
 * was copied (copying keeps the old modified time). So an entry says when the change was FIRST SEEN and the reading
 * before that; the file appeared somewhere between the two. */
export interface InvFile { name: string; dir: string; size: number; modified: number; codeId: string | null; /** when the tool first saw the file; absent for files already there at the first reading */ seen?: string }
/** `gone`: files that were removed, kept with the time their removal was noticed, so a file that comes back later is recognised as a return. */
export interface Inventory { root: string; at: string; firstAt: string; /** set on the focal points' folder, so its last reading can be found without knowing the folder's name */ role?: 'focal'; files: InvFile[]; gone?: (InvFile & { goneAt: string })[] }
export type Inventories = Record<string, Inventory>
export const invKey = (f: { dir: string; name: string }) => f.dir + '/' + f.name
const MAX = 400
const stamp = (ms: number) => { if (!ms) return '—'; const d = new Date(ms); const p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}` }
const size = (b: number) => b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : b >= 1024 ? Math.round(b / 1024) + ' KB' : b + ' B'
const facts = (f: { size: number; modified: number }) => `${size(f.size)} · ${stamp(f.modified)}`

export interface FolderDiff { inv: Inventory; changes: AuditChange[]; added: InvFile[]; removed: InvFile[]; modified: InvFile[]; first: boolean }
const ext = (n: string) => { const i = n.lastIndexOf('.'); return i > 0 ? n.slice(i + 1).toLowerCase() : '' }
/** Compares a fresh reading with the stored inventory. Returns the new inventory (first-seen times carried over) and the
 *  differences as change-log lines:
 *  - a new file (marked when the code is already approved), a removed file, a file whose size or modified time changed;
 *  - a rename or a move: a file that disappeared and one that appeared with the same size, modified time and type are the same file;
 *  - a return: a file that was removed earlier and is there again, said to be the same file or a different one. */
export function diffInventory(base: Inventory | null, cur: ScanResult, snap: Snapshot, cycleId: string): FolderDiff {
  const now = cur.at; const old = new Map((base?.files || []).map(f => [invKey(f), f])); const seenNow = new Set(cur.files.map(invKey))
  const files: InvFile[] = []; const added: InvFile[] = [], modified: InvFile[] = []; const changes: AuditChange[] = []
  const approvedAt = (code: string | null) => { if (!code || !cycleId) return ''; const r = snap.reviews.cycles?.[cycleId]?.[code]; return r && effective(snap, cycleId, code).state === 'approved' ? r.reviewedAt : '' }
  const sub = (f: { dir: string; codeId: string | null }) => { const cd = f.codeId ? cur.codeFolders[f.codeId] : ''; const d = f.dir || ''; return cd && d.startsWith(cd + ' / ') ? d.slice(cd.length + 3) : (f.codeId ? '' : d) }
  const named = (f: { name: string; dir: string; codeId: string | null }) => `${f.name}${sub(f) ? `  (${sub(f)})` : ''}`
  const on = (c: AuditChange, code: string | null) => { if (code) c.on = 'c:' + code; return c }
  /* files that left and files that arrived; a pair with the same size, modified time and type is one file that was renamed or moved */
  const left = base ? base.files.filter(f => !seenNow.has(invKey(f))) : []; const arrived = base ? cur.files.filter(f => !old.has(invKey(f))) : []
  const sig = (f: { size: number; modified: number; name: string }) => `${f.size}|${f.modified}|${ext(f.name)}`
  const bySig = (xs: { size: number; modified: number; name: string }[]) => { const m = new Map<string, number>(); for (const x of xs) m.set(sig(x), (m.get(sig(x)) || 0) + 1); return m }
  const nl = bySig(left), na = bySig(arrived); const pair = new Map<string, InvFile>()   // key of the arrived file -> the file it used to be
  for (const a of arrived) { const s = sig(a); if (a.size > 0 && nl.get(s) === 1 && na.get(s) === 1) pair.set(invKey(a), left.find(l => sig(l) === s) as InvFile) }
  const paired = new Set([...pair.values()].map(invKey)); const gone = new Map((base?.gone || []).map(g => [invKey(g), g]))
  for (const f of cur.files) { const k = invKey(f); const o = old.get(k); const was = pair.get(k)
    const rec: InvFile = { name: f.name, dir: f.dir, size: f.size, modified: f.modified, codeId: f.codeId, ...(o ? (o.seen ? { seen: o.seen } : {}) : was ? (was.seen ? { seen: was.seen } : {}) : base ? { seen: now } : {}) }
    files.push(rec); if (!base) continue
    if (o) { if (o.size !== f.size || o.modified !== f.modified) { modified.push(rec); changes.push(on({ f: 'folder.modify', from: `[${facts(o)}]`, to: `[${facts(f)}]`, note: f.name }, f.codeId)) } continue }
    if (was) { modified.push(rec)
      changes.push(on(was.dir === f.dir ? { f: 'folder.rename', from: was.name, to: f.name } : { f: 'folder.move', from: `${was.codeId && was.codeId !== f.codeId ? was.codeId + ' · ' : ''}${was.dir || '/'} / ${was.name}`, to: `${f.dir || '/'} / ${f.name}` }, f.codeId)); continue }
    added.push(rec); const back = gone.get(k); const ap = approvedAt(f.codeId)
    if (back) { gone.delete(k); const sameFile = back.size === f.size && back.modified === f.modified
      changes.push(on({ f: sameFile ? 'folder.back' : 'folder.backNew', from: `[${facts(back)}]  ✕ ${back.goneAt.slice(0, 16).replace('T', ' ')}`, to: `[${facts(f)}]`, note: named(f) }, f.codeId)) }
    else { const c: AuditChange = on({ f: ap ? 'folder.late' : 'folder.add', to: `${named(f)}  [${facts(f)}]` }, f.codeId); if (ap) c.note = ap.slice(0, 10); changes.push(c) } }
  const removed = left.filter(f => !paired.has(invKey(f)))
  for (const f of removed) { const c = on({ f: 'folder.remove', from: `${f.name}  [${facts(f)}]` }, f.codeId); if (!f.codeId && f.dir) c.note = f.dir; changes.push(c); gone.set(invKey(f), { ...f, goneAt: now }) }
  const extra = changes.length - MAX; const kept = extra > 0 ? [...changes.slice(0, MAX), { f: 'folder.more', to: String(extra) } as AuditChange] : changes
  return { inv: { root: cur.root, at: now, firstAt: base?.firstAt || now, files, gone: [...gone.values()].slice(-2000) }, changes: kept, added, removed, modified, first: !base }
}
