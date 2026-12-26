import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { AnswersFile, AuditEntry, CodeAnswer, Config, Lang, ReviewsFile, Snapshot, User } from '../types'
import { FolderAdapter, LocalAdapter, ConflictError, ReadOnlyError, mergeAnswers, hasFolderApi, loadHandle, storeHandle, type StorageAdapter } from './storage'
import { now, effective, departmentOf } from './scoring'
import { diffConfig, diffAnswer, diffReviews } from './auditDiff'
import { diffInventory, type FolderDiff } from './evidenceLog'
import type { ScanResult } from './evidenceFolder'
import { intakeFor } from './cycles'
import { emptyIntake, mergeIntake, type IntakeFile, type IntakeShared } from './intake'
import { t as tr, type Key } from '../i18n'

type Theme = 'light' | 'dark' | 'system'
interface Ctx {
  lang: Lang; setLang: (l: Lang) => void; t: (k: Key) => string
  theme: Theme; setTheme: (t: Theme) => void
  adapter: StorageAdapter | null; snap: Snapshot | null; loading: boolean; error: string | null; lastSync: string | null
  user: User | null; setUserId: (id: string | null) => void
  cycleId: string | null; setCycleId: (id: string) => void
  /** the cycle this person was just moved to because the administrator made it the current one; null once seen */
  movedTo: string | null; clearMoved: () => void
  isAdmin: boolean
  canReview: boolean
  connectFolder: () => Promise<boolean>; reconnect: () => Promise<boolean>; useLocal: () => void; refresh: () => Promise<void>; needsReconnect: boolean
  saveConfig: (c: Config, audit?: string) => Promise<void>
  /** Resolves with the stored (merged) answer for that code; it differs from `a` only if a newer copy already existed on disk. */
  saveMyAnswer: (cycleId: string, codeId: string, a: CodeAnswer, action?: string) => Promise<CodeAnswer | undefined>
  saveMyNote: (codeId: string, text: string) => Promise<void>
  /** The owner's choice of responsible department for a code they are assigned to (null clears it back to the configured default). */
  saveMyDepartment: (codeId: string, deptId: string | null) => Promise<void>
  saveReviews: (r: ReviewsFile, audit?: string) => Promise<void>
  /** Compares a reading of the evidence folder with the shared previous one, logs what appeared, disappeared or changed, and keeps the new reading. */
  recordFolderScan: (r: ScanResult, role?: 'focal') => Promise<FolderDiff | null>
  /** The focal points' files taken over so far and the last shared reading of their folder. Read on demand by the pages that show it, never at start-up. */
  intake: IntakeShared | null
  loadIntake: (maxAgeMs?: number) => Promise<IntakeShared | null>
  /** Records files copied from the focal points' folder (`from`) into the team's folder (`to`) and writes them to the change log. */
  recordIntake: (add: Record<string, IntakeFile[]>, from: string, to: string) => Promise<void>
  myAnswers: AnswersFile | null
}
const C = createContext<Ctx>(null as unknown as Ctx)
export const useApp = () => useContext(C)

const ls = { get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* ignore */ } } }
/* The chosen person lives only for the current tab: every fresh open starts on the landing page. */
const ss = { get: (k: string) => { try { return sessionStorage.getItem(k) } catch { return null } }, set: (k: string, v: string) => { try { sessionStorage.setItem(k, v) } catch { /* ignore */ } } }

/** Unsaved answers, an open dialog or a half-written text: the page must not change under the person. */
const editing = () => { if (window.__dirty?.() || document.querySelector('[role="dialog"]')) return true; const el = document.activeElement; return el instanceof HTMLTextAreaElement && !!el.value.trim() }

export function AppProvider({ children }: { children: ReactNode }) {
  const [lang, setLangS] = useState<Lang>((ls.get('lang') as Lang) || 'ar')
  const [theme, setThemeS] = useState<Theme>((ls.get('theme') as Theme) || 'system')
  const [adapter, setAdapter] = useState<StorageAdapter | null>(null)
  const [snap, setSnap] = useState<Snapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [lastSync, setLastSync] = useState<string | null>(null)
  const [userId, setUserIdS] = useState<string | null>(ss.get('userId'))
  const [cycleId, setCycleIdS] = useState<string | null>(ls.get('cycleId'))
  const [needsReconnect, setNeedsReconnect] = useState(false)
  const handleRef = useRef<FileSystemDirectoryHandle | null>(null)

  useEffect(() => { document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; ls.set('lang', lang) }, [lang])
  useEffect(() => {
    const dark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.classList.toggle('dark', dark); ls.set('theme', theme)
  }, [theme])

  /** All writes go through one queue so two quick saves (answer + note, or two admin edits) can never race each other. */
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const writeSeq = useRef(0); const pending = useRef(0)
  /** Lost folder permission: ask the browser once (works while the click that triggered the save is still "live"), else show the reconnect banner. */
  const withPerm = useCallback(async <T,>(fn: () => Promise<T>): Promise<T> => {
    try { return await fn() }
    catch (e) {
      const n = (e as DOMException)?.name
      if ((n === 'NotAllowedError' || n === 'SecurityError') && handleRef.current) {
        const p = await (handleRef.current as unknown as { requestPermission: (o: { mode: string }) => Promise<string> }).requestPermission({ mode: 'readwrite' }).catch(() => 'denied')
        if (p === 'granted') return fn()
        setNeedsReconnect(true)
      }
      throw e
    }
  }, [])
  const enqueue = useCallback(<T,>(fn: () => Promise<T>): Promise<T> => {
    pending.current++
    const run = () => withPerm(fn).finally(() => { pending.current--; writeSeq.current++ })
    const p = queue.current.then(run, run); queue.current = p.catch(() => undefined); return p
  }, [withPerm])
  /** The authoritative copy of the current person's answers file (updated synchronously after every write). */
  const myFileRef = useRef<AnswersFile | null>(null)
  const userIdRef = useRef<string | null>(null)

  const load = useCallback(async (ad: StorageAdapter): Promise<void> => {
    setLoading(true); setError(null)
    const seq = writeSeq.current
    try {
      const s = await ad.load()
      // a write landed while this read was in progress: what we read may predate it, so read again instead of publishing it
      if (writeSeq.current !== seq) { setLoading(false); return load(ad) }
      const me = userIdRef.current
      if (me && myFileRef.current?.userId === me) s.answers[me] = mergeAnswers(s.answers[me] || null, myFileRef.current)
      // never let a slower read roll back a newer config/reviews copy already in memory
      setSnap(prev => prev ? { ...s, config: (prev.config.updatedAt || '') > (s.config.updatedAt || '') ? prev.config : s.config, reviews: (prev.reviews.updatedAt || '') > (s.reviews.updatedAt || '') ? prev.reviews : s.reviews } : s)
      setLastSync(now())
    }
    catch (e) { const name = (e as DOMException)?.name; if (name === 'NotAllowedError' || name === 'SecurityError') setNeedsReconnect(true); setError(String((e as Error)?.message || e)) }
    finally { setLoading(false) }
  }, [])

  // boot: try the stored folder handle, else wait for user action
  useEffect(() => {
    (async () => {
      const h = hasFolderApi() ? await loadHandle() : null
      if (h) {
        handleRef.current = h
        const perm = await (h as unknown as { queryPermission: (o: { mode: string }) => Promise<string> }).queryPermission({ mode: 'readwrite' })
        if (perm === 'granted') { const ad = new FolderAdapter(h); setAdapter(ad); await load(ad); return }
        setNeedsReconnect(true)
      } else if (ls.get('mode') === 'local') { const ad = new LocalAdapter(); setAdapter(ad); await load(ad); return }
      setLoading(false)
    })()
  }, [load])

  /** Picks the shared folder. When called from local mode, local data is copied into the folder if the folder is still empty. Returns true when a copy happened. */
  const connectFolder = useCallback(async () => {
    const h = await (window as unknown as { showDirectoryPicker: (o: { mode: string }) => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker({ mode: 'readwrite' })
    const ad = new FolderAdapter(h)
    let migrated = false
    if (adapter instanceof LocalAdapter && snap && Object.keys(snap.answers).length && await ad.isEmpty()) { await ad.importSnapshot(snap); migrated = true }
    await storeHandle(h); handleRef.current = h; ls.set('mode', 'folder')
    setAdapter(ad); setNeedsReconnect(false); await load(ad)
    return migrated
  }, [load, adapter, snap])
  const reconnect = useCallback(async () => {
    const h = handleRef.current; if (!h) return false
    const p = await (h as unknown as { requestPermission: (o: { mode: string }) => Promise<string> }).requestPermission({ mode: 'readwrite' })
    if (p !== 'granted') return false
    const ad = new FolderAdapter(h); setAdapter(ad); setNeedsReconnect(false); await load(ad); return true
  }, [load])
  const useLocal = useCallback(() => { ls.set('mode', 'local'); const ad = new LocalAdapter(); setAdapter(ad); setNeedsReconnect(false); load(ad) }, [load])
  const refresh = useCallback(async () => { if (adapter) await load(adapter) }, [adapter, load])

  // periodic refresh so evaluators see each other's progress (skipped while a write is in flight or the tab is hidden)
  useEffect(() => { if (!adapter) return; const id = setInterval(() => { if (!pending.current && !document.hidden && !document.documentElement.classList.contains('intro-presenting')) load(adapter) }, 90000); return () => clearInterval(id) }, [adapter, load])

  const user = useMemo(() => snap?.config.users.find(u => u.id === userId) || null, [snap, userId])
  const isAdmin = user?.role === 'admin'
  const canReview = isAdmin || user?.role === 'reviewer'
  const effCycle = cycleId && snap?.config.cycles.some(c => c.id === cycleId) ? cycleId : (snap?.config.currentCycleId || null)
  /* When the administrator makes another cycle the current one, everyone follows it, whichever cycle their browser had open.
   * Someone in the middle of an edit is moved only after they save or leave it. A cycle chosen by hand afterwards stays chosen. */
  const curCycle = snap && snap.config.cycles.some(c => c.id === snap.config.currentCycleId) ? snap.config.currentCycleId : null
  const [followed, setFollowed] = useState<string | null>(ls.get('cycleFollowed')); const [movedTo, setMovedTo] = useState<string | null>(null)
  useLayoutEffect(() => { if (!curCycle || followed === curCycle || editing()) return
    setFollowed(curCycle); ls.set('cycleFollowed', curCycle)
    if (effCycle !== curCycle) { setCycleIdS(curCycle); ls.set('cycleId', curCycle); setMovedTo(curCycle) } }, [snap, curCycle, followed, effCycle])
  /* the cycle is one choice for every open window of the tool in this browser */
  useEffect(() => { const f = (e: StorageEvent) => { if (e.key !== 'cycleId' || !e.newValue || editing()) return; const cur = snapRef.current?.config.currentCycleId || null; if (cur) setFollowed(cur); setCycleIdS(e.newValue); setMovedTo(null) }
    window.addEventListener('storage', f); return () => window.removeEventListener('storage', f) }, [])
  // remember the resolved cycle
  useEffect(() => { if (effCycle && effCycle !== cycleId) { setCycleIdS(effCycle); ls.set('cycleId', effCycle) } }, [effCycle, cycleId])
  useEffect(() => { userIdRef.current = userId }, [userId])

  const audit = useCallback(async (entries: AuditEntry[]) => { if (!adapter) return; try { await enqueue(() => adapter.appendAudit(entries, userId || 'unknown')); setSnap(s => s ? { ...s, audit: [...s.audit, ...entries] } : s) } catch { /* the log is informational; never block a save */ } }, [adapter, userId, enqueue])

  /* Every save below records what changed, from what to what, worked out here from the stored copy (see auditDiff). */
  const where = () => { try { return (location.hash.replace(/^#\/?/, '').split('?')[0] || 'home') } catch { return '' } }
  const saveConfig = useCallback(async (c: Config, a?: string) => {
    if (!adapter) return; const expected = snap?.config.updatedAt; c.updatedAt = now()
    const changes = snap ? diffConfig(snap.config, c) : []
    try { await enqueue(() => adapter.saveConfig(c, expected)) }
    catch (e) { if (e instanceof ConflictError) { await load(adapter); throw new Error(tr(lang, 'configConflict')) } if (e instanceof ReadOnlyError) { setError(e.message); throw new Error(tr(lang, 'readOnlyData')) } throw e }
    setSnap(s => s ? { ...s, config: c } : s)
    if (a || changes.length) await audit([{ at: now(), by: userId || '?', action: 'config', target: a || '', page: where(), ...(changes.length ? { changes } : {}) }])
  }, [adapter, audit, userId, snap, enqueue, load, lang])

  /** Write the current person's file: build from the latest known copy, merge on disk, then publish the merged result. */
  const snapRef = useRef<Snapshot | null>(null); snapRef.current = snap
  const writeMine = useCallback(async (patch: (file: AnswersFile) => AnswersFile) => {
    if (!adapter || !userId) throw new Error('not connected')
    try {
      return await enqueue(async () => {
        const kept = myFileRef.current?.userId === userId ? myFileRef.current : null   // the copy kept from an earlier save belongs to whoever was signed in then
        const base: AnswersFile = kept || snapRef.current?.answers[userId] || { userId, updatedAt: now(), cycles: {} }
        const merged = await adapter.saveAnswers(patch(base), base)
        myFileRef.current = merged
        setSnap(s => s ? { ...s, answers: { ...s.answers, [userId]: merged } } : s)
        return merged
      })
    } catch (e) { if (e instanceof ReadOnlyError) { setError(e.message); throw new Error(tr(lang, 'readOnlyData')) } throw e }
  }, [adapter, userId, enqueue, lang])

  const saveMyNote = useCallback(async (codeId: string, text: string) => {
    // an empty text is kept as a tombstone so a deletion also wins the merge with an older copy on disk
    await writeMine(file => ({ ...file, updatedAt: now(), notes: { ...(file.notes || {}), [codeId]: { text, updatedAt: now() } } }))
  }, [writeMine])

  const saveMyDepartment = useCallback(async (codeId: string, deptId: string | null) => {
    const s0 = snapRef.current; const cy0 = effCycle || s0?.config.currentCycleId || ''; const before = s0 ? departmentOf(s0, cy0, codeId) : null
    const merged = await writeMine(file => { const departments = { ...(file.departments || {}) }; if (deptId) departments[codeId] = deptId; else delete departments[codeId]; return { ...file, updatedAt: now(), departments } })
    const after = s0 && userId ? departmentOf({ ...s0, answers: { ...s0.answers, [userId]: merged } }, cy0, codeId) : deptId
    if (s0 && (before || '') !== (after || '')) { const nm = (id?: string | null) => s0.config.departments.find(d => d.id === id)?.name_ar
      void audit([{ at: now(), by: userId || '?', action: 'department', target: codeId, page: where(), changes: [{ f: 'code.dept', on: 'c:' + codeId, from: before || null, to: after || null, k: 'dept', fl: nm(before), tl: nm(after) }] }]) }
  }, [writeMine, audit, userId, effCycle])

  const saveMyAnswer = useCallback(async (cy: string, codeId: string, a: CodeAnswer, action?: string) => {
    const s0 = snapRef.current; const mineBefore = ((myFileRef.current?.userId === userId ? myFileRef.current : null) || (userId ? s0?.answers[userId] : null))?.cycles?.[cy]?.[codeId] || null
    const before = s0 ? effective(s0, cy, codeId).state : 'none'
    const changes = s0 ? diffAnswer(codeId, mineBefore, a, before, s0.config) : []
    const merged = await writeMine(file => ({ ...file, updatedAt: now(), cycles: { ...file.cycles, [cy]: { ...(file.cycles[cy] || {}), [codeId]: a } } }))
    if (changes.length || action || a.state === 'submitted') void audit([{ at: now(), by: userId || '?', action: action || (a.state === 'submitted' ? 'submit' : 'save'), target: `${cy}/${codeId}`, page: where(), ...(changes.length ? { changes } : {}) }]) // never delays the save; a save that changed nothing is not logged
    return merged.cycles?.[cy]?.[codeId]
  }, [writeMine, audit, userId])

  const saveReviews = useCallback(async (r: ReviewsFile, a?: string) => {
    if (!adapter) return; const expected = snap?.reviews.updatedAt ?? ''; r.updatedAt = now()
    const changes = snap ? diffReviews(snap, r) : []
    try { await enqueue(() => adapter.saveReviews(r, expected)) }
    catch (e) { if (e instanceof ConflictError) { await load(adapter); throw new Error(tr(lang, 'reviewConflict')) } if (e instanceof ReadOnlyError) { setError(e.message); throw new Error(tr(lang, 'readOnlyData')) } throw e }
    setSnap(s => s ? { ...s, reviews: r } : s)
    if (a || changes.length) await audit([{ at: now(), by: userId || '?', action: 'review', target: a || '', page: where(), ...(changes.length ? { changes } : {}) }])
  }, [adapter, audit, userId, enqueue, snap, load, lang])

  const recordFolderScan = useCallback(async (r: ScanResult, role?: 'focal'): Promise<FolderDiff | null> => {
    const s0 = snapRef.current; if (!adapter || !s0) return null
    try {
      const d = await enqueue(async () => { const all = await adapter.readInventories(); const d0 = diffInventory(all[r.root] || null, r, s0, effCycle || s0.config.currentCycleId || '')
        if (role) d0.inv.role = role
        if (!adapter.readOnly) await adapter.writeInventories({ ...all, [r.root]: d0.inv }); if (role) setIntake(v => v ? { ...v, focal: d0.inv } : v); return { d0, prevAt: all[r.root]?.at || '' } })
      if (d.d0.changes.length && !adapter.readOnly) await audit([{ at: r.at, by: userId || '?', action: 'evidence-folder', target: r.root, detail: d.prevAt, page: where(), changes: d.d0.changes }])
      return d.d0
    } catch { return null }   // the folder log is informational: a failed write never breaks the archive
  }, [adapter, audit, userId, enqueue, effCycle])

  const [intakeAll, setIntake] = useState<IntakeShared | null>(null)
  const since = snap?.config.cycles.find(c => c.id === effCycle)?.intakeSince; const sinceRef = useRef(since); sinceRef.current = since
  const seenBy = useRef((v: IntakeShared | null) => v); seenBy.current = v => intakeFor(v, snap?.config, effCycle)
  const intake = useMemo(() => intakeFor(intakeAll, snap?.config, effCycle), [intakeAll, snap?.config, effCycle])
  const intakeRead = useRef<{ at: number; v: IntakeShared | null }>({ at: 0, v: null })
  const loadIntake = useCallback(async (maxAgeMs = 0): Promise<IntakeShared | null> => {
    if (!adapter) return null
    if (maxAgeMs && intakeRead.current.v && Date.now() - intakeRead.current.at < maxAgeMs) return seenBy.current(intakeRead.current.v)
    try { const v = await enqueue(async () => { const [rec, all] = await Promise.all([adapter.readIntake(), adapter.readInventories()])
        const focal = Object.values(all).filter(x => x.role === 'focal').sort((a, b) => b.at.localeCompare(a.at))[0] || null
        return { intake: rec && rec.codes ? rec : emptyIntake(), focal } })
      intakeRead.current = { at: Date.now(), v }; setIntake(v); return seenBy.current(v) } catch { return null }
  }, [adapter, enqueue])
  const recordIntake = useCallback(async (add: Record<string, IntakeFile[]>, from: string, to: string) => {
    if (!adapter) return; const at = now()
    const merged = await enqueue(async () => { const m = mergeIntake(await adapter.readIntake(), add, at, sinceRef.current); await adapter.writeIntake(m); return m })
    setIntake(v => ({ intake: merged, focal: v?.focal || null }))
    const facts = (f: IntakeFile) => { const d = new Date(f.modified); const p = (n: number) => String(n).padStart(2, '0'); const b = f.size
      return `${b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : b >= 1024 ? Math.round(b / 1024) + ' KB' : b + ' B'} · ${f.modified ? `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}` : '—'}` }
    const changes = Object.entries(add).flatMap(([code, list]) => list.map(f => ({ f: f.declined ? 'intake.decline' : f.already ? 'intake.same' : 'intake.copy', on: 'c:' + code, from: `${f.name}  [${facts(f)}]`, to: f.declined ? (f.reason || '') : `${f.to} / ${f.savedAs}` })))
    if (changes.length) await audit([{ at, by: userId || '?', action: 'evidence-intake', target: from, detail: to, page: where(), changes: changes.length > 400 ? [...changes.slice(0, 400), { f: 'folder.more', to: String(changes.length - 400) }] : changes }])
  }, [adapter, audit, userId, enqueue])

  const value: Ctx = {
    lang, setLang: setLangS, t: (k) => tr(lang, k), theme, setTheme: setThemeS,
    adapter, snap, loading, error, lastSync, user, setUserId: (id) => { setUserIdS(id); ss.set('userId', id || ''); if (id) ls.set('lastUserId', id) },
    cycleId: effCycle, setCycleId: (id) => { setCycleIdS(id); ls.set('cycleId', id); setMovedTo(null); const cur = snapRef.current?.config.currentCycleId; if (cur) { setFollowed(cur); ls.set('cycleFollowed', cur) } }, movedTo, clearMoved: () => setMovedTo(null), isAdmin, canReview,
    connectFolder, reconnect, useLocal, refresh, needsReconnect, saveConfig, saveMyAnswer, saveMyNote, saveMyDepartment, saveReviews, recordFolderScan, intake, loadIntake, recordIntake,
    myAnswers: userId && snap ? snap.answers[userId] || null : null,
  }
  return <C.Provider value={value}>{children}</C.Provider>
}
