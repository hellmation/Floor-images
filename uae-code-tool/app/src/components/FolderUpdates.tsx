import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../store/state'
import { deptName } from '../store/scoring'
import { folderUpdates, type FolderUpdates as Updates } from '../store/folderUpdates'
import { quietFocalRead } from '../pages/Evidence'
import { linkFocalRoot, focalRootState } from '../store/evidenceFolder'
import { Icon } from './icons'
import { useToast, errMsg } from './ui'

/* Tells evaluators which departments put new files in the focal points' folder, and stays until those files are reviewed.
 * Everyone reads the same shared record; a computer that already has permission to read the folder also re-reads it from
 * time to time, so the numbers move on without anybody opening the archive. */
const READ_EVERY = 5 * 60 * 1000, FOLDER_EVERY = 15 * 60 * 1000, CHIPS = 5
const hideKey = (u: string) => 'uae-code-tool:updates-hidden:' + u
const today = () => new Date().toDateString()
type Hidden = { day: string; newest: string; files: number }
const readHidden = (u: string): Hidden | null => { try { return JSON.parse(localStorage.getItem(hideKey(u)) || 'null') as Hidden | null } catch { return null } }

/** The numbers behind the bar and the menu badge; refreshed quietly while the window is in view. */
export function useFolderUpdates(page: string): { up: Updates | null; loaded: boolean; check: () => Promise<boolean> } {
  const { snap, user, cycleId, intake, loadIntake, recordFolderScan } = useApp(); const [loaded, setLoaded] = useState(false)
  const active = !!user && user.role !== 'viewer'
  const rootRef = useRef(''); rootRef.current = intake?.focal?.root || ''
  const read = useCallback(async () => { const r = await quietFocalRead(rootRef.current); if (!r) return false; await recordFolderScan(r, 'focal'); return true }, [recordFolderScan])
  const pageRef = useRef(page); pageRef.current = page
  const tick = useCallback(async () => { if (document.hidden || document.documentElement.classList.contains('intro-presenting')) return   // never in the middle of a presentation
    const v = await loadIntake(60000); setLoaded(true)
    /* the archive pages read the folder themselves; elsewhere it is read only when the shared reading has grown old */
    if (pageRef.current === 'focal' || pageRef.current === 'evidence') return
    if (v?.focal && Date.now() - new Date(v.focal.at).getTime() > FOLDER_EVERY) await read() }, [loadIntake, read])
  const tickRef = useRef(tick); tickRef.current = tick
  useEffect(() => { if (!active) return; void tickRef.current(); const id = window.setInterval(() => { void tickRef.current() }, READ_EVERY); return () => window.clearInterval(id) }, [active])
  const up = useMemo(() => active && snap && cycleId ? folderUpdates(snap, cycleId, intake, user!.id) : null, [active, snap, cycleId, intake, user])
  return { up, loaded, check: read }
}

export function FolderUpdatesBar({ page, up, loaded, check }: { page: string; up: Updates | null; loaded: boolean; check: () => Promise<boolean> }) {
  const { t, lang, snap, user, isAdmin } = useApp(); const toast = useToast(); const uid = user!.id
  const L = (ar: string, en: string) => lang === 'ar' ? ar : en
  const [hidden, setHidden] = useState<Hidden | null>(() => readHidden(uid)); const [all, setAll] = useState(false); const [busy, setBusy] = useState(false)
  if (user!.role === 'viewer' || page === 'focal') return null   // the archive page itself shows the same files in full
  if (!up) return page === 'home' && loaded ? <aside className="upd upd-quiet" id="folder-updates"><span className="upd-ico"><Icon name="folder" /></span><p className="upd-line">{L('لم يُقرأ مجلد منسقي الإدارات بعد. افتح الأرشيف وافحصه لتظهر هنا ملفات الإدارات الجديدة.', 'The focal points\' folder has not been read yet. Open the archive and scan it, and new files from the departments will show here.')}</p><a className="btn btn-sm no-underline" href="#/focal">{L('فتح الأرشيف', 'Open the archive')}</a></aside> : null
  if (!up.files) return null
  /* hidden for the rest of the day, unless something newer arrives */
  if (hidden && hidden.day === today() && up.newest <= hidden.newest && up.files <= hidden.files) return null
  const hide = () => { const h = { day: today(), newest: up.newest, files: up.files }; setHidden(h); try { localStorage.setItem(hideKey(uid), JSON.stringify(h)) } catch { /* hidden until the page is reloaded */ } }
  const name = (id: string) => id === '_none' ? L('بدون إدارة', 'No department') : deptName(snap!.config, id, lang) || id
  const when = (iso: string) => { const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
    const f = new Intl.RelativeTimeFormat(lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { numeric: 'auto' }); return m < 1 ? L('الآن', 'just now') : m < 60 ? f.format(-m, 'minute') : m < 1440 ? f.format(-Math.round(m / 60), 'hour') : f.format(-Math.round(m / 1440), 'day') }
  const files = (n: number) => lang === 'ar' ? (n === 1 ? 'ملف واحد' : n === 2 ? 'ملفان' : `${n} ${n % 100 >= 3 && n % 100 <= 10 ? 'ملفات' : 'ملفًا'}`) : `${n} ${n === 1 ? 'file' : 'files'}`
  const depts = (n: number) => lang === 'ar' ? (n === 1 ? 'إدارة واحدة' : n === 2 ? 'إدارتين' : `${n} ${n % 100 >= 3 && n % 100 <= 10 ? 'إدارات' : 'إدارة'}`) : `${n} ${n === 1 ? 'department' : 'departments'}`
  const mineOnly = up.mineFiles > 0; const pct = up.received ? Math.round(up.reviewed / up.received * 100) : 0
  const shown = all ? up.depts : up.depts.slice(0, CHIPS); const more = up.depts.length - CHIPS
  const recheck = async () => { setBusy(true)
    try { const st = await focalRootState(); if (st === 'none') { location.hash = '#/focal'; return } if (st === 'ask' && !(await linkFocalRoot())) return
      if (await check()) toast(L('تم تحديث أرقام المجلد', 'Folder numbers updated'), 'ok'); else location.hash = '#/focal' }
    catch (e) { if ((e as DOMException)?.name !== 'AbortError') toast(errMsg(e, t), 'bad') } finally { setBusy(false) } }
  const slim = page !== 'home'   // one line on the working pages; Home shows every department
  return <aside className={`upd ${slim ? 'upd-slim' : ''}`} id="folder-updates" aria-label={L('تحديثات مجلدات الإدارات', 'Department folder updates')}>
    <span className="upd-ico"><Icon name="folder" /><span className="upd-dot" aria-hidden="true" /></span>
    <div className="upd-main">
      <p className="upd-title">{L(`${files(up.files)} من ${depts(up.depts.length)} بانتظار المراجعة`, `${files(up.files)} from ${depts(up.depts.length)} waiting for review`)}</p>
      <p className="upd-line">{mineOnly ? <b>{L(`منها ${files(up.mineFiles)} على أكواد مُسندة إليك (${up.mineCodes})`, `${files(up.mineFiles)} on ${up.mineCodes} ${up.mineCodes === 1 ? 'code' : 'codes'} assigned to you`)}</b> : <span>{L('لا شيء منها على أكوادك', 'None on your codes')}</span>}
        {up.newest && <span>{L('آخر إضافة', 'Latest added')} {when(up.newest)}</span>}<span>{L('آخر قراءة للمجلد', 'Folder last read')} {when(up.at)}</span></p>
      {!slim && <div className="upd-chips">{shown.map(d => <a key={d.dept} className={`upd-chip ${d.mine ? 'is-mine' : ''}`} href={`#/focal?dep=${encodeURIComponent(d.dept)}&ik=waiting`} title={`${name(d.dept)} · ${d.codes.length} ${t('codesCount')}${d.newest ? ' · ' + when(d.newest) : ''}`}><span>{name(d.dept)}</span><b className="num">{d.files}</b></a>)}
        {more > 0 && <button type="button" className="upd-chip upd-more" aria-expanded={all} onClick={() => setAll(v => !v)}>{all ? L('عرض أقل', 'Show less') : L(`و${more} أخرى`, `${more} more`)}</button>}</div>}
    </div>
    <div className="upd-side">
      {!slim && <div className="upd-prog" title={L('الملفات التي قُبلت أو لم تُقبل من كل ما وصل', 'Files accepted or not accepted, out of everything received')}><span><b className="num">{up.reviewed}</b> / <span className="num">{up.received}</span> {L('تمت مراجعتها', 'reviewed')}</span><div className="bar thin"><i className="ok" style={{ width: pct + '%' }} /></div></div>}
      <div className="upd-act"><a className="btn btn-primary btn-sm no-underline" id="upd-open" href={`#/focal?ik=waiting${mineOnly && !isAdmin ? '&who=' + encodeURIComponent(uid) : ''}`}>{mineOnly && !isAdmin ? L('مراجعة ملفات أكوادي', 'Review my files') : L('فتح الملفات', 'Open the files')}</a>
        {!slim && <button type="button" className="btn btn-sm" disabled={busy} onClick={() => { void recheck() }}><Icon name="refresh" />{busy ? L('جارٍ القراءة…', 'Reading…') : L('تحقق الآن', 'Check now')}</button>}
        <button type="button" className="btn btn-ghost btn-sm" onClick={hide} title={L('يعود غدًا، أو عند وصول ملفات جديدة', 'Comes back tomorrow, or when new files arrive')}>{L('إخفاء اليوم', 'Hide today')}</button></div>
    </div>
  </aside>
}
