import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useApp } from '../store/state'
import { Calc } from '../components/Calc'
import { DeptFolders } from '../components/DeptFolders'
import { useViewState } from '../store/viewState'
import { master, departmentOf, deptName, sortIds, effective, codeById, pillarById, now, assigneeOf, uid, partnersOf, partnerName } from '../store/scoring'
import { Partners } from '../components/Partners'
import { normaliseUrl } from './CodeView'
import type { ItemAnswer, ReviewsFile } from '../types'
import { intakeOf, intakeFolderPath, intakeSig, type IntakeFile } from '../store/intake'
import { AuditLog } from '../components/AuditLog'
import { DEFAULT_EVIDENCE_ROOT, DEFAULT_FOCAL_ROOT, evidenceSupported, linkEvidenceRoot, linkFocalRoot, focalRootReady, focalRootState, pickFolderToScan, scanEvidence, rememberScan, recallScan, openScannedFile, canOpenScanned, evidenceRootReady, evidenceRootState, canReadDir, scanFileKey, scannedFile, copyIntoCodeFolder, type DirCache, type Known, type ScanResult, type ScanFile, type FileKind } from '../store/evidenceFolder'
import { pick, pickDesc } from '../i18n'
import { decidedIn, filesSpan, inSpan } from '../store/cycles'
import { PageHeader, Empty, fmtDate, fmtPct, useToast, errMsg, CountUp, InfoTip, Modal } from '../components/ui'
import { FilterBar, FilterChip, FilterSearch, FilterTabs } from '../components/filters'
import { SavedViews } from '../components/SavedViews'
import { Ring } from '../components/charts'
import { Icon, type IconName } from '../components/icons'
import { norm } from '../components/Shell'

/* Evidence archive: what is in the shared evidence folder right now — per code, per department and per pillar — read
 * straight from the folder. It answers two questions: how many code folders hold evidence and how many are still empty,
 * and exactly which files sit in each code's folder. Nothing is read until the person presses Scan; the last inventory
 * is kept on this computer. */
/* The page serves two folders: the team's own evidence folder ("team") and the folder where the departments' focal points
 * leave their evidence ("focal"). Each keeps its own last reading, folder link and first-seen times for this tab. */
export type ArchiveSource = 'team' | 'focal'
type Mem = { scan: ScanResult | null; dir: FileSystemDirectoryHandle | null; known: Known | null }
const mem: Record<ArchiveSource, Mem> = { team: { scan: null, dir: null, known: null }, focal: { scan: null, dir: null, known: null } }
let scanning = false; let transferring = false
/** Re-reads the focal points' folder without showing anything, only when this computer already has permission and no reading or transfer is under way. Null when nothing (or not everything) was read. */
export async function quietFocalRead(knownRoot = ''): Promise<ScanResult | null> {
  if (scanning || transferring) return null
  const M = mem.focal; const dir = M.dir && await canReadDir(M.dir) ? M.dir : await focalRootReady()
  if (!dir || scanning || transferring || (M.scan && M.scan.root !== dir.name)) return null
  /* another folder linked by mistake on one computer must not become everybody's numbers */
  if (dir.name !== knownRoot && dir.name !== DEFAULT_FOCAL_ROOT.split(/[\\/]/).pop()) return null
  scanning = true
  try { const r = await scanEvidence(dir, master.codes.map(c => c.id), master.pillars.map(x => x.id)); if (r.partial) return null; M.dir = dir; M.scan = r; void rememberScan(r, 'scan:focal'); return r }
  catch { return null } finally { scanning = false }
}
const OWNER_PS = [`$out = Join-Path ([Environment]::GetFolderPath('Desktop')) ('evidence-file-owners_' + (Get-Date -Format 'yyyy-MM-dd_HHmm') + '.csv')`,
  `Get-ChildItem -LiteralPath (Get-Location) -Recurse -File | Select-Object @{n='Folder';e={$_.DirectoryName.Substring((Get-Location).Path.Length).TrimStart('\\')}}, Name, @{n='Owner (copied by)';e={(Get-Acl -LiteralPath $_.FullName).Owner}}, @{n='Copied here (created)';e={$_.CreationTime.ToString('yyyy-MM-dd HH:mm:ss')}}, @{n='Last modified';e={$_.LastWriteTime.ToString('yyyy-MM-dd HH:mm:ss')}}, @{n='Size (bytes)';e={$_.Length}} | Sort-Object 'Copied here (created)' -Descending | Export-Csv -LiteralPath $out -NoTypeInformation -Encoding UTF8`,
  `Write-Host ('Saved: ' + $out)`].join('\r\n')
const AUTO_KEY = 'uae-code-tool:evidence-auto', AUTO_EVERY = 3 * 60 * 1000
const autoPref = () => { try { return localStorage.getItem(AUTO_KEY) !== '0' } catch { return true } }

const KINDS: { k: FileKind; short: string; ar: string; en: string; color: string }[] = [
  { k: 'pdf', short: 'PDF', ar: 'PDF', en: 'PDF', color: '#c0392b' }, { k: 'word', short: 'DOC', ar: 'Word', en: 'Word', color: '#2b579a' }, { k: 'excel', short: 'XLS', ar: 'Excel', en: 'Excel', color: '#217346' },
  { k: 'ppt', short: 'PPT', ar: 'PowerPoint', en: 'PowerPoint', color: '#d0562b' }, { k: 'image', short: 'IMG', ar: 'صور', en: 'Images', color: '#8e44ad' }, { k: 'mail', short: 'MAIL', ar: 'بريد إلكتروني', en: 'Email', color: '#0f7b8a' },
  { k: 'media', short: 'AV', ar: 'صوت وفيديو', en: 'Audio & video', color: '#b7791f' }, { k: 'zip', short: 'ZIP', ar: 'ملفات مضغوطة', en: 'Archives', color: '#5b6472' }, { k: 'text', short: 'TXT', ar: 'نصوص', en: 'Text', color: '#3f7d6e' },
  { k: 'link', short: 'LNK', ar: 'اختصارات', en: 'Shortcuts', color: '#94a3b8' }, { k: 'other', short: 'ETC', ar: 'أخرى', en: 'Other', color: '#a8a29e' },
]
const KIND = new Map(KINDS.map(x => [x.k, x]))
const fmtSize = (b: number) => b >= 1073741824 ? (b / 1073741824).toFixed(1) + ' GB' : b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : b >= 1024 ? Math.round(b / 1024) + ' KB' : b + ' B'
type Flag = 'has' | 'empty' | 'nofolder'
const PAGE = 250

export default function Evidence({ source = 'team' }: { source?: ArchiveSource }) {
  const { t, lang, snap, cycleId, user, isAdmin, recordFolderScan, intake, loadIntake, recordIntake, saveMyAnswer, saveReviews } = useApp(); const cfg = snap!.config; const cy = cycleId!; const toast = useToast()
  const L = (ar: string, en: string) => lang === 'ar' ? ar : en
  const M = mem[source]; const isFocal = source === 'focal'; const scanKey = isFocal ? 'scan:focal' : 'scan'
  /* what each folder is called on screen, the path people should pick, and how its link is kept */
  const S = isFocal
    ? { title: t('evArchiveFocal'), folder: L('مجلد منسقي الإدارات', 'the focal points\' folder'), path: DEFAULT_FOCAL_ROOT, sub: L('ما وضعه منسقو الإدارات في مجلدهم المشترك: كم مجلدًا وصله ملفات وكم مجلدًا ما زال فارغًا، وأسماء الملفات في مجلد كل كود.', 'What the departments\' focal points have put in their shared folder: how many folders received files, how many are still empty, and the file names in each code folder.'),
        scanBtn: L('فحص مجلد المنسقين', 'Scan the focal points\' folder'), link: linkFocalRoot, state: focalRootState, ready: focalRootReady }
    : { title: t('evArchive'), folder: L('مجلد أدلة فريق تطوير الخدمات', 'the Service Development evidence folder'), path: cfg.settings.evidenceRoot || DEFAULT_EVIDENCE_ROOT, sub: L('مجلد الأدلة المعتمد لدى الفريق: كم مجلدًا فيه أدلة وكم مجلدًا ما زال فارغًا، وأسماء الملفات الموجودة في مجلد كل كود.', 'The team\'s own evidence folder: how many folders hold evidence, how many are still empty, and the names of the files in each code folder.'),
        scanBtn: L('فحص مجلد الأدلة', 'Scan the evidence folder'), link: linkEvidenceRoot, state: evidenceRootState, ready: evidenceRootReady }
  const expected = S.path.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || ''
  const [scanAll, setScan] = useState<ScanResult | null>(M.scan); const [busy, setBusy] = useState<{ n: number; dir: string } | null>(null); const stop = useRef({ now: false })
  /* Automatic refresh: on opening the page, when coming back to the window, and every few minutes while the page is open.
     It only ever re-reads a folder the person already allowed with a click; when the browser wants that click again, a button asks for it. */
  const [auto, setAutoRaw] = useState(autoPref); const [quiet, setQuiet] = useState(false); const [need, setNeed] = useState(false); const [autoErr, setAutoErr] = useState(false)
  const [fresh, setFresh] = useState<Set<string>>(new Set())
  const setAuto = (v: boolean) => { setAutoRaw(v); try { localStorage.setItem(AUTO_KEY, v ? '1' : '0') } catch { /* this visit only */ } }
  const alive = useRef(true); useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const [known, setKnown] = useState<Known | null>(M.known); const seen = known?.seen || null
  /* a finished reading is shown at once, then compared with the shared previous reading: what appeared, disappeared or changed is written to the change log */
  const apply = (r: ScanResult, _prev: ScanResult | null, announce: boolean) => {
    M.scan = r; void rememberScan(r, scanKey); if (alive.current) setScan(r)
    /* an unfinished reading is shown but never saved as the folder's shared record: the files it did not reach would be logged as removed */
    if (r.partial) return
    void recordFolderScan(r, isFocal ? 'focal' : undefined).then(d => { if (!d) return
      M.known = { firstAt: d.inv.firstAt, seen: new Map(d.inv.files.map(f => [scanFileKey(f), f.seen || ''])) }; if (M.scan === r) void rememberScan({ ...r, known: M.known }, scanKey); if (!alive.current) return
      setKnown(M.known); if (d.first) { setFresh(new Set()); return }
      if (d.added.length) setFresh(x => new Set([...x, ...d.added.map(scanFileKey)]))
      const n = d.added.length + d.removed.length + d.modified.length
      if (n && announce) toast(`${L('تغيّر مجلد الأدلة', 'The evidence folder changed')}: ${[d.added.length && `+${d.added.length} ${L('ملف جديد', 'new')}`, d.removed.length && `−${d.removed.length} ${L('محذوف', 'removed')}`, d.modified.length && `${d.modified.length} ${L('معدّل', 'modified')}`].filter(Boolean).join(' · ')} — ${L('سُجّل في سجل التغييرات', 'recorded in the change log')}`, 'ok') })
  }
  const refresh = async () => {
    if (scanning || moving || document.hidden) return   // never re-read the folder in the middle of a transfer
    let dir = M.dir
    if (dir && !(await canReadDir(dir))) { if (alive.current) setNeed(true); return }
    if (!dir) { const st = await S.state(); if (!alive.current) return
      if (st === 'none') return; if (st === 'ask') { setNeed(true); return }
      dir = await S.ready(); if (!dir || (M.scan && M.scan.root !== dir.name)) return }   // a snapshot of another folder is left as it is
    scanning = true; if (alive.current) { setNeed(false); setQuiet(true) }
    try { const r = await scanEvidence(dir, master.codes.map(c => c.id), master.pillars.map(x => x.id)); M.dir = dir; apply(r, M.scan, true); if (alive.current) setAutoErr(false) }
    catch { if (alive.current) setAutoErr(true) } finally { scanning = false; if (alive.current) setQuiet(false) }
  }
  const refreshRef = useRef(refresh); refreshRef.current = refresh
  useEffect(() => { let on = true
    const start = async () => { if (!M.scan) { const r = await recallScan(scanKey); if (on && r && !M.scan) { M.scan = r; setScan(r); if (r.known && !M.known) { M.known = r.known; setKnown(r.known) } } } if (on && autoPref()) void refreshRef.current() }
    void start(); return () => { on = false } }, [])
  useEffect(() => { if (!auto) return
    const id = window.setInterval(() => { void refreshRef.current() }, AUTO_EVERY)
    const seen = () => { if (!document.hidden && (!M.scan || Date.now() - new Date(M.scan.at).getTime() > 60000)) void refreshRef.current() }
    document.addEventListener('visibilitychange', seen); window.addEventListener('focus', seen)
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', seen); window.removeEventListener('focus', seen) } }, [auto])
  const urlP = new URLSearchParams(location.hash.split('?')[1] || ''); const urlQ = urlP.get('q'); const urlIk = urlP.get('ik')
  const fromUrl = { ...(urlQ ? { q: urlQ } : {}), ...(urlP.get('dep') ? { dep: urlP.get('dep')! } : {}), ...(urlP.get('who') ? { who: urlP.get('who')! } : {}), ...(urlIk === 'waiting' || urlIk === 'done' || urlIk === 'declined' ? { ik: urlIk as 'waiting' | 'done' | 'declined' } : {}) }
  const [vs, setVs] = useViewState(isFocal ? 'evidence-focal' : 'evidence2', { p: '', dep: '', st: '' as '' | Flag, q: '', al: '' as '' | 'approvedEmpty' | 'late', ik: '' as '' | 'waiting' | 'done' | 'declined', who: '' }, fromUrl)
  /* opened from a notification: go straight to the list it filtered */
  const jump = useRef(!!urlIk); useEffect(() => { if (jump.current && scanAll) { const id = window.setTimeout(() => { jump.current = false; document.getElementById('ev-list')?.scrollIntoView({ block: 'start' }) }, 350); return () => window.clearTimeout(id) } }, [scanAll])
  const { p, dep, st, q, al, ik, who } = vs
  /* what was taken over from the focal points so far: read when the page opens, shared by everyone */
  useEffect(() => { void loadIntake() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const taken = intake?.intake.codes
  /* the archive reads the selected cycle: the files that reached the folder in it, or were decided on in it */
  const span = useMemo(() => filesSpan(cfg, cy), [cfg, cy]); const [every, setEvery] = useState(false); useEffect(() => setEvery(false), [cy])
  const ofCycle = (f: ScanFile) => !span || every || inSpan(span, known?.seen.get(scanFileKey(f)), known?.firstAt || '') || (!!f.codeId && !!taken?.[f.codeId]?.some(x => !x.declined && decidedIn(span, x.at) && (isFocal ? intakeSig(x) === intakeSig(f) : x.savedAs === f.name)))
  const scan = useMemo(() => scanAll && span && !every ? { ...scanAll, files: scanAll.files.filter(ofCycle) } : scanAll, [scanAll, span, every, known, taken, isFocal]) // eslint-disable-line react-hooks/exhaustive-deps
  const others = scanAll && scan ? scanAll.files.length - scan.files.length : 0; const anyFile = useMemo(() => new Set((scanAll?.files || []).map(f => f.codeId)), [scanAll])
  /* a code's files are accepted by the evaluator the code is assigned to (the administrator may act on any code, as everywhere else) */
  const canAccept = isFocal && !!user && user.role !== 'viewer'; const mayAccept = (owner: string | null) => canAccept && (isAdmin || owner === user!.id)
  const uname = (id: string) => { const u = cfg.users.find(x => x.id === id); return u ? (lang === 'ar' ? u.name_ar : u.name_en) : id }
  const [limit, setLimit] = useState(PAGE)
  useEffect(() => { setLimit(PAGE) }, [p, dep, st, q, al, ik, who])
  const day = (ms: number) => ms ? new Date(ms).toLocaleDateString(lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'
  /* When a file was added. A browser cannot read that from the folder, so it is the first reading that showed the file; for a file the
     tool copied here itself, the time it was copied. `before`: the file was already there at the first reading, so only the latest possible date is known. */
  const addedOf = (f: { dir: string; name: string }, copied?: IntakeFile): { at: string; before: boolean } | null => { const s = known?.seen.get(scanFileKey(f)); if (s === undefined) return null
    return s ? { at: s, before: false } : copied && !copied.already && copied.at < known!.firstAt ? { at: copied.at, before: false } : { at: known!.firstAt, before: true } }
  const addedText = (a: { at: string; before: boolean }) => `${a.before ? L('في أو قبل', 'on or before') + ' ' : ''}${day(new Date(a.at).getTime())}`
  const Dates = ({ f, copied }: { f: ScanFile; copied?: IntakeFile }) => { const a = addedOf(f, copied)
    return <span className="ev-dates"><span className="ev-added" title={a ? `${a.before ? L('كان موجودًا عند أول قراءة للمجلد', 'Already there when the folder was first read') : L('رُصد أول مرة', 'First seen')}: ${fmtDate(a.at, lang)}` : L('يُسجَّل عند القراءة القادمة للمجلد', 'Recorded at the next reading of the folder')}><b>{L('أُضيف', 'Added')}</b> <span className="num">{a ? addedText(a) : '—'}</span></span><span><b>{L('عُدّل', 'Modified')}</b> <span className="num">{day(f.modified)}</span></span></span> }
  const stampLocal = (v: string | number) => { if (!v) return ''; const d = new Date(v); const p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}` }
  const n0 = (x: number) => x.toLocaleString('en')
  const kindName = (k: FileKind) => { const x = KIND.get(k)!; return lang === 'ar' ? x.ar : x.en }

  const run = async (other: boolean) => {
    if (!evidenceSupported()) { toast(L('هذا المتصفح لا يسمح بقراءة المجلدات. استخدم Edge أو Chrome على الكمبيوتر.', 'This browser cannot read folders. Use Edge or Chrome on a computer.'), 'bad'); return }
    try {
      let dir = other ? await pickFolderToScan() : await S.link(); if (!dir) return
      /* the two archives must not be pointed at each other's folder: a folder with another name is confirmed first */
      if (!other && expected && dir.name !== expected && !window.confirm(`${L('اسم المجلد الذي اخترته يختلف عن المتوقع لهذه الصفحة.', 'The folder you chose has a different name from the one expected for this page.')}\n\n${L('اخترت', 'Chosen')}: ${dir.name}\n${L('المتوقع', 'Expected')}: ${expected}\n\n${L('هل تتابع بهذا المجلد؟', 'Continue with this folder?')}`)) { dir = await S.link(true); if (!dir) return }
      if (scanning) return
      scanning = true; setNeed(false); stop.current = { now: false }; setBusy({ n: 0, dir: '' }); let last = 0
      const r = await scanEvidence(dir, master.codes.map(c => c.id), master.pillars.map(x => x.id), (n, d) => { const now = Date.now(); if (now - last > 120) { last = now; setBusy({ n, dir: d }) } }, stop.current)
      M.dir = dir; apply(r, M.scan, true); setAutoErr(false)
      toast(`${r.partial ? L('فحص غير مكتمل', 'Scan not complete') : L('تم الفحص', 'Scan complete')}: ${n0(r.files.length)} ${L('ملف في', 'files in')} ${n0(r.folders)} ${L('مجلد', 'folders')}`, r.partial ? 'bad' : 'ok')
    } catch (e) { if ((e as DOMException)?.name !== 'AbortError') toast(errMsg(e, t), 'bad') } finally { scanning = false; setBusy(null) }
  }

  /* every code with the state of its folder and the files in it */
  const rows = useMemo(() => {
    const by = new Map<string, ScanFile[]>(); if (scan) for (const f of scan.files) if (f.codeId) { const a = by.get(f.codeId); if (a) a.push(f); else by.set(f.codeId, [f]) }
    return master.codes.map(c => { const files = (by.get(c.id) || []).slice().sort((a, b) => a.dir.localeCompare(b.dir) || a.name.localeCompare(b.name, undefined, { numeric: true }))
      const folder = scan?.codeFolders[c.id] || ''; const flag: Flag = files.length ? 'has' : folder ? 'empty' : 'nofolder'
      const e = effective(snap!, cy, c.id); const approvedAt = e.state === 'approved' ? (e.review?.reviewedAt || '') : ''
      const late = approvedAt && seen ? files.filter(f => { const sn = seen.get(scanFileKey(f)); return !!sn && sn > approvedAt }) : []
      const iv = isFocal ? intakeOf(files, taken?.[c.id]) : null
      const fromFocal = !isFocal && taken?.[c.id]?.length ? new Map(files.flatMap(f => { const x = taken[c.id].find(y => !y.declined && y.savedAs === f.name); return x ? [[scanFileKey(f), x] as const] : [] })) : null
      const owner = assigneeOf(c.id, cy, cfg)
      return { c, iv, fromFocal, owner, can: mayAccept(owner), dept: departmentOf(snap!, cy, c.id) || '', files, size: files.reduce((s, f) => s + f.size, 0), folder: folder || files[0]?.dir || '', flag, approvedAt, approvedEmpty: !!approvedAt && files.length === 0 && !anyFile.has(c.id), late: new Set(late.map(scanFileKey)) } }).sort((a, b) => sortIds(a.c.id, b.c.id))
  }, [scan, anyFile, snap, cy, seen, taken, isFocal, user, isAdmin])
  const inTot = useMemo(() => { const g = { waitCodes: 0, waitFiles: 0, doneCodes: 0, doneFiles: 0, noCodes: 0, noFiles: 0 }; for (const r of rows) if (r.iv) { if (r.iv.declined.size) { g.noCodes++; g.noFiles += r.iv.declined.size } if (r.iv.waiting.length) { g.waitCodes++; g.waitFiles += r.iv.waiting.length } if (r.iv.taken.size) { g.doneFiles += r.iv.taken.size; if (!r.iv.waiting.length) g.doneCodes++ } } return g }, [rows])
  const alerts = useMemo(() => ({ approvedEmpty: rows.filter(r => r.approvedEmpty).length, late: rows.filter(r => r.late.size).length, lateFiles: rows.reduce((n, r) => n + r.late.size, 0) }), [rows])
  const loose = useMemo(() => scan ? scan.files.filter(f => !f.codeId) : [], [scan])
  type G = { has: number; empty: number; nofolder: number; files: number }
  const count = (list: typeof rows): G => { const g = { has: 0, empty: 0, nofolder: 0, files: 0 }; for (const r of list) { g[r.flag]++; g.files += r.files.length } return g }
  const tot = useMemo(() => ({ ...count(rows), size: (scan?.files || []).reduce((s, f) => s + f.size, 0), all: scan?.files.length || 0 }), [rows, scan])
  const group = (key: (r: typeof rows[number]) => string) => { const m = new Map<string, typeof rows>(); for (const r of rows) { const k = key(r); const a = m.get(k); if (a) a.push(r); else m.set(k, [r]) } return new Map([...m.entries()].map(([k, v]) => [k, count(v)] as const)) }
  const byPillar = useMemo(() => group(r => r.c.pillar), [rows])
  const byDept = useMemo(() => [...group(r => r.dept || '_none').entries()].sort((a, b) => (a[0] === '_none' ? 1 : 0) - (b[0] === '_none' ? 1 : 0) || (b[1].has + b[1].empty + b[1].nofolder) - (a[1].has + a[1].empty + a[1].nofolder)), [rows])
  const depName = (id: string) => id === '_none' ? L('بدون إدارة', 'No department') : deptName(cfg, id, lang) || id

  const hit = (s: string) => !q || norm(s).includes(norm(q))
  const shown = useMemo(() => rows.filter(r => (!p || r.c.pillar === p) && (!dep || (dep === '_none' ? !r.dept : r.dept === dep)) && (!st || r.flag === st) && (!al || (al === 'late' ? r.late.size > 0 : r.approvedEmpty)) && (!ik || (ik === 'waiting' ? !!r.iv && r.iv.waiting.length > 0 : ik === 'declined' ? !!r.iv && r.iv.declined.size > 0 : r.iv?.state === 'done')) && (!who || r.owner === who)
    && (hit(r.c.id + ' ' + r.c.desc_ar + ' ' + r.c.desc_en) || r.files.some(f => hit(f.name)))), [rows, p, dep, st, q, al, ik, who])
  const inScope = useMemo(() => count(rows.filter(r => (!p || r.c.pillar === p) && (!dep || (dep === '_none' ? !r.dept : r.dept === dep)))), [rows, p, dep])
  const folderLog = useMemo(() => snap!.audit.filter(e => (e.action === 'evidence-folder' && (!scan || e.target === scan.root)) || (e.action === 'evidence-intake' && (!scan || (isFocal ? e.target : e.detail) === scan.root))), [snap, scan, isFocal]); const [own, setOwn] = useState(false)
  const active = [p, dep, st, q, al, ik, who].filter(Boolean).length; const clear = () => setVs({ p: '', dep: '', st: '', q: '', al: '', ik: '', who: '' })
  const goList = (patch: Partial<typeof vs>) => { setVs({ p: '', dep: '', st: '', q: '', al: '', ik: '', who: '', ...patch }); setTimeout(() => document.getElementById('ev-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60) }

  /* Accept and transfer: the waiting files of the chosen codes are copied from the focal points' folder into the same code's
     folder in the team's evidence folder. The focal points' folder is only read. Every copied file is recorded for everyone. */
  const [moving, setMoving] = useState<{ done: number; total: number; code: string } | null>(null)
  /* After a transfer the code's folder is put on its requirements as evidence, so the reports see it without anyone linking it by hand:
     - the evaluator's own stored answer gets the link on every requirement that is not "not applicable" (state, submission time and approval stay as they are);
     - a submitted or approved answer of someone else gets it as an administrator's evidence adjustment;
     - a code nobody has started is left as "not started": the link is filled in when its evaluator opens the code to answer;
     - a draft of someone else cannot be written by anyone but its owner: the code page offers them the link with one click. */
  const linkEvidence = async (targets: { id: string; folder: string }[]) => {
    const out = { linked: 0, onStart: 0, manual: 0 }; const me = user!.id; const cyc = cfg.cycles.find(c => c.id === cy); const live = cyc?.status === 'open' || cyc?.status === 'review'
    let rv: ReviewsFile | null = null; const edited: string[] = []
    for (const tg of targets) { const code = codeById.get(tg.id)!; const url = normaliseUrl(intakeFolderPath(cfg.settings.evidenceRoot || DEFAULT_EVIDENCE_ROOT, tg.folder)); if (!url) { out.manual++; continue }
      const mk = () => ({ id: uid(), type: 'link' as const, title: `${t('evidenceFolderTitle')} ${code.id}`, url, addedAt: now(), addedBy: me, strength: null })
      const e = effective(snap!, cy, tg.id); const owner = assigneeOf(tg.id, cy, cfg); const mine = snap!.answers[me]?.cycles?.[cy]?.[tg.id]; const lockedNow = e.state === 'submitted' || e.state === 'approved'
      if (!live || (!lockedNow && cyc?.status !== 'open')) { out.manual++; continue }
      try {
        if (mine && (owner === me || e.userId === me)) { const items: Record<string, ItemAnswer> = { ...mine.items }; let ch = false
          for (const r of code.requirements) { const n = String(r.n); const it: ItemAnswer = items[n] || { status: null, evidence: [], clarify: { flag: false, question: '' } }; if (it.status === 'na' || it.evidence.some(x => x.url === url)) continue; items[n] = { ...it, evidence: [...it.evidence, mk()] }; ch = true }
          if (ch) await saveMyAnswer(cy, tg.id, { ...mine, updatedAt: now(), items }, 'evidence-files'); out.linked++ }
        else if (!e.answer) out.onStart++
        else if (isAdmin && lockedNow && e.answer.state === 'submitted') { const a = e.answer; const bind = { userId: e.userId, submittedAt: a.submittedAt || a.updatedAt }
          rv = rv || JSON.parse(JSON.stringify(snap!.reviews)) as ReviewsFile; rv.evidenceEdits = rv.evidenceEdits || {}; rv.evidenceEdits[cy] = rv.evidenceEdits[cy] || {}
          const cur = rv.evidenceEdits[cy][tg.id]; const same = cur && cur.userId === bind.userId && cur.submittedAt === bind.submittedAt; const items = { ...(same ? cur.items : {}) }; let ch = false
          for (const r of code.requirements) { const n = String(r.n); const it = a.items[n]; if (!it || it.status === 'na' || it.evidence.some(x => x.url === url)) continue   // `a` is the effective answer: earlier adjustments are already in it
            items[n] = { ...(items[n] || {}), evidence: [...it.evidence, mk()], by: me, at: now() }; ch = true }
          if (ch) { rv.evidenceEdits[cy][tg.id] = { ...bind, by: me, at: now(), items }; edited.push(tg.id) } out.linked++ }
        else out.manual++
      } catch (err) { console.error(err); out.manual++ } }
    if (rv && edited.length) { try { await saveReviews(rv, `evidence-link ${edited.length}: ${edited.slice(0, 40).join(', ')}`) } catch (err) { console.error(err); out.linked -= edited.length; out.manual += edited.length } }
    return out
  }
  type Choice = Map<string, { ok: boolean; reason: string; /** the window showed this file as already not accepted */ sawNo?: boolean }>
  /* the files are read through this tab's last reading of the folder; when there is none (after a reload), the folder is read again first */
  const ensureReadable = async (need: (s: ScanResult) => ScanFile[]): Promise<ScanResult | null> => {
    let cur = scan!; if (!need(cur).some(f => !canOpenScanned(f, cur.root))) return cur
    const dir = M.dir && await canReadDir(M.dir) ? M.dir : await S.link(); if (!dir) return null
    scanning = true; setQuiet(true)
    try { cur = await scanEvidence(dir, master.codes.map(c => c.id), master.pillars.map(x => x.id)); M.dir = dir; apply(cur, M.scan, false) } finally { scanning = false; setQuiet(false) }
    return cur }
  /* Without a review (the bulk button) every waiting file of the chosen codes is copied. After a review, only the files the
     evaluator marked accepted are copied; the ones marked not accepted are recorded with the reason and stay where they are. */
  const accept = async (codeIds: string[], choice?: Choice): Promise<boolean> => {
    codeIds = codeIds.filter(id => mayAccept(assigneeOf(id, cy, cfg)))
    if (moving || scanning || !scan || !codeIds.length) return false
    try {
      const latest = (await loadIntake())?.intake.codes || taken || {}   // someone else may have taken the same files a moment ago
      const plan = (s: ScanResult) => codeIds.map(id => { const v = intakeOf(s.files.filter(f => f.codeId === id && ofCycle(f)), latest[id]); const cand = choice ? [...v.waiting, ...v.declined.keys()] : v.waiting
        return { id, files: cand.filter(f => { if (!choice) return true; const c = choice.get(intakeSig(f)); return c?.ok === true && (!!c.sawNo || !v.declined.has(f)) }),
          no: choice ? cand.flatMap(f => { const c = choice.get(intakeSig(f)); const why = c && !c.ok ? c.reason.trim() : ''; return why && v.declined.get(f)?.reason !== why ? [{ f, reason: why }] : [] }) : [] } }).filter(x => x.files.length || x.no.length)
      /* a colleague marked a file not accepted after this window was opened: nothing is saved, the reviewer looks again */
      const clash = choice ? codeIds.reduce((n, id) => n + [...intakeOf(scan.files.filter(f => f.codeId === id), latest[id]).declined.keys()].filter(f => { const c = choice.get(intakeSig(f)); return !!c?.ok && !c.sawNo }).length, 0) : 0
      if (clash) { toast(`${L('أثناء فتح النافذة سجّل زميل عدم قبول بعض هذه الملفات', 'While this window was open a colleague marked some of these files as not accepted')}: ${clash}. ${L('لم يُحفظ شيء. افتح المراجعة من جديد لترى السبب.', 'Nothing was saved. Open the review again to see the reason.')}`, 'bad'); setRev(null); return false }
      let cur = scan; let team = null as Awaited<ReturnType<typeof evidenceRootReady>>
      if (plan(cur).some(x => x.files.length)) {
        team = await evidenceRootReady()
        if (!team) { team = await linkEvidenceRoot(); const exp = (cfg.settings.evidenceRoot || DEFAULT_EVIDENCE_ROOT).replace(/[\\/]+$/, '').split(/[\\/]/).pop() || ''
          if (team && exp && team.name !== exp && !window.confirm(`${t('dropWrongFolder')}\n\n${team.name}\n≠ ${exp}`)) return false }
        if (!team) return false
        const same = M.dir ? await (team as unknown as { isSameEntry: (o: FileSystemHandle) => Promise<boolean> }).isSameEntry(M.dir).catch(() => false) : team.name === scan.root
        if (same) { toast(L('مجلد المنسقين ومجلد الفريق هما المجلد نفسه على هذا الكمبيوتر. اربط كل صفحة بمجلدها الصحيح.', 'The focal points\' folder and the team folder are the same folder on this computer. Link each page to its own folder.'), 'bad'); return false }
        const again = await ensureReadable(s => plan(s).flatMap(x => x.files)); if (!again) return false; cur = again
      }
      const todo = plan(cur); const total = todo.reduce((n, x) => n + x.files.length, 0); const refused = todo.reduce((n, x) => n + x.no.length, 0)
      if (!total && !refused) { toast(choice ? L('تغيّرت الملفات في المجلد بعد فتح نافذة المراجعة. راجعها كما تظهر الآن ثم أكّد.', 'The files changed in the folder after you opened the review window. Check them as they are listed now, then confirm.') : L('لا توجد ملفات بانتظار النقل', 'No files are waiting to be transferred'), choice ? 'bad' : 'ok'); return false }
      transferring = true; setMoving({ done: 0, total, code: '' }); const add: Record<string, IntakeFile[]> = {}; const folders = new Map<string, string>(); let links = { linked: 0, onStart: 0, manual: 0 }; const cache: DirCache = new Map(); let done = 0, copied = 0, already = 0, failed = 0
      /* what was copied is recorded and linked as the transfer goes, so a closed tab or a lost connection leaves little unrecorded */
      const FLUSH_AT = (window as unknown as { __intakeFlushAt?: number }).__intakeFlushAt || 25; let pending = 0, flushed = Date.now()
      const flush = async () => { if (!Object.keys(add).length) return; const part = { ...add }; const fl = [...folders]
        await recordIntake(part, cur.root, team?.name || ''); for (const k of Object.keys(part)) delete add[k]; folders.clear()
        const l = await linkEvidence(fl.map(([id, folder]) => ({ id, folder })).filter(x => x.folder)); links = { linked: links.linked + l.linked, onStart: links.onStart + l.onStart, manual: links.manual + l.manual } }
      try {
        for (const x of todo) { const c = codeById.get(x.id)!; const pil = pillarById.get(c.pillar)!; const base = cur.codeFolders[x.id] || ''
          for (const { f, reason } of x.no) (add[x.id] ||= []).push({ name: f.name, dir: f.dir, size: f.size, modified: f.modified, savedAs: '', to: '', at: now(), by: user!.id, declined: true, reason })
          for (const f of x.files) { setMoving({ done, total, code: x.id })
            try { const file = await scannedFile(f, cur.root); if (!file) throw new Error('unreadable')
              const sub = base && f.dir.startsWith(base + ' / ') ? f.dir.slice(base.length + 3).split(' / ') : []
              const res = await copyIntoCodeFolder(team!, { id: pil.id, name: pil.name_ar }, c.sub, c.id, [{ file, sub }], cache); const r = res.files[0]; folders.set(x.id, res.segments.join(' / '))
              ;(add[x.id] ||= []).push({ name: f.name, dir: f.dir, size: file.size, modified: file.lastModified, savedAs: r.savedAs, to: r.to, folder: res.segments.join(' / '), at: now(), by: user!.id, ...(r.already ? { already: true } : {}) })
              if (r.already) already++; else copied++ } catch (e) { console.error(e); failed++ }
            done++; pending++ }
          if (pending >= FLUSH_AT || Date.now() - flushed > 60000) { await flush(); pending = 0; flushed = Date.now() } }
      } finally { try { await flush() } finally { transferring = false; setMoving(null) } }
      if (total) toast(`${L('نُسخ إلى مجلد الفريق', 'Copied to the team folder')}: ${copied} ${L('ملف', 'files')}${already ? ` · ${already} ${L('موجود مسبقًا', 'already there')}` : ''}${failed ? ` · ${failed} ${L('تعذّر نسخه', 'failed')}` : ''}`, failed ? 'bad' : 'ok')
      if (refused) toast(`${L('سُجّل عدم القبول', 'Recorded as not accepted')}: ${refused} ${L('ملف', 'files')} · ${L('لم تُنسخ', 'not copied')}`, 'ok')
      if (links.linked + links.onStart + links.manual) toast([links.linked && `${L('أُضيف مجلد الكود كدليل على المتطلبات', 'The code folder was added as evidence on the requirements')}: ${links.linked} ${L('كود', 'codes')}`, links.onStart && `${links.onStart} ${L('كود لم يبدأ: يُضاف الدليل تلقائيًا عند فتحه للإجابة', 'codes not started: the evidence is filled in when the code is opened to answer')}`, links.manual && `${links.manual} ${L('كود يضيف مقيّمه الدليل بضغطة من صفحة الكود', 'codes whose evaluator adds the evidence with one click on the code page')}`].filter(Boolean).join(' · '), 'ok')
      return failed === 0
    } catch (e) { if ((e as DOMException)?.name !== 'AbortError') toast(errMsg(e, t), 'bad'); return false }
  }
  /* Review before accepting: the evaluator opens each file the focal point left for the code, then marks it accepted or not
     accepted (with a reason). Only then are the accepted files copied and added to the code as evidence. */
  const [rev, setRev] = useState<string | null>(null); const [seenNo, setSeenNo] = useState<Set<string>>(new Set()); const [pickd, setPickd] = useState<Record<string, { ok: boolean; reason: string }>>({}); const [openedF, setOpenedF] = useState<Set<string>>(new Set())
  const revRow = rev ? rows.find(r => r.c.id === rev) : undefined
  const revSel = revRow?.iv ? [...revRow.iv.waiting, ...revRow.iv.declined.keys()].map(f => ({ f, k: intakeSig(f), c: pickd[intakeSig(f)] || { ok: true, reason: '' }, was: revRow.iv!.declined.get(f) })) : []
  const revOk = revSel.filter(x => x.c.ok).length; const revNo = revSel.length - revOk; const revMissing = revSel.some(x => !x.c.ok && !x.c.reason.trim())
  const revChanged = revOk > 0 || revSel.some(x => !x.c.ok && x.was?.reason !== x.c.reason.trim())
  const openReview = (id: string) => { const r = rows.find(x => x.c.id === id); if (!r?.iv) return; const p: typeof pickd = {}
    for (const f of r.iv.waiting) p[intakeSig(f)] = { ok: true, reason: '' }; for (const [f, x] of r.iv.declined) p[intakeSig(f)] = { ok: false, reason: x.reason || '' }
    setPickd(p); setSeenNo(new Set([...r.iv.declined.keys()].map(intakeSig))); setOpenedF(new Set()); setRev(id) }
  const openForReview = async (f: ScanFile) => { try { const cur = await ensureReadable(() => [f]); if (!cur) return
      if (await openScannedFile(f, cur.root)) setOpenedF(o => new Set(o).add(intakeSig(f))); else toast(L('تعذّر فتح الملف', 'The file could not be opened'), 'bad') } catch (e) { if ((e as DOMException)?.name !== 'AbortError') toast(errMsg(e, t), 'bad') } }
  const confirmReview = async () => { if (!rev || revMissing || !revChanged || moving) return
    const unseen = revSel.filter(x => x.c.ok && !openedF.has(x.k)).length
    if (unseen && !window.confirm(`${L('لم تفتح بعض الملفات التي ستقبلها', 'You have not opened some of the files you are accepting')}: ${unseen}\n\n${L('هل تقبلها دون فتحها؟', 'Accept them without opening them?')}`)) return
    /* the decision is taken from what the window shows now: a file that changed in the folder while the window was open counts as a new file */
    if (await accept([rev], new Map(revSel.map(x => [x.k, { ...x.c, sawNo: seenNo.has(x.k) }])))) setRev(null) }
  const bulkIds = useMemo(() => shown.filter(r => r.can && r.iv && r.iv.waiting.length > 0), [shown]); const bulkFiles = bulkIds.reduce((n, r) => n + r.iv!.waiting.length, 0)
  const acceptShown = () => { if (!bulkIds.length) return
    if (window.confirm(`${L('قبول ونقل كل الملفات المنتظرة في القائمة الظاهرة؟', 'Accept and transfer every waiting file in the listed codes?')}\n\n${bulkIds.length} ${L('كود', 'codes')} · ${bulkFiles} ${L('ملف', 'files')}\n\n${L('تُقبل الملفات دون فتحها واحدًا واحدًا. للتحقق من كل ملف أولًا استخدم «مراجعة وقبول» على الكود.', 'The files are accepted without opening them one by one. To check each file first, use "Review and accept" on the code.')}\n\n${L('تُنسخ الملفات إلى مجلد الكود نفسه في مجلد أدلة الفريق. لا يتغيّر شيء في مجلد المنسقين.', 'The files are copied into the same code folder in the team evidence folder. Nothing changes in the focal points\' folder.')}`)) void accept(bulkIds.map(r => r.c.id)) }
  const IN: Record<'waiting' | 'more' | 'done' | 'declined', [string, string]> = { waiting: ['warn', L('بانتظار المراجعة', 'Waiting for review')], more: ['info', L('ملفات لم تُراجع', 'Files not reviewed yet')], done: ['ok', L('نُقلت', 'Transferred')], declined: ['bad', L('لم تُقبل', 'Not accepted')] }

  const exportCsv = () => {
    const esc = (v: string | number) => { const s = String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s }
    const head = [L('الكود', 'Code'), L('المحور', 'Pillar'), L('الإدارة المسؤولة', 'Responsible department'), L('حالة المجلد', 'Folder state'), L('عدد الملفات', 'Files'), L('اسم الملف', 'File name'), L('النوع', 'Type'), L('الحجم', 'Size'), L('تاريخ الإضافة', 'Date added'), L('آخر تعديل', 'Last modified'), L('المجلد', 'Folder'), ...(isFocal ? [L('قرار المراجعة', 'Review decision'), L('من', 'By'), L('نُسخ إلى / سبب عدم القبول', 'Copied to / reason not accepted'), L('شركاء الإدارة', 'Department partners')] : [])]
    const dec = (r: typeof shown[number], f: ScanFile) => { if (!isFocal) return []; const a = r.iv?.taken.get(f), d = r.iv?.declined.get(f); const who = partnersOf(cfg, r.dept).map(x => partnerName(x, lang) + (x.email ? ` <${x.email}>` : '')).join('; '); return a ? [L('مقبول ومنقول', 'Accepted and transferred'), uname(a.by), `${a.to} / ${a.savedAs}`, who] : d ? [L('غير مقبول', 'Not accepted'), uname(d.by), d.reason || '', who] : [L('بانتظار المراجعة', 'Waiting for review'), '', '', who] }
    const pad = isFocal ? ['', '', '', ''] : []
    const addedCsv = (f: ScanFile, copied?: IntakeFile) => { const a = addedOf(f, copied); return a ? (a.before ? L('في أو قبل', 'on or before') + ' ' : '') + stampLocal(a.at) : '' }
    const lines: string[] = []
    for (const r of shown) { const base = [r.c.id, r.c.pillar, depName(r.dept || '_none'), FLAG[r.flag][1], r.files.length]
      if (!r.files.length) lines.push([...base, '', '', '', '', '', r.folder, ...pad].map(esc).join(','))
      for (const f of r.files) lines.push([...base, f.name, kindName(f.kind), fmtSize(f.size), addedCsv(f, r.fromFocal?.get(scanFileKey(f))), stampLocal(f.modified), f.dir, ...dec(r, f)].map(esc).join(',')) }
    if (!active) for (const f of loose) lines.push(['', f.pillarId || '', '', L('خارج مجلدات الأكواد', 'Outside code folders'), '', f.name, kindName(f.kind), fmtSize(f.size), addedCsv(f), stampLocal(f.modified), f.dir, ...pad].map(esc).join(','))
    const blob = new Blob(['﻿' + [head.map(esc).join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `UAE-Code-Evidence-Archive_${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }

  const FLAG: Record<Flag, [string, string, string]> = { has: ['ok', L('فيه أدلة', 'Has evidence'), L('مجلد الكود فيه ملف واحد على الأقل.', 'The code folder holds at least one file.')],
    empty: ['warn', L('فارغ', 'Empty'), L('مجلد الكود موجود وليس فيه أي ملف.', 'The code folder exists and holds no file.')],
    nofolder: ['muted', L('لا يوجد مجلد', 'No folder'), L('لم يُعثر على مجلد بهذا الرقم داخل المجلد المفحوص.', 'No folder with this number was found in the scanned folder.')] }
  const KindTag = ({ f }: { f: { kind: FileKind; ext: string } }) => <span className="fk" style={{ '--fk': KIND.get(f.kind)!.color } as React.CSSProperties} title={kindName(f.kind)}>{(f.ext || '—').slice(0, 5)}</span>
  const FileName = ({ f }: { f: ScanFile }) => canOpenScanned(f, scan?.root || '') ? <button type="button" className="ev-open" dir="auto" onClick={() => { void openScannedFile(f, scan?.root || '').catch(e => toast(errMsg(e, t), 'bad')) }} title={L('فتح الملف', 'Open the file')}>{f.name}</button> : <span className="ev-name" dir="auto">{f.name}</span>
  /* three-part bar: with evidence, empty, no folder */
  const Split = ({ g }: { g: G }) => { const n = g.has + g.empty + g.nofolder || 1
    return <span className="ev-split" role="img" aria-label={`${FLAG.has[1]} ${g.has} · ${FLAG.empty[1]} ${g.empty} · ${FLAG.nofolder[1]} ${g.nofolder}`}>{g.has > 0 && <i className="s-has" style={{ flex: g.has / n }} />}{g.empty > 0 && <i className="s-empty" style={{ flex: g.empty / n }} />}{g.nofolder > 0 && <i className="s-none" style={{ flex: g.nofolder / n }} />}</span> }
  const Breakdown = ({ title, icon, hint, first, list, onPick }: { title: string; icon: IconName; hint: string; first: string; list: { id: string; name: ReactNode; g: G }[]; onPick: (id: string) => void }) => <section className="card pad mb-4">
    <h2 className="card-title"><Icon name={icon} className="text-accent-ink" />{title}</h2><p className="card-hint mb-3">{hint}</p>
    <div className="overflow-x-auto"><table className="tbl res-tbl ev-tbl"><thead><tr><th>{first}</th><th className="text-center">{FLAG.has[1]}</th><th className="text-center">{FLAG.empty[1]}</th><th className="text-center">{FLAG.nofolder[1]}</th><th style={{ minWidth: '8rem' }}>{L('التوزيع', 'Split')}</th><th className="text-center">{L('الملفات', 'Files')}</th></tr></thead>
      <tbody>{list.map(x => <tr key={x.id} className="ev-click" onClick={() => onPick(x.id)}><td className="font-semibold">{x.name}</td><td className="num text-center font-bold text-ok-ink">{x.g.has}</td><td className={`num text-center font-bold ${x.g.empty ? 'text-warn-ink' : 'text-muted'}`}>{x.g.empty}</td><td className="num text-center text-muted">{x.g.nofolder}</td><td><Split g={x.g} /></td><td className="num text-center">{n0(x.g.files)}</td></tr>)}</tbody>
      <tfoot><tr><td>{L('الإجمالي', 'Total')}</td><td className="num text-center">{tot.has}</td><td className="num text-center">{tot.empty}</td><td className="num text-center">{tot.nofolder}</td><td><Split g={tot} /></td><td className="num text-center">{n0(tot.files)}</td></tr></tfoot></table></div></section>

  return (
    <div>
      <PageHeader cycle eyebrow={t('insights')} title={S.title} sub={S.sub}
        actions={<><DeptFolders /><button className="btn btn-sm" disabled={!scan || !!busy} onClick={exportCsv} title={L('الجدول الظاهر مع أسماء الملفات كملف CSV يفتح في Excel', 'The listed table with the file names as a CSV file that opens in Excel')}><Icon name="download" />{L('تصدير الجرد', 'Export inventory')}</button>
          {!isFocal && <button className="btn btn-sm" disabled={!!busy} onClick={() => run(true)} title={L('فحص أي مجلد آخر مرة واحدة، دون تغيير المجلد المربوط', 'Scan any other folder once, without changing the linked one')}><Icon name="folder" />{L('فحص مجلد آخر', 'Scan another folder')}</button>}
          <button className="btn btn-primary btn-sm" disabled={!!busy} onClick={() => run(false)}><Icon name="refresh" />{scan ? L('إعادة الفحص', 'Scan again') : S.scanBtn}</button></>} />
      <p className="ev-path no-print"><Icon name="folder" style={{ width: 13, height: 13 }} />{L('المجلد المقصود بهذه الصفحة', 'The folder this page is for')}: <bdi dir="ltr">{S.path}</bdi></p>
      {span && scanAll && <p className="ev-span" id="ev-span"><Icon name="calendar" /><span>{every ? L('تظهر ملفات كل الدورات.', 'Showing the files of every cycle.') : <>{span.from ? L(`تظهر ملفات هذه الدورة: ما أُضيف أو قُبل منذ ${fmtDate(span.from, lang)}.`, `Showing this cycle’s files: added or accepted since ${fmtDate(span.from, lang)}.`) : L(`تظهر ملفات هذه الدورة: ما أُضيف قبل ${fmtDate(span.to, lang)}.`, `Showing this cycle’s files: added before ${fmtDate(span.to, lang)}.`)} {others > 0 && L(`ملفات من دورات أخرى في المجلد نفسه: ${others}.`, `${others} ${others === 1 ? 'file' : 'files'} in the folder ${others === 1 ? 'belongs' : 'belong'} to other cycles.`)}</>}</span>
        {(every || others > 0) && <button type="button" className="btn btn-sm" onClick={() => setEvery(v => !v)}>{every ? L('ملفات هذه الدورة فقط', 'This cycle only') : L('عرض كل الملفات', 'Show all files')}</button>}</p>}

      {busy && <div className="card pad mb-4 flex flex-wrap items-center gap-3" role="status"><span className="ev-spin" aria-hidden="true" /><div className="min-w-0 flex-1"><div className="font-semibold">{L('جارٍ فحص المجلد…', 'Scanning the folder…')} <span className="num">{n0(busy.n)}</span> {L('ملف', 'files')}</div><div className="text-xs text-muted truncate" dir="auto">{busy.dir || '…'}</div></div>
        <button className="btn btn-sm" onClick={() => { stop.current.now = true }}>{L('إيقاف', 'Stop')}</button></div>}

      {moving && <div className="card pad mb-4 flex flex-wrap items-center gap-3" role="status"><span className="ev-spin" aria-hidden="true" /><div className="min-w-0 flex-1"><div className="font-semibold">{L('جارٍ نسخ الملفات إلى مجلد الفريق…', 'Copying the files to the team folder…')} <span className="num">{moving.done} / {moving.total}</span></div><div className="text-xs text-muted">{moving.code && <>{t('code')} <bdi className="num">{moving.code}</bdi> · </>}{L('لا تغلق الصفحة حتى ينتهي النسخ', 'Keep the page open until the copy finishes')}</div></div></div>}

      {need && !busy && <div className="card pad mb-4 flex flex-wrap items-center gap-3 ev-need" role="status"><Icon name="alert" className="text-warn-ink shrink-0" /><div className="min-w-0 flex-1"><div className="font-semibold">{L('التحديث التلقائي يحتاج إذنك مرة واحدة', 'Automatic refresh needs your permission once')}</div><div className="text-sm text-muted">{L(`أغلق المتصفح الإذن بقراءة ${S.folder}. اضغط «السماح والتحديث» ليعود التحديث التلقائي.`, `The browser has closed the permission to read ${S.folder}. Press "Allow and refresh" to resume the automatic refresh.`)}</div></div>
        <button className="btn btn-primary btn-sm" onClick={() => run(false)}><Icon name="refresh" />{L('السماح والتحديث', 'Allow and refresh')}</button></div>}

      {!scan && !busy && <Empty icon="folder" title={L(`لم يُفحص ${S.folder} على هذا الكمبيوتر بعد`, `${S.folder.charAt(0).toUpperCase() + S.folder.slice(1)} has not been scanned on this computer yet`)}>
        <p className="measure mx-auto">{L(`اضغط «${S.scanBtn}» واختر المجلد المكتوب أعلاه. تقرأ الأداة أسماء الملفات وأنواعها وأحجامها وتواريخها فقط، ولا تغيّر أو تنقل أي ملف.`, `Press "${S.scanBtn}" and choose the folder written above. The tool only reads file names, types, sizes and dates; it does not change or move any file.`)}</p>
        <div className="flex flex-wrap gap-2 justify-center mt-3"><button className="btn btn-primary" onClick={() => run(false)}><Icon name="refresh" />{S.scanBtn}</button>{!isFocal && <button className="btn" onClick={() => run(true)}><Icon name="folder" />{L('فحص مجلد آخر', 'Scan another folder')}</button>}</div>
        {!evidenceSupported() && <p className="text-sm text-bad-ink mt-3">{L('هذا المتصفح لا يسمح بقراءة المجلدات. افتح الأداة في Edge أو Chrome على الكمبيوتر.', 'This browser cannot read folders. Open the tool in Edge or Chrome on a computer.')}</p>}
      </Empty>}

      {scan && <>
        {/* 1. the answer first: folders with evidence against folders still empty */}
        <section className="card results-hero mb-4" aria-labelledby="ev-title">
          <div className="results-head"><div className="min-w-0"><div className="eyebrow flex flex-wrap items-center gap-x-2">{L('آخر فحص', 'Last scan')}: <bdi className="num">{fmtDate(scan.at, lang)}</bdi>{quiet && <span className="ev-live"><span className="ev-spin sm" aria-hidden="true" />{L('يتحدّث الآن…', 'Refreshing…')}</span>}{!quiet && autoErr && <span className="text-bad-ink normal-case">{L('تعذّر التحديث التلقائي، اضغط «إعادة الفحص»', 'Automatic refresh failed, press "Scan again"')}</span>}</div><h2 id="ev-title" className="sec-title !m-0"><Icon name="folder" className="text-accent-ink" /><bdi dir="auto">{scan.root}</bdi></h2>
            <p className="card-hint measure">{n0(tot.all)} {L('ملف', 'files')} · {fmtSize(tot.size)}{scan.truncated && <b className="text-bad-ink"> · {L('توقف الفحص عند الحد الأقصى للملفات', 'The scan stopped at the file limit')}</b>}{scan.errors > 0 && <> · {scan.errors} {L('عنصر تعذرت قراءته', 'items could not be read')}</>}{scan.partial && <b className="text-bad-ink" id="scan-partial"> · {L('فحص غير مكتمل: ما يظهر هنا لا يغطي المجلد كله ولم يُحفظ في السجل المشترك. أعد الفحص.', 'Reading not complete: what is shown does not cover the whole folder and was not saved to the shared record. Scan again.')}</b>}</p></div>
            <label className="ev-auto shrink-0" title={L('يعيد قراءة المجلد عند فتح الصفحة، وعند العودة إلى النافذة، وكل 3 دقائق ما دامت الصفحة مفتوحة.', 'Re-reads the folder when the page opens, when you return to the window, and every 3 minutes while the page is open.')}><input type="checkbox" checked={auto} onChange={e => { setAuto(e.target.checked); if (e.target.checked) void refresh() }} /><span>{L('تحديث تلقائي', 'Automatic refresh')}<small>{auto ? L('كل 3 دقائق', 'every 3 minutes') : L('متوقف', 'off')}</small></span></label></div>
          <div className="ev-hero">
            <Ring value={tot.has / master.codes.length * 100} size={150} tone="ok" sub={L('فيها أدلة', 'with evidence')} />
            <div className="ev-tiles">{(['has', 'empty', 'nofolder'] as Flag[]).map(f => <button key={f} type="button" className={`ev-tile ev-t-${f}`} onClick={() => goList({ st: f })} title={FLAG[f][2]}>
              <span className="ev-tile-l">{f === 'has' ? L('مجلدات فيها أدلة', 'Folders with evidence') : f === 'empty' ? L('مجلدات ما زالت فارغة', 'Folders still empty') : L('أكواد بلا مجلد', 'Codes with no folder')}</span>
              <span className="ev-tile-n num"><CountUp value={tot[f]} /></span>
              <span className="ev-tile-s"><bdi dir="ltr" className="num">{fmtPct(tot[f] / master.codes.length * 100)}</bdi> {L('من', 'of')} <span className="num">{master.codes.length}</span> {t('codesCount')}{f === 'has' && <> · <span className="num">{n0(tot.files)}</span> {L('ملف', 'files')}</>}</span>
            </button>)}
              <div className="ev-tile-bar"><Split g={tot} /><span className="stack-legend"><span><Calc k="evFolders" now={<>{tot.has} + {tot.empty} + {tot.nofolder} = {master.codes.length} · {tot.has} ÷ {master.codes.length} = {fmtPct(tot.has / master.codes.length * 100)}</>} />{t('howCalc')}</span><span><i className="s-has" />{FLAG.has[1]}</span><span><i className="s-empty" />{FLAG.empty[1]}</span><span><i className="s-none" />{FLAG.nofolder[1]}</span></span></div>
              {isFocal ? <div className="ev-alerts"><button type="button" className={`ev-match ${inTot.waitCodes ? 'ev-warn' : ''}`} onClick={() => goList({ ik: 'waiting' })} title={L('ملفات وضعها المنسقون ولم تُنقل بعد إلى مجلد أدلة الفريق', 'Files the focal points left that are not yet copied to the team evidence folder')}><span>{L('بانتظار المراجعة والقبول', 'Waiting to be reviewed')}</span><b className="num">{inTot.waitFiles}<small> · {inTot.waitCodes} {t('codesCount')}</small></b></button>
                <button type="button" className={`ev-match ${inTot.doneFiles ? 'ev-ok' : ''}`} onClick={() => goList({ ik: 'done' })} title={L('ملفات نُسخت إلى مجلد الكود في مجلد أدلة الفريق', 'Files copied into the code folder in the team evidence folder')}><span>{L('نُقلت إلى مجلد الفريق', 'Transferred to the team folder')}</span><b className="num">{inTot.doneFiles}<small> · {inTot.doneCodes} {t('codesCount')} {L('مكتملة', 'complete')}</small></b></button>
                {inTot.noFiles > 0 && <button type="button" className="ev-match ev-bad" style={{ gridColumn: '1 / -1' }} onClick={() => goList({ ik: 'declined' })} title={L('ملفات راجعها المقيّم ولم يقبلها، فلم تُنسخ إلى مجلد أدلة الفريق', 'Files the evaluator reviewed and did not accept, so they were not copied to the team evidence folder')}><span>{L('لم تُقبل بعد المراجعة', 'Not accepted after review')}</span><b className="num">{inTot.noFiles}<small> · {inTot.noCodes} {t('codesCount')}</small></b></button>}</div>
              :               <div className="ev-alerts"><button type="button" className={`ev-match ${alerts.approvedEmpty ? 'ev-bad' : ''}`} onClick={() => goList({ al: 'approvedEmpty' })} title={L('أكواد اعتُمدت ومجلدها لا يحتوي أي ملف', 'Codes that are approved while their folder holds no file')}><span>{L('معتمد والمجلد بلا ملفات', 'Approved, folder without files')}</span><b className="num">{alerts.approvedEmpty}</b></button>
                <button type="button" className={`ev-match ${alerts.late ? 'ev-warn' : ''}`} onClick={() => goList({ al: 'late' })} title={L('ملفات ظهرت في المجلد بعد تاريخ اعتماد الكود', 'Files that appeared in the folder after the code was approved')}><span>{L('ملفات أضيفت بعد الاعتماد', 'Files added after approval')}</span><b className="num">{alerts.lateFiles}{alerts.late ? <small> · {alerts.late} {t('codesCount')}</small> : null}</b></button></div>}</div>
          </div>
        </section>

        {/* 2. the same count per pillar and per department */}
        <div className="grid xl:grid-cols-2 gap-x-4">
          <Breakdown title={L('حسب المحور', 'By pillar')} icon="layers" first={t('pillar')} hint={L('لكل محور من الثمانية: كم مجلدًا فيه أدلة وكم مجلدًا فارغ. اضغط صفًا لعرض أكواده.', 'For each of the eight pillars: folders with evidence and folders still empty. Click a row to list its codes.')}
            list={master.pillars.map(pl => ({ id: pl.id, name: <><span className="code-id me-2">{pl.id}</span>{pick(lang, pl)}</>, g: byPillar.get(pl.id) || { has: 0, empty: 0, nofolder: 0, files: 0 } }))} onPick={id => goList({ p: id })} />
          <Breakdown title={L('حسب الإدارة', 'By department')} icon="users" first={t('department')} hint={L('لكل إدارة مسؤولة: كم مجلدًا من أكوادها فيه أدلة وكم مجلدًا فارغ. اضغط صفًا لعرض أكواده.', 'For each responsible department: how many of its code folders hold evidence and how many are empty. Click a row to list its codes.')}
            list={byDept.map(([id, g]) => ({ id, name: depName(id), g }))} onPick={id => goList({ dep: id })} />
        </div>

        {/* 3. every code folder with the exact names of the files in it */}
        <div id="ev-list" className="scroll-mt-20">
          <FilterBar sticky shown={shown.length} total={rows.length} active={active} onClear={clear}
            views={<SavedViews page={isFocal ? 'focal' : 'evidence'} current={{ p, dep, st, q, al, ik, who }} neutral={{ p: '', dep: '', st: '', q: '', al: '', ik: '', who: '' }} onApply={v => setVs(v as typeof vs)}
              describe={v => [v.st && FLAG[v.st as Flag]?.[1], v.p && `${t('pillar')} ${v.p}`, v.dep && depName(v.dep), v.ik && (v.ik === 'waiting' ? L('بانتظار المراجعة والقبول', 'Waiting to be reviewed') : v.ik === 'declined' ? L('فيها ملفات لم تُقبل', 'With files not accepted') : L('نُقلت كلها', 'Fully transferred')),
                v.al && (v.al === 'approvedEmpty' ? L('معتمد والمجلد بلا ملفات', 'Approved, folder without files') : L('ملفات أضيفت بعد الاعتماد', 'Files added after approval')), v.who && uname(v.who), v.q && `“${v.q}”`].filter(Boolean) as string[]} />}
            extra={canAccept ? <button className="btn btn-primary btn-sm" disabled={!bulkFiles || !!moving || !!busy} onClick={acceptShown} title={L('ينسخ كل الملفات المنتظرة في القائمة الظاهرة إلى مجلدات أكوادها في مجلد أدلة الفريق', 'Copies every waiting file in the listed codes into their code folders in the team evidence folder')}><Icon name="download" />{isAdmin ? L('قبول ونقل الظاهر', 'Accept and transfer listed') : L('قبول ونقل أكوادي الظاهرة', 'Accept and transfer my listed codes')} <span className="num">({bulkFiles})</span></button> : undefined}
            tabs={<FilterTabs label={L('حالة المجلد', 'Folder state')} value={st} onChange={k => setVs({ st: k })} tabs={[{ k: '' as '' | Flag, label: t('all'), n: inScope.has + inScope.empty + inScope.nofolder }, { k: 'has', label: L('فيها أدلة', 'With evidence'), n: inScope.has }, { k: 'empty', label: L('فارغة', 'Empty'), n: inScope.empty }, { k: 'nofolder', label: FLAG.nofolder[1], n: inScope.nofolder }]} />}>
            <FilterChip label={t('pillar')} icon="layers" value={p} onChange={v => setVs({ p: v })}><option value="">{t('all')}</option>{master.pillars.map(x => <option key={x.id} value={x.id}>{x.id} · {pick(lang, x)}</option>)}</FilterChip>
            <FilterChip label={t('department')} icon="users" value={dep} onChange={v => setVs({ dep: v })}><option value="">{t('all')}</option>{byDept.map(([id]) => <option key={id} value={id}>{depName(id)}</option>)}</FilterChip>
            {isFocal ? <><FilterChip label={L('الاستلام', 'Intake')} icon="download" value={ik} onChange={v => setVs({ ik: v as typeof ik })}><option value="">{t('all')}</option><option value="waiting">{L('بانتظار المراجعة والقبول', 'Waiting to be reviewed')} ({inTot.waitCodes})</option><option value="declined">{L('فيها ملفات لم تُقبل', 'With files not accepted')} ({inTot.noCodes})</option><option value="done">{L('نُقلت كلها', 'Fully transferred')} ({inTot.doneCodes})</option></FilterChip><FilterChip label={t('evaluator')} icon="user" value={who} onChange={v => setVs({ who: v })}><option value="">{t('all')}</option>{cfg.users.filter(u => u.active && u.role !== 'viewer').map(u => <option key={u.id} value={u.id}>{lang === 'ar' ? u.name_ar : u.name_en}{u.id === user?.id ? ` (${L('أنا', 'me')})` : ''}</option>)}</FilterChip></>
              : <FilterChip label={L('تنبيهات', 'Alerts')} icon="alert" value={al} onChange={v => setVs({ al: v as typeof al })}><option value="">{t('all')}</option><option value="approvedEmpty">{L('معتمد والمجلد بلا ملفات', 'Approved, folder without files')} ({alerts.approvedEmpty})</option><option value="late">{L('ملفات أضيفت بعد الاعتماد', 'Files added after approval')} ({alerts.late})</option></FilterChip>}
            <FilterSearch value={q} onChange={v => setVs({ q: v })} placeholder={L('ابحث باسم الملف أو رقم الكود', 'Search by file name or code number')} />
          </FilterBar>
          {shown.length === 0 ? <Empty icon="search" title={t('noMatches')}><button className="btn btn-sm mt-2" onClick={clear}>{t('resetFilters')}</button></Empty> :
            <div className="card overflow-x-auto"><table className="tbl ev-tbl ev-list"><thead><tr><th>{t('code')}</th><th className="ev-wide">{t('department')}</th><th>{L('المجلد', 'Folder')}</th><th className="text-center">{L('العدد', 'Count')}</th><th className="ev-names-col">{L('الملفات في مجلد الكود وتاريخ إضافتها', 'Files in the code folder and date added')} <InfoTip hint={L('كيف يُحدَّد تاريخ الإضافة', 'How the date added is set')} title={L('تاريخ الإضافة', 'Date added')}>
              <p className="what">{L('أول مرة رصدت فيها الأداة الملف داخل المجلد. المتصفح لا يستطيع قراءة وقت النسخ الفعلي، وقد يكون أبكر قليلًا.', 'The first time the tool saw the file in the folder. A browser cannot read the actual copy time, which may be a little earlier.')}</p>
              <div className="row"><b>{L('في أو قبل', 'On or before')}</b><span>{L('كان الملف موجودًا عند أول قراءة للمجلد، فلا يُعرف تاريخ إضافته بالضبط.', 'The file was already there when the folder was first read, so its exact date is not known.')}</span></div>
              <div className="row"><b>{L('عُدّل', 'Modified')}</b><span>{L('آخر مرة حُفظ فيها محتوى الملف، وقد تكون قبل إضافته إلى المجلد.', 'The last time the file\'s content was saved, which can be before it was added to the folder.')}</span></div></InfoTip></th>{isFocal && <th>{L('الاستلام', 'Intake')}</th>}</tr></thead>
              <tbody>{shown.slice(0, limit).map(r => <tr key={r.c.id} className={`ev-r-${r.flag}`}>
                <td className="ev-code"><a className="code-id no-underline" href={'#/code/' + r.c.id}>{r.c.id}</a><span className="ev-clip" title={pickDesc(lang, r.c)}>{pickDesc(lang, r.c)}</span></td>
                <td className="text-sm ev-wide">{deptName(cfg, r.dept, lang) || '—'}{isFocal && <Partners deptId={r.dept} mode="line" />}</td>
                <td><span className={`pill pill-${FLAG[r.flag][0]}`} title={FLAG[r.flag][2]}>{FLAG[r.flag][1]}</span>{r.approvedEmpty && <span className="pill pill-bad ms-1" title={`${L('اعتُمد الكود في', 'The code was approved on')} ${day(new Date(r.approvedAt).getTime())}`}>{L('معتمد بلا ملفات', 'Approved, no files')}</span>}{r.folder && <div className="ev-dir mt-1 ev-wide" dir="auto">{r.folder}</div>}</td>
                <td className="num text-center font-bold">{r.files.length || <span className="text-muted font-normal">0</span>}</td>
                <td>{r.files.length === 0 ? <span className="text-muted text-sm">{r.flag === 'empty' ? L('لا توجد ملفات في المجلد', 'No files in the folder') : L('لا يوجد مجلد لهذا الكود', 'This code has no folder')}</span> :
                  <ol className="ev-names">{r.files.map(f => { const sub = f.dir === r.folder ? '' : f.dir.startsWith(r.folder + ' / ') ? f.dir.slice(r.folder.length + 3) : f.dir
                    return <li key={f.dir + '/' + f.name}><KindTag f={f} /><span className="min-w-0"><FileName f={f} />{fresh.has(scanFileKey(f)) && <span className="pill pill-ok ev-new">{L('جديد', 'New')}</span>}{r.iv?.taken.has(f) && <span className="pill pill-ok ev-new" title={`${uname(r.iv.taken.get(f)!.by)} · ${fmtDate(r.iv.taken.get(f)!.at, lang)} → ${r.iv.taken.get(f)!.to} / ${r.iv.taken.get(f)!.savedAs}`}>{L('نُقل', 'Transferred')}</span>}{r.iv?.declined.has(f) && <span className="pill pill-bad ev-new" title={`${uname(r.iv.declined.get(f)!.by)} · ${fmtDate(r.iv.declined.get(f)!.at, lang)} · ${r.iv.declined.get(f)!.reason || ''}`}>{L('لم يُقبل', 'Not accepted')}</span>}{r.fromFocal?.has(scanFileKey(f)) && <span className="pill pill-info ev-new" title={`${L('قبله ونقله', 'Accepted and transferred by')} ${uname(r.fromFocal.get(scanFileKey(f))!.by)} · ${fmtDate(r.fromFocal.get(scanFileKey(f))!.at, lang)}`}>{L('من المنسقين', 'From focal points')}</span>}{r.late.has(scanFileKey(f)) && <span className="pill pill-warn ev-new" title={`${L('رُصد أول مرة', 'First seen')} ${fmtDate(seen!.get(scanFileKey(f)), lang)} · ${L('اعتُمد الكود', 'code approved')} ${fmtDate(r.approvedAt, lang)}`}>{L('بعد الاعتماد', 'After approval')}</span>}{sub && <span className="ev-dir" dir="auto"> · {sub}</span>}</span><span className="ev-meta num" dir="ltr">{fmtSize(f.size)}</span><Dates f={f} copied={r.fromFocal?.get(scanFileKey(f))} /></li> })}</ol>}</td>
                {isFocal && <td className="ev-intake">{!r.iv || r.iv.state === 'none' ? <span className="text-muted">—</span> : <>
                  <span className={`pill pill-${IN[r.iv.state][0]}`}>{IN[r.iv.state][1]}{(r.iv.state === 'waiting' || r.iv.state === 'more') && <span className="num"> · {r.iv.waiting.length}</span>}{r.iv.state === 'declined' && <span className="num"> · {r.iv.declined.size}</span>}</span>
                  {r.iv.state !== 'declined' && r.iv.declined.size > 0 && <span className="pill pill-bad">{L('لم تُقبل', 'Not accepted')}<span className="num"> · {r.iv.declined.size}</span></span>}
                  {r.iv.waiting.length > 0 && !r.can && canAccept && <span className="ev-intake-by" title={L('يقبل ملفات الكود المقيّم المُسند إليه الكود', 'A code\'s files are accepted by the evaluator the code is assigned to')}>{L('يقبلها', 'To be accepted by')}: {r.owner ? uname(r.owner) : t('unassigned')}</span>}
                  {r.iv.waiting.length > 0 && r.can && <button className="btn btn-primary btn-sm" disabled={!!moving || !!busy} onClick={() => openReview(r.c.id)} title={L('افتح الملفات وتحقق منها، ثم اقبل ما يصلح دليلًا: يُنسخ إلى مجلد الكود في مجلد أدلة الفريق ويُضاف دليلًا على الكود', 'Open the files and check them, then accept what works as evidence: it is copied into the code\'s folder in the team evidence folder and added to the code as evidence')}><Icon name="eye" />{L('مراجعة وقبول', 'Review and accept')}</button>}
                  {r.iv.waiting.length === 0 && r.iv.declined.size > 0 && r.can && <button className="btn btn-sm" disabled={!!moving || !!busy} onClick={() => openReview(r.c.id)}><Icon name="eye" />{L('إعادة النظر', 'Reconsider')}</button>}
                  {r.iv.last && <span className="ev-intake-by">{uname(r.iv.last.by)} · {fmtDate(r.iv.last.at, lang)}</span>}</>}</td>}</tr>)}</tbody></table>
              {shown.length > limit && <div className="p-3 text-center"><button className="btn btn-sm" onClick={() => setLimit(limit + PAGE)}>{L('عرض المزيد', 'Show more')} ({shown.length - limit})</button></div>}</div>}
        </div>

        {/* 4. files that sit outside any code folder */}
        <details className="card pad mt-4 aud-code" id="ev-log"><summary className="cursor-pointer list-none flex flex-wrap items-center gap-2 select-none"><Icon name="clock" className="text-accent-ink" /><span className="font-semibold">{L('سجل تغييرات مجلد الأدلة', 'Change log of the evidence folder')}</span><span className="pill pill-muted num">{folderLog.length}</span>
            <span className="text-xs text-muted">{L('كل ملف ظهر أو حُذف أو تغيّر بين قراءة للمجلد والقراءة التي قبلها', 'Every file that appeared, was removed or changed between one reading of the folder and the one before')}</span></summary>
          <div className="mt-3 space-y-3">
            <p className="text-sm text-muted m-0">{L('المتصفح يرى اسم الملف وحجمه وتاريخ تعديله فقط، ولا يرى من نسخه. لذلك يسجّل السجل وقت رصد التغيير ومن كانت أداته مفتوحة وقتها. لمعرفة من نسخ الملف ومتى بالضبط استخدم سكربت «مالك الملفات» أدناه: يقرأ ذلك من Windows نفسه.', 'A browser sees a file\'s name, size and modified time only, not who copied it. So the log records when the change was noticed and whose tool was open then. To learn who copied a file and exactly when, use the "file owners" script below: it reads that from Windows itself.')}</p>
            <AuditLog entries={folderLog} compact />
            <div><button className="btn btn-sm" onClick={() => setOwn(o => !o)}><Icon name="copy" />{L('سكربت مالك الملفات (PowerShell)', 'File owners script (PowerShell)')}</button>
              {own && <div className="mt-2"><div className="label">{L('افتح PowerShell داخل مجلد الأدلة والصق هذا. ينشئ على سطح المكتب ملف Excel (CSV) فيه لكل ملف: المالك (من نسخه)، تاريخ النسخ، وتاريخ التعديل.', 'Open PowerShell inside the evidence folder and paste this. It creates a CSV on the desktop listing, for every file: the owner (who copied it), the time it was copied, and the modified time.')}</div>
                <textarea className="textarea font-mono text-xs" dir="ltr" rows={5} readOnly value={OWNER_PS} onFocus={e => e.currentTarget.select()} /></div>}</div>
          </div></details>

        {loose.length > 0 && <section className="card pad mt-4"><h2 className="card-title"><Icon name="alert" className="text-warn-ink" />{L('ملفات خارج مجلدات الأكواد', 'Files outside the code folders')} <span className="pill pill-warn num">{loose.length}</span></h2>
          <p className="card-hint mb-3">{L('ملفات ليست داخل مجلد يحمل رقم كود، فلا تُحسب لأي كود. انقلها إلى مجلد الكود الصحيح.', 'Files that are not inside a folder carrying a code number, so they count for no code. Move them into the right code folder.')}</p>
          <ol className="ev-names">{loose.slice(0, 200).map(f => <li key={f.dir + '/' + f.name}><KindTag f={f} /><span className="min-w-0"><FileName f={f} /><span className="ev-dir" dir="auto"> · {f.dir || '/'}</span></span><span className="ev-meta num" dir="ltr">{fmtSize(f.size)}</span><Dates f={f} /></li>)}</ol></section>}
      </>}
      <Modal open={!!revRow} onClose={() => { if (!moving) setRev(null) }} title={<>{L('مراجعة أدلة المنسق', 'Review the focal point\'s evidence')} · <bdi className="num">{rev}</bdi></>}
        footer={<><span className="text-sm text-muted me-auto">{moving ? <>{L('جارٍ النسخ', 'Copying')} <bdi className="num">{moving.done} / {moving.total}</bdi></> : <>{L('مقبول', 'Accepted')} <b className="num">{revOk}</b> · {L('غير مقبول', 'Not accepted')} <b className="num">{revNo}</b></>}</span>
          <button className="btn" disabled={!!moving} onClick={() => setRev(null)}>{t('cancel')}</button>
          <button className="btn btn-primary" disabled={!!moving || revMissing || !revChanged} onClick={() => { void confirmReview() }}><Icon name="check" />{revOk ? <>{L('قبول ونقل', 'Accept and transfer')} (<span className="num">{revOk}</span>)</> : L('حفظ القرار', 'Save the decision')}</button></>}>
        <p className="text-sm text-muted m-0 mb-3">{L('افتح كل ملف وتحقق منه، ثم حدّد قرارك. الملف المقبول يُنسخ إلى مجلد الكود في مجلد أدلة الفريق ويُضاف دليلًا على متطلبات الكود. الملف غير المقبول لا يُنسخ ويُسجَّل سببه. لا يتغيّر شيء في مجلد المنسقين.', 'Open each file and check it, then mark your decision. An accepted file is copied into the code\'s folder in the team evidence folder and added as evidence on the code\'s requirements. A file that is not accepted is not copied, and its reason is recorded. Nothing changes in the focal points\' folder.')}</p>
        {revRow && <div className="ev-review-by"><div className="label !m-0">{L('قدّم هذه الأدلة', 'This evidence was provided by')}: <b>{deptName(cfg, revRow.dept, lang) || L('إدارة غير محددة', 'no department set')}</b></div><Partners deptId={revRow.dept} empty /></div>}
        <ol className="ev-review">{revSel.map(({ f, k, c, was }) => <li key={k}>
          <div className="ev-review-f"><KindTag f={f} /><span className="min-w-0"><span className="ev-name" dir="auto">{f.name}</span>{openedF.has(k) && <span className="pill pill-ok ev-new">{L('فُتح', 'Opened')}</span>}{was && <span className="pill pill-bad ev-new" title={`${uname(was.by)} · ${fmtDate(was.at, lang)}`}>{L('لم يُقبل سابقًا', 'Not accepted earlier')}</span>}<span className="ev-review-m"><bdi dir="ltr" className="num">{fmtSize(f.size)}</bdi> · {(() => { const a = addedOf(f); return a && <>{L('أُضيف', 'Added')} <span className="num">{addedText(a)}</span> · </> })()}{L('عُدّل', 'Modified')} <span className="num">{day(f.modified)}</span>{revRow && f.dir !== revRow.folder && f.dir.startsWith(revRow.folder + ' / ') && <> · <bdi dir="auto">{f.dir.slice(revRow.folder.length + 3)}</bdi></>}</span></span>
            <button type="button" className="btn btn-sm" disabled={!!moving} onClick={() => { void openForReview(f) }}><Icon name="eye" />{L('فتح', 'Open')}</button>
            <div className="seg" role="group" aria-label={f.name}><button type="button" aria-pressed={c.ok} disabled={!!moving} onClick={() => setPickd(p => ({ ...p, [k]: { ok: true, reason: c.reason } }))}>{L('مقبول', 'Accept')}</button><button type="button" aria-pressed={!c.ok} disabled={!!moving} onClick={() => setPickd(p => ({ ...p, [k]: { ok: false, reason: c.reason } }))}>{L('غير مقبول', 'Not accepted')}</button></div></div>
          {!c.ok && <input className="input mt-2" dir="auto" maxLength={300} disabled={!!moving} aria-invalid={!c.reason.trim()} aria-label={L('سبب عدم القبول', 'Reason it is not accepted')} placeholder={L('سبب عدم القبول (مطلوب)، مثال: الوثيقة غير معتمدة، أو لا تخص هذا الكود', 'Reason it is not accepted (required), e.g. the document is not approved, or it is not about this code')} value={c.reason} onChange={e => setPickd(p => ({ ...p, [k]: { ok: false, reason: e.target.value } }))} />}</li>)}</ol>
      </Modal>
    </div>
  )
}
