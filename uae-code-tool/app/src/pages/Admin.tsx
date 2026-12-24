import { useLayoutEffect, useEffect, useRef, useState } from 'react'
import { EvidenceCheck } from '../components/EvidenceCheck'
import { useViewState } from '../store/viewState'
import type React from 'react'
import { useApp } from '../store/state'
import { AuditLog } from '../components/AuditLog'
import { master, uid, assigneeOf, deptName, workdaysUntil, DEFAULT_WEEKEND, resolveDept, partnersOf, listedPartners } from '../store/scoring'
import { Avatar, PageHeader, useToast, errMsg, Modal, Req, Opt, fmtDay } from '../components/ui'
import { makePassword } from '../store/password'
import { DEFAULT_EVIDENCE_ROOT } from '../store/evidenceFolder'
import { Icon } from '../components/icons'
import type { Department, Impact, Partner, Project, Role, User } from '../types'
import { parsePartnerLines } from '../store/partnersPaste'

function toDataUrl(file: File): Promise<string> {
  return new Promise((res, rej) => { const img = new Image(); const url = URL.createObjectURL(file)
    img.onload = () => { const s = 192, c = document.createElement('canvas'); c.width = s; c.height = s; const x = c.getContext('2d')!; const m = Math.min(img.width, img.height)
      x.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, s, s); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.82)) }
    img.onerror = rej; img.src = url })
}
/** Text input that keeps a local draft and commits on blur or Enter, so typing never floods the shared file. */
function DraftInput({ value, onCommit, number, min, wrap, ...rest }: { value: string | number; onCommit: (v: string) => void; number?: boolean; min?: number; /** a long name grows onto a second line instead of being cut */ wrap?: boolean } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const [v, setV] = useState(String(value)); const last = useRef(String(value))
  useEffect(() => { if (String(value) !== last.current) { last.current = String(value); setV(String(value)) } }, [value])
  const commit = () => { let out = v.trim(); if (number) { const n = Number(out); if (out === '' || Number.isNaN(n) || (min !== undefined && n < min)) { setV(last.current); return } out = String(n) } if (out !== last.current) { last.current = out; onCommit(out) } else setV(out) }
  const ta = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => { const e = ta.current; if (!e) return; const fit = () => { e.style.height = 'auto'; e.style.height = e.scrollHeight + 2 + 'px' }; fit(); let w = e.clientWidth; const o = new ResizeObserver(() => { if (e.clientWidth !== w) { w = e.clientWidth; fit() } }); o.observe(e); return () => o.disconnect() }, [v, wrap])
  if (wrap) return <textarea ref={ta} rows={1} className="input input-wrap" id={rest.id} dir={rest.dir} aria-label={rest['aria-label']} value={v} onChange={e => setV(e.target.value.replace(/\s*\n\s*/g, ' '))} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }} />
  return <input className="input" {...rest} type={number ? 'number' : rest.type} value={v} onChange={e => setV(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
}
export default function Admin() {
  const { t, lang, snap, saveConfig, user, cycleId } = useApp(); const cfg = snap!.config
  const admins = cfg.users.filter(u => u.active && u.role === 'admin').length
  const lastAdmin = (u: User) => u.role === 'admin' && u.active && admins <= 1
  const toast = useToast()
  type ATab = 'users' | 'partners' | 'projects' | 'departments' | 'settings' | 'audit'
  const urlTab = new URLSearchParams(location.hash.split('?')[1] || '').get('tab') as ATab | null
  const [vs, setVs] = useViewState('admin', { tab: 'users' as ATab }, urlTab ? { tab: urlTab } : undefined); const tab = vs.tab; const setTab = (v: ATab) => setVs({ tab: v })
  /* Timeline of the selected cycle, editable here: its dates, the weekly days off and the official holidays that the working-day count leaves out. */
  const cyc = cfg.cycles.find(c => c.id === cycleId); const weekend = cfg.settings.weekend ?? DEFAULT_WEEKEND; const holidays = cfg.settings.holidays || []
  const [newHol, setNewHol] = useState('')
  const setCycleDate = (k: 'start' | 'end' | 'due', v: string) => { if (!cyc || !v) return; const n = { ...cyc, [k]: v }
    if (!(n.start <= n.end && n.start <= n.due)) { toast(t('badDates'), 'bad'); return }
    commit({ ...cfg, cycles: cfg.cycles.map(c => c.id === cyc.id ? n : c) }, `timeline ${cyc.id} ${k} -> ${v}`) }
  const setWeekend = (d: number, on: boolean) => { const w = on ? [...new Set([...weekend, d])] : weekend.filter(x => x !== d); if (w.length > 6) return; commit({ ...cfg, settings: { ...cfg.settings, weekend: w } }, 'weekend') }
  const setHolidays = (h: string[]) => commit({ ...cfg, settings: { ...cfg.settings, holidays: [...new Set(h)].sort() } }, 'holidays')
  const dayName = (d: number) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar' : 'en', { weekday: 'long' }).format(new Date(2024, 0, 7 + d))
  const [nd, setNd] = useState({ name_ar: '', name_en: '' })
  const [nu, setNu] = useState({ name_ar: '', name_en: '', role: 'evaluator' as Role })
  const [np, setNp] = useState({ name_ar: '', name_en: '', ownerId: '' })
  const commit = async (c: typeof cfg, a: string) => { try { await saveConfig(JSON.parse(JSON.stringify(c)), a); toast(t('saved'), 'ok') } catch (e) { toast(errMsg(e, t), 'bad') } }
  const [pwFor, setPwFor] = useState<string | null>(null); const [p1, setP1] = useState(''); const [p2, setP2] = useState('')
  const pwUserObj = cfg.users.find(u => u.id === pwFor)
  const savePw = () => { if (!pwUserObj) return; if (p1.length < 6) { toast(t('passwordShort'), 'bad'); return } if (p1 !== p2) { toast(t('passwordMismatch'), 'bad'); return }
    commit({ ...cfg, users: cfg.users.map(x => x.id === pwUserObj.id ? { ...x, pwd: makePassword(p1) } : x) }, `password set ${pwUserObj.id}`); setPwFor(null); toast(t('passwordSet'), 'ok') }
  const removePw = () => { if (!pwUserObj) return; commit({ ...cfg, users: cfg.users.map(x => x.id === pwUserObj.id ? { ...x, pwd: null } : x) }, `password removed ${pwUserObj.id}`); setPwFor(null); toast(t('passwordRemoved'), 'ok') }
  const updUser = (u: User) => commit({ ...cfg, users: cfg.users.map(x => x.id === u.id ? u : x) }, `user ${u.id}`)
  const updProj = (p: Project) => commit({ ...cfg, projects: cfg.projects.map(x => x.id === p.id ? p : x) }, `project ${p.id}`)
  /* Deleting a department: codes that name it move to the chosen replacement (required when it is the responsible department of any code). */
  const [delDept, setDelDept] = useState<string | null>(null); const [delTo, setDelTo] = useState('')
  const deptUse = (id: string) => { const m = Object.values(cfg.deptMapping); return { primary: m.filter(v => v[0] === id).length, support: m.filter(v => v.slice(1).includes(id)).length } }
  const removeDept = () => { const id = delDept; if (!id) return; const to = delTo || null
    const c = JSON.parse(JSON.stringify(cfg)) as typeof cfg
    c.departments = c.departments.filter(d => d.id !== id).map(d => { if (d.mergedInto !== id) return d; const n = { ...d }; if (to) n.mergedInto = to; else delete n.mergedInto; return n })
    for (const k of Object.keys(c.deptMapping)) if (c.deptMapping[k].includes(id)) c.deptMapping[k] = [...new Set(c.deptMapping[k].map(x => x === id ? (to || '') : x).filter(Boolean))]
    c.deptAlias = { ...(c.deptAlias || {}) }; for (const k of Object.keys(c.deptAlias)) if (c.deptAlias[k] === id) { if (to) c.deptAlias[k] = to; else delete c.deptAlias[k] }
    if (to) c.deptAlias[id] = to
    if (to && listedPartners(c).some(p => p.deptId === id)) c.partners = listedPartners(c).map(p => p.deptId === id ? { ...p, deptId: to } : p)   // its partners move with its codes
    commit(c, `department delete ${id}${to ? ' -> ' + to : ''}`); setDelDept(null); setDelTo('') }
  /* Evidence partners: the people in each department's own team who provide that department's evidence. They are only listed
     (name, job title, e-mail, main contact); they do not sign in. Evaluators see them wherever they handle that department's evidence. */
  const L = (ar: string, en: string) => lang === 'ar' ? ar : en
  const partners = listedPartners(cfg); const blankP = { deptId: '', name_ar: '', name_en: '', title: '', email: '', lead: false }
  const [nq, setNq] = useState(blankP); const [pdep, setPdep] = useState(''); const [paste, setPaste] = useState<string | null>(null); const nqName = useRef<HTMLInputElement>(null)
  const activeDepts = cfg.departments.filter(d => d.active).slice().sort((a, b) => deptName(cfg, a.id, lang).localeCompare(deptName(cfg, b.id, lang), lang))
  const pDept = (p: Partner) => resolveDept(cfg, p.deptId) || ''
  const savePartners = (list: Partner[], note: string) => commit({ ...cfg, partners: list }, note)
  const mkPartner = (deptId: string, v: { name_ar: string; name_en?: string; title?: string; email?: string; lead?: boolean }): Partner => { const p: Partner = { id: 'n-' + uid().slice(0, 8), deptId, name_ar: v.name_ar.trim(), active: true }
    if (v.name_en?.trim()) p.name_en = v.name_en.trim(); if (v.title?.trim()) p.title = v.title.trim(); if (v.email?.trim()) p.email = v.email.trim(); if (v.lead) p.lead = true; return p }
  const dupP = (list: Partner[], deptId: string, name: string, email?: string) => list.some(x => pDept(x) === deptId && (x.name_ar.trim() === name.trim() || (!!email?.trim() && x.email?.toLowerCase() === email.trim().toLowerCase())))
  const addPartner = () => { if (!nq.deptId || !nq.name_ar.trim()) return
    if (dupP(partners, nq.deptId, nq.name_ar, nq.email)) { toast(L('هذا الشريك مسجّل في هذه الإدارة من قبل', 'This partner is already listed for this department'), 'bad'); return }
    void savePartners([...partners, mkPartner(nq.deptId, nq)], 'partner add'); setNq({ ...blankP, deptId: nq.deptId }); nqName.current?.focus() }
  const updPartner = (p: Partner) => savePartners(partners.map(x => x.id === p.id ? p : x), `partner ${p.id}`)
  const setOpt = (p: Partner, k: 'name_en' | 'title' | 'email', v: string) => { const n = { ...p }; if (v.trim()) n[k] = v.trim(); else delete n[k]; void updPartner(n) }
  const delPartner = (p: Partner) => { if (window.confirm(`${L('حذف الشريك', 'Delete the partner')} «${p.name_ar}»؟`)) void savePartners(partners.filter(x => x.id !== p.id), `partner delete ${p.id}`) }
  /* several at once, pasted from Excel or typed one per line: the cell holding an @ is the e-mail, the first other cell the name, the next the job title */
  const pasteRows = parsePartnerLines(cfg, paste || '', nq.deptId); const pasteOk = pasteRows.filter(r => r.deptId)
  const pasteAdd = () => { if (!pasteOk.length) return; const list = [...partners]; let added = 0
    for (const r of pasteOk) { if (dupP(list, r.deptId, r.name, r.email)) continue; const latin = !/[\u0600-\u06FF]/.test(r.name)
      list.push(mkPartner(r.deptId, { name_ar: r.name, name_en: latin ? r.name : '', title: r.title, email: r.email })); added++ }
    if (added) void savePartners(list, `partner add ${added}`); if (added < pasteOk.length) toast(`${L('أُضيف', 'Added')} ${added} · ${L('مسجّل من قبل', 'already listed')} ${pasteOk.length - added}`, 'ok'); else if (added) toast(`${L('أُضيف', 'Added')} ${added}`, 'ok'); setPaste(null) }
  /* which departments still have nobody: only the ones responsible for at least one code matter */
  const respIds = [...new Set(Object.values(cfg.deptMapping).map(v => resolveDept(cfg, v[0])).filter((x): x is string => !!x))]
  const noPartner = activeDepts.filter(d => respIds.includes(d.id) && partnersOf(cfg, d.id).length === 0)
  const pShown = partners.filter(p => !pdep || pDept(p) === pdep || (pdep === '_none' && !pDept(p))).slice().sort((a, b) => deptName(cfg, pDept(a), lang).localeCompare(deptName(cfg, pDept(b), lang), lang) || Number(!!b.lead) - Number(!!a.lead) || a.name_ar.localeCompare(b.name_ar, 'ar'))
  const updDept = (d: Department) => commit({ ...cfg, departments: cfg.departments.map(x => x.id === d.id ? d : x) }, `department ${d.id}`)
  const assignedCount = (uidv: string) => cycleId ? master.codes.filter(c => assigneeOf(c.id, cycleId, cfg) === uidv).length : 0
  const toggleActive = (u: User, on: boolean) => { if (!on && assignedCount(u.id) > 0 && !confirm(`${t('deactivateWarn')} (${assignedCount(u.id)})`)) return; updUser({ ...u, active: on }) }
  const toggleProject = (p: Project, on: boolean) => { if (!on && !confirm(t('confirmDeactivateProject'))) return; updProj({ ...p, active: on }) }
  const flagged = master.codes.filter(c => !c.impact)
  const roleOpts = <><option value="admin">{t('adminRole')}</option><option value="reviewer">{t('reviewerRole')}</option><option value="evaluator">{t('evaluatorRole')}</option><option value="viewer">{t('viewerRole')}</option></>
  return (
    <div>
      <PageHeader eyebrow={t('administration')} title={t('admin')} actions={<div className="seg ftabs">{(['users', 'partners', 'projects', 'departments', 'settings', 'audit'] as const).map(k => <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}><Icon name={k === 'users' ? 'users' : k === 'partners' ? 'user' : k === 'projects' ? 'map' : k === 'departments' ? 'layers' : k === 'settings' ? 'settings' : 'clock'} />{k === 'users' ? t('users') : k === 'partners' ? L('شركاء الأدلة', 'Evidence partners') : k === 'projects' ? t('projects') : k === 'departments' ? t('departments') : k === 'settings' ? t('settings') : t('audit')}</button>)}</div>} />
      <Modal open={!!pwUserObj} onClose={() => setPwFor(null)} title={`${pwUserObj?.pwd ? t('changePassword') : t('setPassword')} · ${pwUserObj ? (lang === 'ar' ? pwUserObj.name_ar : pwUserObj.name_en) : ''}`}
        footer={<>{pwUserObj?.pwd && <button className="btn me-auto" onClick={removePw}>{t('removePassword')}</button>}<button className="btn" onClick={() => setPwFor(null)}>{t('cancel')}</button><button className="btn btn-primary" disabled={!p1 || !p2} onClick={savePw}><Icon name="check" />{t('save')}</button></>}>
        <form className="flex flex-col gap-3" onSubmit={e => { e.preventDefault(); savePw() }}>
          <div className="field"><label className="label" htmlFor="pw-new">{t('newPassword')}</label><input id="pw-new" type="password" required className="input" autoComplete="new-password" value={p1} onChange={e => setP1(e.target.value)} /></div>
          <div className="field"><label className="label" htmlFor="pw-conf">{t('confirmPassword')}</label><input id="pw-conf" type="password" required className="input" autoComplete="new-password" value={p2} onChange={e => setP2(e.target.value)} /></div>
          <p className="text-xs text-muted m-0">{t('passwordHint')}</p>
        </form>
      </Modal>
      {tab === 'users' && <div className="card overflow-x-auto"><table className="tbl tbl-edit"><thead><tr><th></th><th>{t('nameAr')}</th><th>{t('nameEn')}</th><th>{t('role')}</th><th>{t('passwordLabel')}</th><th>{t('active')}</th></tr></thead><tbody>
        {cfg.users.map(u => <tr key={u.id}><td><label className="cursor-pointer inline-block" title={t('photo')}><Avatar name={lang === 'ar' ? u.name_ar : u.name_en} photo={u.photo} size="lg" /><input type="file" accept="image/*" className="sr-only" aria-label={t('photo')} onChange={e => { const f = e.target.files?.[0]; if (f) toDataUrl(f).then(photo => updUser({ ...u, photo })) }} /></label></td><td><DraftInput wrap aria-label={t('nameAr')} value={u.name_ar} onCommit={v => updUser({ ...u, name_ar: v })} /></td><td><DraftInput wrap aria-label={t('nameEn')} dir="ltr" value={u.name_en} onCommit={v => updUser({ ...u, name_en: v })} /></td>
          <td><select className="select" aria-label={t('role')} value={u.role} disabled={lastAdmin(u)} title={lastAdmin(u) ? t('lastAdmin') : undefined} onChange={e => updUser({ ...u, role: e.target.value as Role })}>{roleOpts}</select>{u.id === user!.id && <div className="text-xs text-muted mt-1">{t('thisIsYou')}</div>}</td><td className="whitespace-nowrap"><button className="btn btn-sm" onClick={() => { setPwFor(u.id); setP1(''); setP2('') }}><Icon name="shield" />{u.pwd ? t('changePassword') : t('setPassword')}</button><div className={`text-xs mt-1 ${u.pwd ? 'text-ok-ink' : 'text-muted'}`}>{u.pwd ? t('protectedAcc') : t('noPassword')}</div></td><td><input type="checkbox" aria-label={t('active')} checked={u.active} disabled={lastAdmin(u)} onChange={e => toggleActive(u, e.target.checked)} /></td></tr>)}
        <tr className="!bg-surface-2"><td></td><td><span className="req-in"><Req /><input className="input" required placeholder={t('nameAr')} aria-label={t('nameAr')} value={nu.name_ar} onChange={e => setNu({ ...nu, name_ar: e.target.value })} /></span></td><td><input className="input" dir="ltr" placeholder={t('nameEn')} value={nu.name_en} onChange={e => setNu({ ...nu, name_en: e.target.value })} /></td>
          <td><select className="select" aria-label={t('role')} value={nu.role} onChange={e => setNu({ ...nu, role: e.target.value as Role })}>{roleOpts}</select></td><td></td>
          <td><button className="btn btn-primary btn-sm" disabled={!nu.name_ar.trim()} onClick={() => { commit({ ...cfg, users: [...cfg.users, { id: 'u-' + uid(), name_ar: nu.name_ar.trim(), name_en: nu.name_en.trim() || nu.name_ar.trim(), role: nu.role, active: true }] }, 'user add'); setNu({ name_ar: '', name_en: '', role: 'evaluator' }) }}><Icon name="plus" />{t('add')}</button></td></tr>
      </tbody></table></div>}
      {tab === 'projects' && <div className="card overflow-x-auto"><table className="tbl tbl-edit"><thead><tr><th>{t('id')}</th><th>{t('nameAr')}</th><th>{t('nameEn')}</th><th>{t('owner')}</th><th>{t('active')}</th></tr></thead><tbody>
        {cfg.projects.map(p => <tr key={p.id}><td className="code-id">{p.id}</td><td><DraftInput wrap aria-label={t('nameAr')} value={p.name_ar} onCommit={v => updProj({ ...p, name_ar: v })} /></td><td><DraftInput wrap aria-label={t('nameEn')} dir="ltr" value={p.name_en || ''} onCommit={v => updProj({ ...p, name_en: v })} /></td>
          <td><select className="select" aria-label={t('owner')} value={p.ownerId || ''} onChange={e => updProj({ ...p, ownerId: e.target.value || null })}><option value="">—</option>{cfg.users.filter(u => u.role !== 'viewer' || u.id === p.ownerId).map(u => <option key={u.id} value={u.id}>{lang === 'ar' ? u.name_ar : u.name_en}</option>)}</select></td><td><input type="checkbox" aria-label={t('active')} checked={p.active} onChange={e => toggleProject(p, e.target.checked)} /></td></tr>)}
        <tr className="!bg-surface-2"><td></td><td><span className="req-in"><Req /><input className="input" required placeholder={t('nameAr')} aria-label={t('nameAr')} value={np.name_ar} onChange={e => setNp({ ...np, name_ar: e.target.value })} /></span></td><td><input className="input" dir="ltr" placeholder={t('nameEn')} value={np.name_en} onChange={e => setNp({ ...np, name_en: e.target.value })} /></td>
          <td><select className="select" value={np.ownerId} onChange={e => setNp({ ...np, ownerId: e.target.value })}><option value="">—</option>{cfg.users.filter(u => u.role !== 'viewer').map(u => <option key={u.id} value={u.id}>{lang === 'ar' ? u.name_ar : u.name_en}</option>)}</select></td>
          <td><button className="btn btn-primary btn-sm" disabled={!np.name_ar.trim()} onClick={() => { commit({ ...cfg, projects: [...cfg.projects, { id: 'p' + String(cfg.projects.length + 1).padStart(2, '0') + '-' + uid().slice(0, 4), name_ar: np.name_ar.trim(), name_en: np.name_en.trim(), ownerId: np.ownerId || null, active: true }] }, 'project add'); setNp({ name_ar: '', name_en: '', ownerId: '' }) }}><Icon name="plus" />{t('add')}</button></td></tr>
      </tbody></table></div>}
      {(() => { const d = cfg.departments.find(x => x.id === delDept); if (!d) return null; const u = deptUse(d.id); const need = u.primary > 0; const others = cfg.departments.filter(x => x.id !== d.id && x.active)
        return <Modal open onClose={() => setDelDept(null)} title={`${t('deleteDept')} · ${lang === 'ar' ? d.name_ar : d.name_en}`} footer={<><button className="btn" onClick={() => setDelDept(null)}>{t('cancel')}</button><button className="btn btn-danger" disabled={need && !delTo} onClick={removeDept}><Icon name="x" />{t('remove')}</button></>}>
          <p className="text-sm m-0 mb-3">{t('deleteDeptUse')} <b className="num">{u.primary}</b> {t('deleteDeptPrimary')} · <b className="num">{u.support}</b> {t('deleteDeptSupport')}</p>
          {(u.primary > 0 || u.support > 0) && <div className="field"><label className="label" htmlFor="del-to">{t('moveCodesTo')}{need ? <Req /> : <Opt />}</label><select id="del-to" className="select" value={delTo} onChange={e => setDelTo(e.target.value)}><option value="">{need ? '—' : t('deleteDeptStrip')}</option>{others.map(x => <option key={x.id} value={x.id}>{lang === 'ar' ? x.name_ar : x.name_en}</option>)}</select></div>}
          <p className="text-xs text-muted m-0 mt-3">{t('deleteDeptNote')}</p>
        </Modal> })()}
      {tab === 'partners' && <div className="flex flex-col gap-4">
        <div className="card pad flex flex-col gap-3">
          <div className="card-title !m-0"><Icon name="user" className="text-accent-ink" />{L('شركاء الأدلة من الإدارات الأخرى', 'Evidence partners from the other departments')}</div>
          <p className="text-sm text-muted m-0 measure">{L('لكل إدارة فريقها الذي يوفّر أدلة أكوادها ويضعها في مجلد المنسقين المشترك. سجّل أسماءهم هنا ليعرف المقيّمون من قدّم الدليل ومن يسألون. الشركاء لا يدخلون إلى الأداة، وتظهر أسماؤهم في أرشيف أدلة المنسقين، وفي نافذة مراجعة الأدلة، وفي صفحة الكود.', 'Each department has its own team that provides the evidence for its codes and puts it in the shared focal points folder. List their names here so evaluators know who provided the evidence and whom to ask. Partners do not sign in to the tool; their names appear on the Focal points archive, in the evidence review window and on the code page.')}</p>
          {cfg.partners === undefined && partners.length > 0 && <p className="text-sm m-0 measure" id="partners-start"><Icon name="info" className="text-info-ink" /> {L('هذه قائمة البداية بالأسماء التي أرسلتها الإدارات. عدّلها كما تشاء؛ أي تغيير تحفظه يصبح هو القائمة المعتمدة.', 'This is the starting list of the names the departments sent. Change it as you like; once you save a change, your list is the one that counts.')}</p>}
          <div className="flex flex-wrap items-center gap-2 text-sm"><span className="pill">{L('الشركاء', 'Partners')} · <b className="num">{partners.filter(p => p.active).length}</b></span><span className="pill pill-ok">{L('إدارات لها شركاء', 'Departments with partners')} · <b className="num">{respIds.length - noPartner.length}</b> / <span className="num">{respIds.length}</span></span>{noPartner.length > 0 && <span className="pill pill-warn">{L('إدارات مسؤولة عن أكواد وبلا شركاء', 'Departments responsible for codes with no partner')} · <b className="num">{noPartner.length}</b></span>}</div>
          {noPartner.length > 0 && <div className="flex flex-wrap gap-1.5">{noPartner.map(d => <button key={d.id} type="button" className="btn btn-sm" title={L('اختر هذه الإدارة لإضافة شركائها', 'Choose this department to add its partners')} onClick={() => { setNq({ ...nq, deptId: d.id }); nqName.current?.focus() }}><Icon name="plus" />{deptName(cfg, d.id, lang)}</button>)}</div>}
        </div>
        <div className="card pad flex flex-col gap-3">
          <div className="card-title !m-0"><Icon name="plus" className="text-accent-ink" />{L('إضافة شركاء', 'Add partners')}</div>
          <div className="grid gap-3 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <div className="field"><label className="label" htmlFor="nq-dept">{t('department')}{paste === null ? <Req /> : <Opt />}</label><select id="nq-dept" className="select" value={nq.deptId} onChange={e => setNq({ ...nq, deptId: e.target.value })}><option value="">{L('اختر الإدارة', 'Choose the department')}</option>{activeDepts.map(d => <option key={d.id} value={d.id}>{deptName(cfg, d.id, lang)}</option>)}</select></div>
            {paste === null && <><div className="field"><label className="label" htmlFor="nq-name">{t('nameAr')}<Req /></label><input id="nq-name" ref={nqName} className="input" value={nq.name_ar} onChange={e => setNq({ ...nq, name_ar: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') addPartner() }} /></div>
              <div className="field"><label className="label" htmlFor="nq-en">{t('nameEn')}<Opt /></label><input id="nq-en" className="input" dir="ltr" value={nq.name_en} onChange={e => setNq({ ...nq, name_en: e.target.value })} /></div>
              <div className="field"><label className="label" htmlFor="nq-title">{L('المسمى الوظيفي', 'Job title')}<Opt /></label><input id="nq-title" className="input" dir="auto" value={nq.title} onChange={e => setNq({ ...nq, title: e.target.value })} /></div>
              <div className="field"><label className="label" htmlFor="nq-mail">{L('البريد الإلكتروني', 'E-mail')}<Opt /></label><input id="nq-mail" type="email" className="input" dir="ltr" value={nq.email} onChange={e => setNq({ ...nq, email: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') addPartner() }} /></div>
              <label className="text-sm flex items-center gap-2 self-end pb-2"><input type="checkbox" checked={nq.lead} onChange={e => setNq({ ...nq, lead: e.target.checked })} />{L('جهة الاتصال الرئيسية للإدارة', 'The department\'s main contact')}</label></>}
            {paste !== null && <div className="field md:col-span-2"><label className="label" htmlFor="nq-paste">{L('عدة شركاء: سطر لكل شريك', 'Several partners: one per line')}</label><textarea id="nq-paste" className="textarea" dir="auto" rows={6} value={paste} onChange={e => setPaste(e.target.value)} placeholder={L('الإدارة ؛ الاسم ؛ البريد ؛ المسمى الوظيفي\nأو الصق الأعمدة مباشرة من Excel', 'Department ; name ; e-mail ; job title\nor paste the columns straight from Excel')} />
              <div className="text-xs text-muted mt-1">{L('ابدأ السطر باسم الإدارة (مثل: IT أو الموارد البشرية) لتوزيع قائمة واحدة على كل الإدارات، أو اختر إدارة واحدة للأسطر التي لا تذكر إدارتها. البريد والمسمى اختياريان.', 'Start a line with its department (for example: IT, Human Resources) to spread one list over all departments, or choose one department for the lines that do not name theirs. E-mail and job title are optional.')}</div></div>}
          </div>
          {paste !== null && pasteRows.length > 0 && <div className="paste-preview" id="nq-preview">
            <div className="text-xs text-muted">{L('سيُضاف', 'To be added')}: <b className="num">{pasteOk.length}</b>{pasteOk.length < pasteRows.length && <span className="text-bad"> · {L('بلا إدارة معروفة', 'department not recognised')}: <b className="num">{pasteRows.length - pasteOk.length}</b></span>}</div>
            <ul>{pasteRows.map((r, i) => <li key={i} className={r.deptId ? '' : 'is-bad'}><b dir="auto">{r.name}</b>{r.title && <span className="text-muted"> · {r.title}</span>}{r.email && <span className="text-muted" dir="ltr"> · {r.email}</span>}<span className="paste-to">{r.deptId ? deptName(cfg, r.deptId, lang) : L('اختر الإدارة أعلاه أو اكتبها أول السطر', 'choose the department above or write it first on the line')}</span></li>)}</ul></div>}
          <div className="flex flex-wrap gap-2">{paste === null ? <><button className="btn btn-primary" disabled={!nq.deptId || !nq.name_ar.trim()} onClick={addPartner}><Icon name="plus" />{t('add')}</button><button className="btn" onClick={() => setPaste('')}><Icon name="copy" />{L('إضافة عدة شركاء دفعة واحدة', 'Add several at once')}</button></>
            : <><button className="btn btn-primary" disabled={!pasteOk.length} onClick={pasteAdd}><Icon name="plus" />{L('إضافة الكل', 'Add all')}{pasteOk.length > 0 && <> (<span className="num">{pasteOk.length}</span>)</>}</button><button className="btn" onClick={() => setPaste(null)}>{t('cancel')}</button></>}</div>
        </div>
        <div className="card overflow-x-auto">
          <div className="px-4 pt-3 flex flex-wrap items-center gap-2"><label className="text-sm text-muted" htmlFor="p-dep">{t('department')}</label><select id="p-dep" className="select !w-auto !py-1 text-sm" value={pdep} onChange={e => setPdep(e.target.value)}><option value="">{t('all')}</option>{activeDepts.filter(d => partners.some(p => pDept(p) === d.id)).map(d => <option key={d.id} value={d.id}>{deptName(cfg, d.id, lang)} ({partners.filter(p => pDept(p) === d.id).length})</option>)}{partners.some(p => !pDept(p)) && <option value="_none">{L('بدون إدارة', 'No department')}</option>}</select><span className="text-sm text-muted ms-auto num">{pShown.length} / {partners.length}</span></div>
          {partners.length === 0 ? <p className="text-sm text-muted px-4 py-6 m-0">{L('لم يُسجَّل أي شريك بعد. اختر الإدارة أعلاه وأضف أسماء فريقها.', 'No partner is listed yet. Choose a department above and add the names of its team.')}</p> :
          <table className="tbl tbl-edit"><thead><tr><th>{t('department')}</th><th>{t('nameAr')}</th><th>{t('nameEn')}</th><th>{L('المسمى الوظيفي', 'Job title')}</th><th>{L('البريد الإلكتروني', 'E-mail')}</th><th>{L('جهة الاتصال الرئيسية', 'Main contact')}</th><th>{t('active')}</th><th></th></tr></thead><tbody>
            {pShown.map(p => <tr key={p.id}><td><select className="select !py-1 text-sm sel-dept" title={deptName(cfg, pDept(p), lang)} aria-label={t('department')} value={pDept(p)} onChange={e => { void updPartner({ ...p, deptId: e.target.value }) }}>{!pDept(p) && <option value="">{L('بدون إدارة', 'No department')}</option>}{activeDepts.map(d => <option key={d.id} value={d.id}>{deptName(cfg, d.id, lang)}</option>)}</select></td>
              <td><DraftInput wrap aria-label={t('nameAr')} value={p.name_ar} onCommit={v => { if (v.trim()) void updPartner({ ...p, name_ar: v.trim() }) }} /></td><td><DraftInput wrap aria-label={t('nameEn')} dir="ltr" value={p.name_en || ''} onCommit={v => setOpt(p, 'name_en', v)} /></td>
              <td><DraftInput wrap aria-label={L('المسمى الوظيفي', 'Job title')} dir="auto" value={p.title || ''} onCommit={v => setOpt(p, 'title', v)} /></td><td><DraftInput wrap aria-label={L('البريد الإلكتروني', 'E-mail')} dir="ltr" value={p.email || ''} onCommit={v => setOpt(p, 'email', v)} /></td>
              <td className="text-center"><input type="checkbox" aria-label={L('جهة الاتصال الرئيسية', 'Main contact')} checked={!!p.lead} onChange={e => { const n = { ...p }; if (e.target.checked) n.lead = true; else delete n.lead; void updPartner(n) }} /></td>
              <td className="text-center"><input type="checkbox" aria-label={t('active')} checked={p.active} onChange={e => { void updPartner({ ...p, active: e.target.checked }) }} /></td>
              <td><button className="btn btn-ghost btn-sm text-bad-ink" onClick={() => delPartner(p)} aria-label={`${t('remove')} ${p.name_ar}`}><Icon name="x" />{t('remove')}</button></td></tr>)}
          </tbody></table>}
        </div>
      </div>}
      {tab === 'departments' && <div className="card overflow-x-auto"><div className="px-4 pt-3 text-sm text-muted measure">{t('deptListHint')}</div><table className="tbl tbl-edit"><thead><tr><th>{t('id')}</th><th>{t('nameAr')}</th><th>{t('nameEn')}</th><th>{t('codes')}</th><th>{t('active')}</th><th></th></tr></thead><tbody>
        {cfg.departments.map(d => <tr key={d.id}><td className="code-id">{d.id}</td><td><DraftInput wrap aria-label={t('nameAr')} value={d.name_ar} onCommit={v => updDept({ ...d, name_ar: v })} /></td><td><DraftInput wrap aria-label={t('nameEn')} dir="ltr" value={d.name_en} onCommit={v => updDept({ ...d, name_en: v })} /></td><td className="num">{Object.values(cfg.deptMapping).filter(v => v[0] === d.id).length}</td><td><input type="checkbox" aria-label={t('active')} checked={d.active} onChange={e => { const n = { ...d, active: e.target.checked }; if (e.target.checked) delete n.mergedInto; updDept(n) }} />{d.mergedInto && <div className="text-xs text-muted mt-1 whitespace-nowrap">{t('mergedInto')}: {deptName(cfg, d.mergedInto, lang)}</div>}</td><td><button className="btn btn-ghost btn-sm text-bad-ink" onClick={() => { setDelDept(d.id); setDelTo('') }} aria-label={`${t('remove')} ${d.name_ar}`}><Icon name="x" />{t('remove')}</button></td></tr>)}
        <tr className="!bg-surface-2"><td></td><td><span className="req-in"><Req /><input className="input" required placeholder={t('nameAr')} aria-label={t('nameAr')} value={nd.name_ar} onChange={e => setNd({ ...nd, name_ar: e.target.value })} /></span></td><td><input className="input" dir="ltr" placeholder={t('nameEn')} aria-label={t('nameEn')} value={nd.name_en} onChange={e => setNd({ ...nd, name_en: e.target.value })} /></td><td></td>
          <td><button className="btn btn-primary btn-sm" disabled={!nd.name_ar.trim()} onClick={() => { commit({ ...cfg, departments: [...cfg.departments, { id: 'd-' + uid().slice(0, 6), name_ar: nd.name_ar.trim(), name_en: nd.name_en.trim() || nd.name_ar.trim(), active: true }] }, 'department add'); setNd({ name_ar: '', name_en: '' }) }}><Icon name="plus" />{t('add')}</button></td><td></td></tr>
      </tbody></table></div>}
      {tab === 'settings' && <div className="grid md:grid-cols-2 gap-4">
        <div className="card pad flex flex-col gap-3"><div className="card-title"><Icon name="users" className="text-accent-ink" />{t('coreTeam')}</div><p className="text-sm text-muted m-0">{t('step1')}</p>
          <select className="select" aria-label={t('coreTeam')} value={cfg.settings.defaultAssigneeId || ''} onChange={e => commit({ ...cfg, settings: { ...cfg.settings, defaultAssigneeId: e.target.value || null } }, 'default assignee')}><option value="">—</option>{cfg.users.filter(u => u.active && (u.role !== 'viewer' || u.id === cfg.settings.defaultAssigneeId)).map(u => <option key={u.id} value={u.id}>{lang === 'ar' ? u.name_ar : u.name_en}</option>)}</select>
          <label className="text-sm flex items-center gap-2"><input type="checkbox" checked={cfg.settings.requireEvidence} onChange={e => commit({ ...cfg, settings: { ...cfg.settings, requireEvidence: e.target.checked } }, 'requireEvidence')} />{t('needEvidence')}</label>
          <div className="field"><label className="label" htmlFor="ev-root">{t('evidenceRootLabel')}</label><DraftInput wrap id="ev-root" dir="ltr" value={cfg.settings.evidenceRoot || DEFAULT_EVIDENCE_ROOT} onCommit={v => commit({ ...cfg, settings: { ...cfg.settings, evidenceRoot: v.trim() || DEFAULT_EVIDENCE_ROOT } }, 'evidenceRoot')} /><div className="text-xs text-muted">{t('evidenceRootHint')}</div><div className="mt-2"><EvidenceCheck /></div></div>
          <div className="field"><label className="label" htmlFor="ent-ar">{t('entityName')} — {t('nameAr')}</label><DraftInput id="ent-ar" value={cfg.entity.name_ar} onCommit={v => commit({ ...cfg, entity: { ...cfg.entity, name_ar: v } }, 'entity')} /></div>
          <div className="field"><label className="label" htmlFor="ent-en">{t('entityName')} — {t('nameEn')}</label><DraftInput id="ent-en" dir="ltr" value={cfg.entity.name_en} onCommit={v => commit({ ...cfg, entity: { ...cfg.entity, name_en: v } }, 'entity')} /></div>
        </div>
        <div className="card pad flex flex-col gap-3"><div className="card-title"><Icon name="target" className="text-accent-ink" />{t('scoringRule')}</div>
          <div><div className="label">{t('answerScores')}<Req /></div><div className="grid grid-cols-3 gap-2 text-sm">{(['yes', 'partial', 'no'] as const).map(k => <label key={k}>{t(k)}<DraftInput number min={0} value={cfg.settings.scores[k]} onCommit={v => commit({ ...cfg, settings: { ...cfg.settings, scores: { ...cfg.settings.scores, [k]: Number(v) } } }, 'scores')} /></label>)}</div></div>
          <div><div className="label">{t('impactPoints')}<Req /></div><div className="grid grid-cols-4 gap-2 text-sm">{(['high', 'medium', 'low', 'none'] as const).map(k => <label key={k}>{t(k === 'none' ? 'notSpecified' : k)}<DraftInput number min={0} value={(cfg.settings.points || { high: 30, medium: 20, low: 10, none: 20 })[k]} onCommit={v => commit({ ...cfg, settings: { ...cfg.settings, points: { ...(cfg.settings.points || { high: 30, medium: 20, low: 10, none: 20 }), [k]: Number(v) } } }, 'points')} /></label>)}</div><div className="text-xs text-muted mt-1">{t('fulfilmentHint')}</div></div>
          {flagged.length > 0 && <div><div className="label">{t('flagImpact')}</div>{flagged.map(c => <div key={c.id} className="flex items-center gap-2 text-sm mt-1"><span className="code-id">{c.id}</span><select aria-label={`${t('flagImpact')} ${c.id}`} className="select !w-auto" value={cfg.impactOverrides[c.id] || ''} onChange={e => { const io = { ...cfg.impactOverrides }; if (e.target.value) io[c.id] = e.target.value as Impact; else delete io[c.id]; commit({ ...cfg, impactOverrides: io }, 'impact ' + c.id) }}><option value="">{t('notSpecified')}</option><option value="high">{t('high')}</option><option value="medium">{t('medium')}</option><option value="low">{t('low')}</option></select></div>)}</div>}
        </div>
        <div className="card pad flex flex-col gap-3 md:col-span-2" id="timeline-settings"><div className="card-title"><Icon name="clock" className="text-accent-ink" />{t('timeline')}</div>
          {!cyc ? <p className="text-sm text-muted m-0">—</p> : <>
            <p className="text-sm text-muted m-0 measure">{t('timelineHint')} <b className="text-fg">{lang === 'ar' ? cyc.name : (cyc.name_en || cyc.name)}</b></p>
            <div className="grid sm:grid-cols-3 gap-3">
              <div className="field"><label className="label" htmlFor="tl-start">{t('startDate')}</label><input id="tl-start" type="date" required className="input" value={cyc.start} onChange={e => setCycleDate('start', e.target.value)} /></div>
              <div className="field"><label className="label" htmlFor="tl-end">{t('endDate')}</label><input id="tl-end" type="date" required className="input" value={cyc.end} onChange={e => setCycleDate('end', e.target.value)} /></div>
              <div className="field"><label className="label" htmlFor="tl-due">{t('dueDate')}</label><input id="tl-due" type="date" required className="input" value={cyc.due} onChange={e => setCycleDate('due', e.target.value)} /></div>
            </div>
            <div><div className="label">{t('weekendDays')}</div><div className="flex flex-wrap gap-2">{[0, 1, 2, 3, 4, 5, 6].map(d => <label key={d} className={`text-sm flex items-center gap-1.5 px-2.5 py-1 rounded-lg border cursor-pointer ${weekend.includes(d) ? 'bg-accent-soft border-accent text-accent-ink font-semibold' : 'border-line-2'}`}><input type="checkbox" checked={weekend.includes(d)} onChange={e => setWeekend(d, e.target.checked)} />{dayName(d)}</label>)}</div></div>
            <div><div className="label">{t('holidays')}<Opt /></div>
              <div className="flex flex-wrap items-center gap-2">{holidays.map(h => <span key={h} className="pill pill-muted"><bdi>{fmtDay(h, lang)}</bdi><button type="button" className="ms-1" aria-label={`${t('remove')} ${h}`} onClick={() => setHolidays(holidays.filter(x => x !== h))}>×</button></span>)}
                <input type="date" className="input !w-auto !py-1" aria-label={t('holidays')} value={newHol} onChange={e => setNewHol(e.target.value)} /><button type="button" className="btn btn-sm" disabled={!newHol} onClick={() => { setHolidays([...holidays, newHol]); setNewHol('') }}><Icon name="plus" />{t('add')}</button></div></div>
            <p className="m-0 text-sm panel px-3 py-2">{t('timelineNow')} <b className="num">{Math.max(0, Math.ceil((new Date(cyc.due).getTime() - Date.now()) / 86400000))}</b> {t('daysUnit')} · <b className="num">{workdaysUntil(cyc.due, cfg)}</b> {t('workdayUnit')}</p>
          </>}
        </div>
      </div>}
      {tab === 'audit' && <AuditLog entries={snap!.audit} />}
    </div>
  )
}
