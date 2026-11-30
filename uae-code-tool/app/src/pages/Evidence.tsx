import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useApp } from '../store/state'
import { useViewState } from '../store/viewState'
import { master, effective, departmentOf, deptName, sortIds } from '../store/scoring'
import { evidenceSupported, linkEvidenceRoot, pickFolderToScan, scanEvidence, rememberScan, recallScan, openScannedFile, canOpenScanned, type ScanResult, type ScanFile, type FileKind } from '../store/evidenceFolder'
import { pick, pickDesc } from '../i18n'
import { PageHeader, Empty, StatePill, fmtDate, fmtPct, useToast, errMsg, InfoTip } from '../components/ui'
import { FilterBar, FilterChip, FilterSearch, FilterTabs } from '../components/filters'
import { Donut, Columns, Ring } from '../components/charts'
import { Icon, type IconName } from '../components/icons'
import { norm } from '../components/Shell'

/* Evidence archive: what is in the shared evidence folder right now — per code, per department and per pillar — read
 * straight from the folder (names, types, sizes, dates), and compared with the evidence recorded in the tool.
 * Nothing is read until the person presses Scan; the last inventory is kept on this computer. */
let lastScan: ScanResult | null = null

const KINDS: { k: FileKind; short: string; ar: string; en: string; color: string }[] = [
  { k: 'pdf', short: 'PDF', ar: 'PDF', en: 'PDF', color: '#c0392b' }, { k: 'word', short: 'DOC', ar: 'Word', en: 'Word', color: '#2b579a' }, { k: 'excel', short: 'XLS', ar: 'Excel', en: 'Excel', color: '#217346' },
  { k: 'ppt', short: 'PPT', ar: 'PowerPoint', en: 'PowerPoint', color: '#d0562b' }, { k: 'image', short: 'IMG', ar: 'صور', en: 'Images', color: '#8e44ad' }, { k: 'mail', short: 'MAIL', ar: 'بريد إلكتروني', en: 'Email', color: '#0f7b8a' },
  { k: 'media', short: 'AV', ar: 'صوت وفيديو', en: 'Audio & video', color: '#b7791f' }, { k: 'zip', short: 'ZIP', ar: 'ملفات مضغوطة', en: 'Archives', color: '#5b6472' }, { k: 'text', short: 'TXT', ar: 'نصوص', en: 'Text', color: '#3f7d6e' },
  { k: 'link', short: 'LNK', ar: 'اختصارات', en: 'Shortcuts', color: '#94a3b8' }, { k: 'other', short: 'ETC', ar: 'أخرى', en: 'Other', color: '#a8a29e' },
]
const KIND = new Map(KINDS.map(x => [x.k, x]))
const fmtSize = (b: number) => b >= 1073741824 ? (b / 1073741824).toFixed(1) + ' GB' : b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : b >= 1024 ? Math.round(b / 1024) + ' KB' : b + ' B'
type Flag = 'ok' | 'unlinked' | 'missing' | 'empty' | 'nofolder'
type Tab = 'codes' | 'files' | 'loose'
const PAGE = 250

export default function Evidence() {
  const { t, lang, snap, cycleId } = useApp(); const cfg = snap!.config; const cy = cycleId!; const toast = useToast()
  const L = (ar: string, en: string) => lang === 'ar' ? ar : en
  const [scan, setScan] = useState<ScanResult | null>(lastScan); const [busy, setBusy] = useState<{ n: number; dir: string } | null>(null); const stop = useRef({ now: false })
  useEffect(() => { let on = true; if (!lastScan) void recallScan().then(r => { if (on && r && !lastScan) { lastScan = r; setScan(r) } }); return () => { on = false } }, [])
  const [vs, setVs] = useViewState('evidence', { p: '', dep: '', kind: '', cov: '', q: '', tab: 'codes' as Tab, sort: 'new' })
  const { p, dep, kind, cov, q, tab, sort } = vs
  const [open, setOpen] = useState<Set<string>>(new Set()); const [limit, setLimit] = useState(PAGE)
  useEffect(() => { setLimit(PAGE) }, [p, dep, kind, cov, q, tab, sort])
  const day = (ms: number) => ms ? new Date(ms).toLocaleDateString(lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'
  const n0 = (x: number) => x.toLocaleString('en')
  const dayShort = (ms: number) => ms ? new Date(ms).toLocaleDateString(lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { day: '2-digit', month: 'short' }) : '—'
  const kindName = (k: FileKind) => { const x = KIND.get(k)!; return lang === 'ar' ? x.ar : x.en }

  const run = async (other: boolean) => {
    if (!evidenceSupported()) { toast(L('هذا المتصفح لا يسمح بقراءة المجلدات. استخدم Edge أو Chrome على الكمبيوتر.', 'This browser cannot read folders. Use Edge or Chrome on a computer.'), 'bad'); return }
    try {
      const dir = other ? await pickFolderToScan() : await linkEvidenceRoot(); if (!dir) return
      stop.current = { now: false }; setBusy({ n: 0, dir: '' }); let last = 0
      const r = await scanEvidence(dir, master.codes.map(c => c.id), master.pillars.map(x => x.id), (n, d) => { const now = Date.now(); if (now - last > 120) { last = now; setBusy({ n, dir: d }) } }, stop.current)
      lastScan = r; setScan(r); setOpen(new Set()); void rememberScan(r)
      toast(`${L('تم الفحص', 'Scan complete')}: ${n0(r.files.length)} ${L('ملف في', 'files in')} ${n0(r.folders)} ${L('مجلد', 'folders')}`, 'ok')
    } catch (e) { if ((e as DOMException)?.name !== 'AbortError') toast(errMsg(e, t), 'bad') } finally { setBusy(null) }
  }

  /* every code with its folder contents and what the tool has on record for it */
  const rows = useMemo(() => {
    const by = new Map<string, ScanFile[]>(); if (scan) for (const f of scan.files) if (f.codeId) { const a = by.get(f.codeId); if (a) a.push(f); else by.set(f.codeId, [f]) }
    return master.codes.map(c => { const e = effective(snap!, cy, c.id); const files = (by.get(c.id) || []).slice().sort((a, b) => b.modified - a.modified)
      const rec = c.requirements.filter(r => (e.answer?.items[String(r.n)]?.evidence || []).length > 0).length
      const size = files.reduce((s, f) => s + f.size, 0); const latest = files[0]?.modified || 0; const folder = scan?.codeFolders[c.id] || ''
      const flag: Flag | null = !scan ? null : files.length ? (rec ? 'ok' : 'unlinked') : rec ? 'missing' : folder ? 'empty' : 'nofolder'
      return { c, state: e.state, dept: departmentOf(snap!, cy, c.id) || '', files, rec, size, latest, folder, flag } }).sort((a, b) => sortIds(a.c.id, b.c.id))
  }, [scan, snap, cy])
  const rowOf = useMemo(() => new Map(rows.map(r => [r.c.id, r])), [rows])
  const loose = useMemo(() => scan ? scan.files.filter(f => !f.codeId) : [], [scan])
  const filed = useMemo(() => scan ? scan.files.filter(f => f.codeId) : [], [scan])
  const tot = useMemo(() => { const files = scan?.files || []; const kinds = new Map<FileKind, { n: number; size: number }>()
    for (const f of files) { const k = kinds.get(f.kind) || { n: 0, size: 0 }; k.n++; k.size += f.size; kinds.set(f.kind, k) }
    const newest = files.reduce<ScanFile | null>((m, f) => !m || f.modified > m.modified ? f : m, null); const week = Date.now() - 7 * 864e5
    const c = (f: Flag) => rows.filter(r => r.flag === f).length
    return { n: files.length, size: files.reduce((s, f) => s + f.size, 0), kinds, newest, week: files.filter(f => f.modified >= week).length, withFiles: rows.filter(r => r.files.length).length,
      ok: c('ok'), unlinked: c('unlinked'), missing: c('missing'), empty: c('empty'), nofolder: c('nofolder'), recorded: rows.filter(r => r.rec).length } }, [scan, rows])
  const kindParts = KINDS.filter(x => tot.kinds.get(x.k)).map(x => ({ key: x.k, label: lang === 'ar' ? x.ar : x.en, value: tot.kinds.get(x.k)!.n, color: x.color }))
  /* uploads per week (by the file's last-modified date), the last 10 weeks */
  const weeks = useMemo(() => { const out: { key: string; label: string; value: number; text?: string }[] = []; if (!scan) return out
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 1) % 7)); const start = d.getTime() // week starts on Saturday... the label shows its first day
    for (let i = 9; i >= 0; i--) { const a = start - i * 7 * 864e5, b = a + 7 * 864e5; const lbl = new Date(a).toLocaleDateString(lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { day: '2-digit', month: 'short' })
      out.push({ key: String(a), label: lbl, value: scan.files.filter(f => f.modified >= a && f.modified < b).length, text: L('أسبوع يبدأ', 'Week of') + ' ' + lbl }) }
    return out }, [scan, lang])
  const group = (key: (r: typeof rows[number]) => string) => { const m = new Map<string, { codes: number; withFiles: number; files: number; size: number; latest: number; missing: number; kinds: Map<FileKind, number> }>()
    for (const r of rows) { const k = key(r); const g = m.get(k) || { codes: 0, withFiles: 0, files: 0, size: 0, latest: 0, missing: 0, kinds: new Map() }; g.codes++; if (r.files.length) g.withFiles++; g.files += r.files.length; g.size += r.size; g.latest = Math.max(g.latest, r.latest); if (r.flag === 'missing') g.missing++
      for (const f of r.files) g.kinds.set(f.kind, (g.kinds.get(f.kind) || 0) + 1); m.set(k, g) }
    return m }
  const byPillar = useMemo(() => group(r => r.c.pillar), [rows])
  const byDept = useMemo(() => [...group(r => r.dept || '_none').entries()].sort((a, b) => (a[0] === '_none' ? 1 : 0) - (b[0] === '_none' ? 1 : 0) || b[1].files - a[1].files || b[1].codes - a[1].codes), [rows])

  /* explorer: the same filters drive the code list and the file list */
  const hit = (s: string) => !q || norm(s).includes(norm(q))
  const codeRows = useMemo(() => rows.filter(r => (!p || r.c.pillar === p) && (!dep || (dep === '_none' ? !r.dept : r.dept === dep)) && (!kind || r.files.some(f => f.kind === kind))
    && (!cov || (cov === 'has' ? r.files.length > 0 : cov === 'none' ? r.files.length === 0 : r.flag === cov))
    && (hit(r.c.id + ' ' + r.c.desc_ar + ' ' + r.c.desc_en) || r.files.some(f => hit(f.name)))), [rows, p, dep, kind, cov, q])
  const fileRows = useMemo(() => { const src = tab === 'loose' ? loose : filed
    const out = src.filter(f => (!p || f.pillarId === p) && (!kind || f.kind === kind) && (tab === 'loose' || ((!dep || (dep === '_none' ? !rowOf.get(f.codeId!)?.dept : rowOf.get(f.codeId!)?.dept === dep)) && (!cov || cov === 'has' || rowOf.get(f.codeId!)?.flag === cov))) && hit(f.name + ' ' + f.dir + ' ' + (f.codeId || '')))
    const cmp: Record<string, (a: ScanFile, b: ScanFile) => number> = { new: (a, b) => b.modified - a.modified, old: (a, b) => a.modified - b.modified, big: (a, b) => b.size - a.size, name: (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }), code: (a, b) => sortIds(a.codeId || '', b.codeId || '') || b.modified - a.modified }
    return out.sort(cmp[sort] || cmp.new) }, [tab, loose, filed, p, dep, kind, cov, q, sort, rowOf])
  const active = [p, dep, kind, cov, q].filter(Boolean).length; const clear = () => setVs({ p: '', dep: '', kind: '', cov: '', q: '' })
  const goExplore = (patch: Partial<typeof vs>) => { setVs({ p: '', dep: '', kind: '', cov: '', q: '', ...patch }); setTimeout(() => document.getElementById('ev-explorer')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60) }
  const toggle = (id: string) => setOpen(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  const exportCsv = () => {
    const src = tab === 'codes' ? (scan?.files || []).filter(f => !f.codeId || codeRows.some(r => r.c.id === f.codeId)) : fileRows
    const esc = (v: string | number) => { const s = String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s }
    const head = [L('الكود', 'Code'), L('المحور', 'Pillar'), L('الإدارة المسؤولة', 'Responsible department'), L('اسم الملف', 'File name'), L('النوع', 'Type'), L('الامتداد', 'Extension'), L('الحجم (بايت)', 'Size (bytes)'), L('الحجم', 'Size'), L('آخر تعديل', 'Last modified'), L('المجلد', 'Folder')]
    const lines = src.slice().sort((a, b) => sortIds(a.codeId || '~', b.codeId || '~') || a.name.localeCompare(b.name)).map(f => { const r = f.codeId ? rowOf.get(f.codeId) : null
      return [f.codeId || '', f.pillarId || '', r ? deptName(cfg, r.dept, lang) : '', f.name, kindName(f.kind), f.ext, f.size, fmtSize(f.size), f.modified ? new Date(f.modified).toISOString().slice(0, 16).replace('T', ' ') : '', f.dir].map(esc).join(',') })
    const blob = new Blob(['﻿' + [head.map(esc).join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `UAE-Code-Evidence-Archive_${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }

  const KindTag = ({ f }: { f: { kind: FileKind; ext: string } }) => <span className="fk" style={{ '--fk': KIND.get(f.kind)!.color } as React.CSSProperties} title={kindName(f.kind)}>{(f.ext || '—').slice(0, 5)}</span>
  const KindBar = ({ kinds, total }: { kinds: Map<FileKind, number>; total: number }) => total ? <span className="stackbar" aria-hidden="true">{KINDS.map(x => kinds.get(x.k) ? <i key={x.k} style={{ flex: kinds.get(x.k), background: x.color }} title={`${lang === 'ar' ? x.ar : x.en}: ${kinds.get(x.k)}`} /> : null)}</span> : <span className="stackbar" aria-hidden="true" />
  const Cover = ({ a, b }: { a: number; b: number }) => <span className="mbar-cell"><span className="mbar"><i style={{ width: `${b ? a / b * 100 : 0}%`, background: 'var(--ok)' }} /></span><b className="num" dir="ltr">{a} / {b}</b></span>
  const FLAG: Record<Flag, [string, string, string]> = { ok: ['ok', L('ملفات ومسجّل', 'Files + recorded'), L('في المجلد ملفات، وفي الأداة دليل مسجّل لهذا الكود.', 'The folder has files and the tool has evidence recorded for this code.')],
    unlinked: ['info', L('ملفات غير مسجّلة', 'Files, not recorded'), L('في المجلد ملفات، لكن لم يُسجَّل أي دليل لهذا الكود في الأداة بعد.', 'The folder has files, but no evidence is recorded for this code in the tool yet.')],
    missing: ['bad', L('مسجّل بلا ملفات', 'Recorded, no files'), L('في الأداة دليل مسجّل لهذا الكود، لكن مجلده فارغ أو غير موجود.', 'The tool has evidence recorded for this code, but its folder is empty or missing.')],
    empty: ['warn', L('مجلد فارغ', 'Empty folder'), L('مجلد الكود موجود وليس فيه أي ملف.', 'The code folder exists and holds no file.')],
    nofolder: ['muted', L('لا يوجد مجلد', 'No folder'), L('لم يُعثر على مجلد بهذا الرقم داخل المجلد المفحوص.', 'No folder with this number was found in the scanned folder.')] }
  const FlagPill = ({ f }: { f: Flag | null }) => f ? <span className={`pill pill-${FLAG[f][0]}`} title={FLAG[f][2]}>{FLAG[f][1]}</span> : <span className="text-muted">—</span>
  const FileLine = ({ f, withCode, base }: { f: ScanFile; withCode?: boolean; base?: string }) => { const can = canOpenScanned(f); const sub = base !== undefined ? (f.dir === base ? '' : f.dir.startsWith(base + ' / ') ? f.dir.slice(base.length + 3) : f.dir) : (f.dir || '/')
    return <tr><td className="w-14"><KindTag f={f} /></td>
      <td className="min-w-0">{can ? <button type="button" className="ev-open" onClick={() => { void openScannedFile(f).catch(e => toast(errMsg(e, t), 'bad')) }} title={L('فتح الملف', 'Open the file')}>{f.name}</button> : <span className="ev-name">{f.name}</span>}{sub && <div className="ev-dir" dir="auto">{base !== undefined && <Icon name="folder" style={{ width: 11, height: 11, display: 'inline', verticalAlign: '-1px' }} />} {sub}</div>}</td>
      {withCode && <td className="whitespace-nowrap">{f.codeId ? <a className="code-id no-underline" href={'#/code/' + f.codeId}>{f.codeId}</a> : <span className="text-muted">—</span>}</td>}
      {withCode && <td className="text-sm">{f.codeId ? deptName(cfg, rowOf.get(f.codeId)?.dept, lang) || '—' : '—'}</td>}
      <td className="num whitespace-nowrap text-end" dir="ltr">{fmtSize(f.size)}</td><td className="num whitespace-nowrap">{day(f.modified)}</td></tr> }
  const Sec = ({ icon, title, hint, right, children, id }: { icon: IconName; title: ReactNode; hint?: ReactNode; right?: ReactNode; children: ReactNode; id?: string }) => <section id={id} className="card pad mb-4 scroll-mt-20">
    <div className="flex items-start justify-between gap-3 mb-4"><div className="min-w-0"><h2 className="card-title"><Icon name={icon} className="text-accent-ink" />{title}</h2>{hint && <p className="card-hint">{hint}</p>}</div>{right}</div>{children}</section>

  return (
    <div>
      <PageHeader eyebrow={t('insights')} title={t('evArchive')} sub={L('ما الموجود فعلًا في مجلد الأدلة المشترك: لكل كود، ولكل إدارة، ولكل محور.', 'What is actually in the shared evidence folder: per code, per department and per pillar.')}
        actions={<><button className="btn btn-sm" disabled={!scan || !!busy} onClick={exportCsv} title={L('قائمة الملفات الظاهرة كملف CSV يفتح في Excel', 'The listed files as a CSV file that opens in Excel')}><Icon name="download" />{L('تصدير الجرد', 'Export inventory')}</button>
          <button className="btn btn-sm" disabled={!!busy} onClick={() => run(true)} title={L('فحص أي مجلد آخر، مثل مجلد منسقي الإدارات، دون تغيير المجلد المربوط', 'Scan any other folder, such as the focal points folder, without changing the linked one')}><Icon name="folder" />{L('فحص مجلد آخر', 'Scan another folder')}</button>
          <button className="btn btn-primary btn-sm" disabled={!!busy} onClick={() => run(false)}><Icon name="refresh" />{scan ? L('إعادة الفحص', 'Scan again') : L('فحص مجلد الأدلة', 'Scan the evidence folder')}</button></>} />

      {busy && <div className="card pad mb-4 flex flex-wrap items-center gap-3 ev-busy" role="status"><span className="ev-spin" aria-hidden="true" /><div className="min-w-0 flex-1"><div className="font-semibold">{L('جارٍ فحص المجلد…', 'Scanning the folder…')} <span className="num">{n0(busy.n)}</span> {L('ملف', 'files')}</div><div className="text-xs text-muted truncate" dir="auto">{busy.dir || '…'}</div></div>
        <button className="btn btn-sm" onClick={() => { stop.current.now = true }}>{L('إيقاف', 'Stop')}</button></div>}

      {!scan && !busy && <Empty icon="folder" title={L('لم يُفحص مجلد الأدلة على هذا الكمبيوتر بعد', 'The evidence folder has not been scanned on this computer yet')}>
        <p className="measure mx-auto">{L('اضغط «فحص مجلد الأدلة» واختر المجلد المشترك. تقرأ الأداة أسماء الملفات وأنواعها وأحجامها وتواريخها فقط، ولا تغيّر أو تنقل أي ملف.', 'Press "Scan the evidence folder" and choose the shared folder. The tool only reads file names, types, sizes and dates; it does not change or move any file.')}</p>
        <div className="flex flex-wrap gap-2 justify-center mt-3"><button className="btn btn-primary" onClick={() => run(false)}><Icon name="refresh" />{L('فحص مجلد الأدلة', 'Scan the evidence folder')}</button><button className="btn" onClick={() => run(true)}><Icon name="folder" />{L('فحص مجلد آخر', 'Scan another folder')}</button></div>
        {!evidenceSupported() && <p className="text-sm text-bad-ink mt-3">{L('هذا المتصفح لا يسمح بقراءة المجلدات. افتح الأداة في Edge أو Chrome على الكمبيوتر.', 'This browser cannot read folders. Open the tool in Edge or Chrome on a computer.')}</p>}
      </Empty>}

      {scan && <>
        {/* 1. the folder at a glance */}
        <section className="card results-hero mb-4" aria-labelledby="ev-title">
          <div className="results-head"><div className="min-w-0"><div className="eyebrow">{L('آخر فحص', 'Last scan')}: <bdi className="num">{fmtDate(scan.at, lang)}</bdi></div><h2 id="ev-title" className="sec-title !m-0"><Icon name="folder" className="text-accent-ink" /><bdi dir="auto">{scan.root}</bdi></h2>
            <p className="card-hint measure">{n0(scan.folders)} {L('مجلد', 'folders')} · {n0(tot.n)} {L('ملف', 'files')} · {fmtSize(tot.size)}{scan.truncated && <b className="text-bad-ink"> · {L('توقف الفحص عند الحد الأقصى للملفات', 'The scan stopped at the file limit')}</b>}{scan.errors > 0 && <> · {scan.errors} {L('عنصر تعذرت قراءته', 'items could not be read')}</>}</p></div></div>
          <div className="results-grid">
            <div className="hero-kpi"><Ring value={tot.withFiles / master.codes.length * 100} size={136} tone="ok" sub={L('تغطية', 'coverage')} />
              <div className="min-w-0"><div className="hero-label">{L('أكواد لها ملفات', 'Codes with files')}<InfoTip title={L('أكواد لها ملفات', 'Codes with files')}><span className="f">{L('أكواد في مجلدها ملف واحد على الأقل ÷ كل الأكواد', 'Codes whose folder holds at least one file ÷ all codes')}</span><ul><li>{L('الملف يُحسب للكود الذي يحمل المجلد رقمه، في أي مستوى داخل المجلد المفحوص.', 'A file counts for the code whose number its folder carries, at any depth inside the scanned folder.')}</li><li>{L('ملف سائب يبدأ اسمه برقم كود يُحسب لذلك الكود.', 'A loose file whose own name starts with a code number counts for that code.')}</li></ul><div className="now">{t('calcNow')}: <bdi dir="ltr" className="num">{tot.withFiles} ÷ {master.codes.length} = {fmtPct(tot.withFiles / master.codes.length * 100)}</bdi></div></InfoTip></div>
                <div className="hero-sub"><bdi dir="ltr" className="num"><b>{tot.withFiles}</b> / {master.codes.length}</bdi> {t('codesCount')}</div>
                <dl className="hero-dl"><div><dt>{FLAG.empty[1]}</dt><dd className="num">{tot.empty}</dd></div><div><dt>{FLAG.nofolder[1]}</dt><dd className="num">{tot.nofolder}</dd></div><div><dt>{L('ملفات خارج الأكواد', 'Files outside codes')}</dt><dd className="num">{n0(loose.length)}</dd></div></dl></div></div>
            <div className="hero-kpi"><Donut parts={kindParts} center={[n0(tot.n), L('ملف', 'files')]} legend={false} size={136} fit />
              <div className="min-w-0"><div className="hero-label">{L('الملفات المرفوعة', 'Files uploaded')}</div><div className="hero-sub">{L('الحجم الكلي', 'Total size')} <bdi dir="ltr" className="num"><b>{fmtSize(tot.size)}</b></bdi></div>
                <dl className="hero-dl"><div><dt>{L('أنواع الملفات', 'File types')}</dt><dd className="num">{tot.kinds.size}</dd></div><div><dt>{L('آخر 7 أيام', 'Last 7 days')}</dt><dd className="num">{n0(tot.week)}</dd></div><div><dt>{L('متوسط الملفات لكل كود', 'Average files per code')}</dt><dd className="num">{tot.withFiles ? (filed.length / tot.withFiles).toFixed(1) : '—'}</dd></div></dl></div></div>
            <div className="results-side">
              <div className="side-row"><span>{L('المطابقة مع الأداة', 'Match with the tool')}<InfoTip title={L('المطابقة مع الأداة', 'Match with the tool')}><span className="f">{L('ملفات المجلد مقابل الأدلة المسجّلة في إجابات الأكواد', 'Folder files against the evidence recorded in the code answers')}</span><ul><li><b>{FLAG.ok[1]}</b>: {FLAG.ok[2]}</li><li><b>{FLAG.missing[1]}</b>: {FLAG.missing[2]}</li><li><b>{FLAG.unlinked[1]}</b>: {FLAG.unlinked[2]}</li></ul></InfoTip></span><b className="num" dir="ltr">{tot.recorded} {L('مسجّل', 'recorded')}</b></div>
              {(['ok', 'missing', 'unlinked'] as Flag[]).map(f => <button key={f} type="button" className={`ev-match ev-${FLAG[f][0]}`} onClick={() => goExplore({ cov: f, tab: 'codes' })} title={FLAG[f][2]}><span>{FLAG[f][1]}</span><b className="num">{tot[f as 'ok']}</b></button>)}
              {tot.newest && <div className="text-xs text-muted min-w-0"><div>{L('أحدث ملف', 'Newest file')}</div><div className="truncate text-fg-2" dir="auto" title={tot.newest.name}>{tot.newest.name}</div><span className="num">{tot.newest.codeId ? tot.newest.codeId + ' · ' : ''}{day(tot.newest.modified)}</span></div>}
            </div>
          </div>
        </section>

        {/* 2. types and upload activity */}
        <div className="grid lg:grid-cols-2 gap-4">
          <Sec icon="layers" title={L('أنواع الملفات', 'File types')} hint={L('العدد والحجم لكل نوع. اضغط نوعًا لعرض ملفاته.', 'Count and size per type. Click a type to list its files.')}>
            {kindParts.length === 0 ? <p className="text-muted text-sm m-0">{L('لا توجد ملفات.', 'No files.')}</p> : <div className="ev-kinds">{KINDS.filter(x => tot.kinds.get(x.k)).sort((a, b) => tot.kinds.get(b.k)!.n - tot.kinds.get(a.k)!.n).map(x => { const k = tot.kinds.get(x.k)!
              return <button type="button" key={x.k} className="ev-kind" onClick={() => goExplore({ kind: x.k, tab: 'files' })}><i className="chart-swatch" style={{ background: x.color }} /><span className="ev-kind-n">{lang === 'ar' ? x.ar : x.en}</span><span className="mbar"><i style={{ width: `${k.n / tot.n * 100}%`, background: x.color }} /></span><b className="num">{n0(k.n)}</b><span className="num text-muted text-xs" dir="ltr">{fmtSize(k.size)}</span></button> })}</div>}
          </Sec>
          <Sec icon="chart" title={L('نشاط الرفع', 'Upload activity')} hint={L('عدد الملفات حسب أسبوع آخر تعديل لها، لآخر 10 أسابيع.', 'Files by the week they were last modified, over the last 10 weeks.')}>
            <Columns items={weeks} height={170} tip={i => <><b>{i.text}</b><div className="num">{n0(i.value)} {L('ملف', 'files')}</div></>} />
          </Sec>
        </div>

        {/* 3. by pillar */}
        <Sec icon="layers" title={L('حسب المحور', 'By pillar')} hint={L('المحاور الثمانية: كم كودًا في كل محور له ملفات، وعدد الملفات وأنواعها. اضغط محورًا لعرض أكواده.', 'The eight pillars: how many codes in each have files, and the files and their types. Click a pillar to list its codes.')}>
          <div className="ptiles">{master.pillars.map(pl => { const g = byPillar.get(pl.id) || { codes: 0, withFiles: 0, files: 0, size: 0, latest: 0, missing: 0, kinds: new Map<FileKind, number>() }
            return <button type="button" key={pl.id} className="ptile ev-ptile" onClick={() => goExplore({ p: pl.id, tab: 'codes' })}>
              <span className="ptile-head"><span className="code-id">{pl.id}</span><span className="ptile-name">{pick(lang, pl)}</span></span>
              <span className="ptile-body"><Ring value={g.codes ? g.withFiles / g.codes * 100 : 0} size={72} tone="ok" />
                <span className="ptile-dl"><span><span className="dt">{L('أكواد لها ملفات', 'Codes with files')}</span><b className="num" dir="ltr">{g.withFiles} / {g.codes}</b></span><span><span className="dt">{L('الملفات', 'Files')}</span><b className="num">{n0(g.files)}</b></span><span><span className="dt">{L('الحجم', 'Size')}</span><b className="num" dir="ltr">{fmtSize(g.size)}</b></span></span></span>
              <KindBar kinds={g.kinds} total={g.files} /><span className="text-xs text-muted flex justify-between gap-2"><span className="whitespace-nowrap">{L('آخر رفع', 'Latest')}: <span className="num">{dayShort(g.latest)}</span></span>{g.missing > 0 && <span className="text-bad-ink whitespace-nowrap" title={FLAG.missing[2]}><span className="num">{g.missing}</span> {L('بلا ملفات', 'no files')}</span>}</span>
            </button> })}</div>
        </Sec>

        {/* 4. by department */}
        <Sec icon="users" title={L('حسب الإدارة', 'By department')} hint={L('لكل إدارة مسؤولة: تغطية أكوادها بالملفات، وعدد الملفات وحجمها وآخر رفع. اضغط صفًا لعرض أكواده.', 'For each responsible department: how many of its codes have files, the file count, size and latest upload. Click a row to list its codes.')}>
          <div className="overflow-x-auto"><table className="tbl res-tbl ev-tbl"><thead><tr><th>{t('department')}</th><th>{L('أكواد لها ملفات', 'Codes with files')}</th><th>{L('الملفات', 'Files')}</th><th>{L('الأنواع', 'Types')}</th><th>{L('الحجم', 'Size')}</th><th>{L('آخر رفع', 'Latest upload')}</th><th>{FLAG.missing[1]}</th></tr></thead>
            <tbody>{byDept.map(([id, g]) => <tr key={id} className="ev-click" onClick={() => goExplore({ dep: id, tab: 'codes' })}><td className="font-semibold">{id === '_none' ? L('بدون إدارة', 'No department') : deptName(cfg, id, lang) || id}</td><td><Cover a={g.withFiles} b={g.codes} /></td><td className="num font-semibold">{n0(g.files)}</td><td style={{ minWidth: '7rem' }}><KindBar kinds={g.kinds} total={g.files} /></td><td className="num whitespace-nowrap" dir="ltr">{fmtSize(g.size)}</td><td className="num whitespace-nowrap">{day(g.latest)}</td><td className={`num ${g.missing ? 'text-bad-ink font-semibold' : 'text-muted'}`}>{g.missing}</td></tr>)}</tbody>
            <tfoot><tr><td>{L('الإجمالي', 'Total')}</td><td><Cover a={tot.withFiles} b={master.codes.length} /></td><td className="num">{n0(filed.length)}</td><td /><td className="num" dir="ltr">{fmtSize(filed.reduce((s, f) => s + f.size, 0))}</td><td /><td className="num">{tot.missing}</td></tr></tfoot></table></div>
        </Sec>

        {/* 5. explorer: codes and files */}
        <div id="ev-explorer" className="scroll-mt-20">
          <FilterBar shown={tab === 'codes' ? codeRows.length : fileRows.length} total={tab === 'codes' ? rows.length : tab === 'files' ? filed.length : loose.length} active={active} onClear={clear}
            tabs={<FilterTabs label={L('العرض', 'View')} value={tab} onChange={k => setVs({ tab: k })} tabs={[{ k: 'codes', label: L('الأكواد', 'Codes'), n: rows.length, icon: 'book' }, { k: 'files', label: L('كل الملفات', 'All files'), n: filed.length, icon: 'copy' }, { k: 'loose', label: L('خارج الأكواد', 'Outside codes'), n: loose.length, icon: 'alert' }]} />}>
            <FilterChip label={t('pillar')} icon="layers" value={p} onChange={v => setVs({ p: v })}><option value="">{t('all')}</option>{master.pillars.map(x => <option key={x.id} value={x.id}>{x.id} · {pick(lang, x)}</option>)}</FilterChip>
            {tab !== 'loose' && <FilterChip label={t('department')} icon="users" value={dep} onChange={v => setVs({ dep: v })}><option value="">{t('all')}</option>{byDept.map(([id]) => <option key={id} value={id}>{id === '_none' ? L('بدون إدارة', 'No department') : deptName(cfg, id, lang) || id}</option>)}</FilterChip>}
            <FilterChip label={L('نوع الملف', 'File type')} icon="copy" value={kind} onChange={v => setVs({ kind: v })}><option value="">{t('all')}</option>{KINDS.filter(x => tot.kinds.get(x.k)).map(x => <option key={x.k} value={x.k}>{lang === 'ar' ? x.ar : x.en} ({tot.kinds.get(x.k)!.n})</option>)}</FilterChip>
            {tab !== 'loose' && <FilterChip label={L('حالة الأدلة', 'Evidence state')} icon="checkCircle" value={cov} onChange={v => setVs({ cov: v })}><option value="">{t('all')}</option><option value="has">{L('لها ملفات', 'Has files')} ({tot.withFiles})</option>{tab === 'codes' && <option value="none">{L('بلا ملفات', 'No files')} ({rows.length - tot.withFiles})</option>}{(['ok', 'missing', 'unlinked', ...(tab === 'codes' ? ['empty', 'nofolder'] : [])] as Flag[]).map(f => <option key={f} value={f}>{FLAG[f][1]} ({tot[f as 'ok']})</option>)}</FilterChip>}
            {tab !== 'codes' && <FilterChip label={L('الترتيب', 'Sort')} icon="filter" value={sort} onChange={v => setVs({ sort: v })} plain><option value="new">{L('الأحدث أولًا', 'Newest first')}</option><option value="old">{L('الأقدم أولًا', 'Oldest first')}</option><option value="big">{L('الأكبر حجمًا', 'Largest first')}</option><option value="name">{L('الاسم', 'Name')}</option><option value="code">{L('رقم الكود', 'Code number')}</option></FilterChip>}
            <FilterSearch value={q} onChange={v => setVs({ q: v })} placeholder={L('ابحث باسم الملف أو رقم الكود', 'Search by file name or code number')} />
          </FilterBar>

          {tab === 'codes' && (codeRows.length === 0 ? <Empty icon="search" title={t('noMatches')}><button className="btn btn-sm mt-2" onClick={clear}>{t('resetFilters')}</button></Empty> :
            <div className="card overflow-x-auto"><table className="tbl ev-tbl"><thead><tr><th className="w-8" /><th>{t('code')}</th><th>{t('codeText')}</th><th>{t('department')}</th><th>{t('status')}</th><th>{L('الملفات', 'Files')}</th><th>{L('الحجم', 'Size')}</th><th>{L('آخر رفع', 'Latest upload')}</th><th title={L('متطلبات لها دليل مسجّل في الأداة', 'Requirements with evidence recorded in the tool')}>{L('مسجّل في الأداة', 'Recorded in tool')}</th><th>{L('المطابقة', 'Match')}</th></tr></thead>
              <tbody>{codeRows.slice(0, limit).map(r => { const isOpen = open.has(r.c.id); const kinds = new Map<FileKind, number>(); for (const f of r.files) kinds.set(f.kind, (kinds.get(f.kind) || 0) + 1)
                return <Fragment key={r.c.id}><tr className={r.files.length ? 'ev-click' : ''} onClick={r.files.length ? () => toggle(r.c.id) : undefined}>
                  <td>{r.files.length > 0 && <button type="button" className="ev-exp" aria-expanded={isOpen} aria-label={`${L('ملفات الكود', 'Files of code')} ${r.c.id}`} onClick={e => { e.stopPropagation(); toggle(r.c.id) }}><Icon name="chevronL" /></button>}</td>
                  <td><a className="code-id no-underline" href={'#/code/' + r.c.id} onClick={e => e.stopPropagation()}>{r.c.id}</a></td><td className="max-w-md"><span className="ev-clip">{pickDesc(lang, r.c)}</span></td><td className="text-sm">{deptName(cfg, r.dept, lang) || '—'}</td><td><StatePill state={r.state} /></td>
                  <td>{r.files.length ? <span className="flex items-center gap-2"><b className="num">{r.files.length}</b><span className="flex flex-wrap gap-1">{KINDS.filter(x => kinds.get(x.k)).map(x => <span key={x.k} className="fk" style={{ '--fk': x.color } as React.CSSProperties} title={`${lang === 'ar' ? x.ar : x.en}: ${kinds.get(x.k)}`}><bdi dir="ltr">{x.short}{kinds.get(x.k)! > 1 && <i className="num"> ×{kinds.get(x.k)}</i>}</bdi></span>)}</span></span> : <span className="text-muted num">0</span>}</td>
                  <td className="num whitespace-nowrap" dir="ltr">{r.files.length ? fmtSize(r.size) : '—'}</td><td className="num whitespace-nowrap">{day(r.latest)}</td><td className="num" dir="ltr">{r.rec} / {r.c.requirements.length}</td><td><FlagPill f={r.flag} /></td></tr>
                  {isOpen && <tr className="ev-files"><td /><td colSpan={9}><div className="ev-dir mb-1" dir="auto"><Icon name="folder" style={{ width: 12, height: 12 }} /> {r.folder || r.files[0]?.dir || '/'}</div><table className="ev-inner"><tbody>{r.files.map(f => <FileLine key={f.dir + '/' + f.name} f={f} base={r.folder || r.files[0]?.dir || ''} />)}</tbody></table></td></tr>}
                </Fragment> })}</tbody></table>
              {codeRows.length > limit && <div className="p-3 text-center"><button className="btn btn-sm" onClick={() => setLimit(limit + PAGE)}>{L('عرض المزيد', 'Show more')} ({codeRows.length - limit})</button></div>}</div>)}

          {tab !== 'codes' && (fileRows.length === 0 ? <Empty icon={tab === 'loose' ? 'checkCircle' : 'search'} title={tab === 'loose' && !active ? L('كل الملفات داخل مجلدات أكواد', 'Every file sits inside a code folder') : t('noMatches')}>{active > 0 && <button className="btn btn-sm mt-2" onClick={clear}>{t('resetFilters')}</button>}</Empty> :
            <div className="card overflow-x-auto">{tab === 'loose' && <p className="card-hint px-4 pt-3">{L('ملفات ليست داخل مجلد يحمل رقم كود، فلا تُحسب لأي كود. انقلها إلى مجلد الكود الصحيح.', 'Files that are not inside a folder carrying a code number, so they count for no code. Move them into the right code folder.')}</p>}
              <table className="tbl ev-tbl"><thead><tr><th>{L('النوع', 'Type')}</th><th>{L('اسم الملف والمجلد', 'File name and folder')}</th><th>{t('code')}</th><th>{t('department')}</th><th className="text-end">{L('الحجم', 'Size')}</th><th>{L('آخر تعديل', 'Last modified')}</th></tr></thead>
                <tbody>{fileRows.slice(0, limit).map(f => <FileLine key={f.dir + '/' + f.name} f={f} withCode />)}</tbody></table>
              {fileRows.length > limit && <div className="p-3 text-center"><button className="btn btn-sm" onClick={() => setLimit(limit + PAGE)}>{L('عرض المزيد', 'Show more')} ({n0(fileRows.length - limit)})</button></div>}</div>)}
        </div>
      </>}
    </div>
  )
}
