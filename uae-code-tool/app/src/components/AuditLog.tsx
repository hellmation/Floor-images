import { useMemo, useState } from 'react'
import type { AuditChange, AuditEntry } from '../types'
import { useApp } from '../store/state'
import { AUDIT_GROUP, auditCodes, auditField, auditGroupOf, auditSubject, auditValue, type AuditGroup } from '../store/auditDiff'
import { Avatar, Empty, fmtDate } from './ui'
import { FilterBar, FilterChip, FilterSearch } from './filters'
import { Icon } from './icons'
import { norm } from './Shell'

/* The change log, read as a flight recorder: every entry says who, when, on what, and lists each difference as
 * "field: from → to". Used in full on the administration page (with filters and export) and compact on a code's page. */
const ACTION: Record<string, [string, string]> = { config: ['تعديل', 'Change'], save: ['حفظ مسودة', 'Draft saved'], submit: ['إرسال للمراجعة', 'Submitted for review'], review: ['مراجعة', 'Review'], department: ['تغيير الإدارة', 'Department changed'], 'evidence-files': ['إضافة ملفات أدلة', 'Evidence files added'], 'evidence-questions': ['أسئلة الدليل', 'Evidence questions'], 'evidence-folder': ['رصد تغيّر', 'Change detected'], 'evidence-intake': ['قبول ونقل أدلة المنسقين', 'Focal points\' evidence accepted and transferred'] }
const PAGE: Record<string, [string, string]> = { home: ['الرئيسية', 'Home'], my: ['أعمالي', 'My work'], browse: ['تصفح الكود', 'Browse'], code: ['صفحة الكود', 'Code page'], review: ['المراجعة', 'Review'], mapping: ['ربط المشاريع', 'Project mapping'], cycles: ['الدورات', 'Cycles'], admin: ['الإدارة', 'Administration'], dashboard: ['لوحة المتابعة', 'Dashboard'], evidence: ['أرشيف الأدلة - تطوير الخدمات', 'Evidence archive - Service Development'], focal: ['أرشيف الأدلة - منسقو الإدارات', 'Evidence archive - FTA Focal points'], brief: ['ملخص للإدارة', 'Management brief'] }
const STEP = 150, FOLD = 6

export function AuditLog({ entries, compact }: { entries: AuditEntry[]; compact?: boolean }) {
  const { lang, snap } = useApp(); const cfg = snap!.config; const L = (ar: string, en: string) => lang === 'ar' ? ar : en; const i = lang === 'ar' ? 0 : 1
  const [who, setWho] = useState(''); const [grp, setGrp] = useState(''); const [period, setPeriod] = useState(''); const [q, setQ] = useState(''); const [limit, setLimit] = useState(compact ? 12 : STEP); const [open, setOpen] = useState<Set<string>>(new Set())
  /* a recorder shows the second: two changes in the same minute must still be told apart */
  const when = (iso: string) => { try { return new Date(iso).toLocaleString(lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'medium' }) } catch { return fmtDate(iso, lang) } }
  const uname = (id: string) => { const u = cfg.users.find(x => x.id === id); return u ? (lang === 'ar' ? u.name_ar : u.name_en) : id }
  const all = useMemo(() => [...entries].sort((a, b) => b.at.localeCompare(a.at)), [entries])
  const text = (e: AuditEntry) => [e.target, uname(e.by), ...(e.changes || []).flatMap(c => [c.on || '', auditField(c, lang), auditValue(c, 'from', lang, cfg), auditValue(c, 'to', lang, cfg), c.note || ''])].join(' ')
  const shown = useMemo(() => { const since = period ? Date.now() - Number(period) * 864e5 : 0
    return all.filter(e => (!who || e.by === who) && (!grp || auditGroupOf(e) === grp) && (!since || new Date(e.at).getTime() >= since) && (!q || norm(text(e)).includes(norm(q)))) }, [all, who, grp, period, q, lang]) // eslint-disable-line react-hooks/exhaustive-deps
  const people = useMemo(() => [...new Set(all.map(e => e.by))], [all]); const groups = useMemo(() => [...new Set(all.map(auditGroupOf))], [all])
  const key = (e: AuditEntry, n: number) => e.at + e.by + n
  /* a file line mixes an Arabic or Latin name with "[size · time]": each part keeps its own direction so neither scrambles the other */
  const Val = ({ c, side }: { c: AuditChange; side: 'from' | 'to' }) => { const v = auditValue(c, side, lang, cfg); const cls = side === 'from' ? 'aud-from' : 'aud-to'
    if (!c.f.startsWith('folder.') && !c.f.startsWith('intake.')) return <bdi className={cls}>{v}</bdi>
    return <span className={cls}>{v.split(/(\[[^\]]*\])/).filter(x => x.trim()).map((part, n) => part.startsWith('[') ? <bdi key={n} dir="ltr" className="num aud-facts">{part.slice(1, -1)}</bdi> : <bdi key={n} dir="auto">{part.trim()}</bdi>)}</span> }
  const Change = ({ c }: { c: AuditChange }) => { const s = auditSubject(c, lang, cfg); const single = /\.(add|remove)$/.test(c.f) || c.f === 'folder.late' || c.f === 'folder.more'
    return <li className="aud-ch">
      {s.code && <a className="code-id no-underline" href={'#/code/' + s.code}>{s.code}{s.req ? '.' + s.req : ''}</a>}{s.text && <span className="aud-subj">{s.text}</span>}
      <span className="aud-f">{auditField(c, lang)}{c.note && c.f !== 'folder.late' ? ` (${c.note})` : ''}:</span>
      {single ? <Val c={c} side={c.f.endsWith('.remove') ? 'from' : 'to'} /> : <><span className="aud-w">{L('من', 'from')}</span><Val c={c} side="from" /><span className="aud-arrow" aria-hidden="true">{lang === 'ar' ? '←' : '→'}</span><span className="aud-w">{L('إلى', 'to')}</span><Val c={c} side="to" /></>}
    </li> }
  const exportCsv = () => { const esc = (v: string) => /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v
    const head = [L('الوقت', 'Time'), L('بواسطة', 'By'), L('النوع', 'Type'), L('الإجراء', 'Action'), L('الكود / العنصر', 'Code / item'), L('الحقل', 'Field'), L('من', 'From'), L('إلى', 'To'), L('الصفحة', 'Page'), L('ملاحظة النظام', 'System note')]
    const pg = (e: AuditEntry) => e.page ? (PAGE[e.page.split('/')[0]] || [e.page, e.page])[i] : ''
    const rows: string[][] = []; for (const e of shown) { const base = [e.at.slice(0, 19).replace('T', ' '), uname(e.by), AUDIT_GROUP[auditGroupOf(e)][i], (ACTION[e.action] || [e.action, e.action])[i]]
      if (!e.changes?.length) rows.push([...base, '', '', '', '', pg(e), e.target || ''])
      for (const c of e.changes || []) { const s = auditSubject(c, lang, cfg); rows.push([...base, s.code ? s.code + (s.req ? '.' + s.req : '') : s.text || '', auditField(c, lang), auditValue(c, 'from', lang, cfg), auditValue(c, 'to', lang, cfg), pg(e), e.target || '']) } }
    const blob = new Blob(['\uFEFF' + [head, ...rows].map(r => r.map(esc).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `UAE-Code-Change-Log_${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) }

  if (!all.length) return compact ? <p className="text-sm text-muted m-0">{L('لا توجد تغييرات مسجّلة على هذا الكود بعد.', 'No changes are recorded for this code yet.')}</p> : <Empty icon="clock" title={L('لا توجد تغييرات مسجّلة بعد', 'No changes recorded yet')} />
  return <div className={compact ? 'aud-compact' : ''}>
    {!compact && <FilterBar shown={shown.length} total={all.length} active={[who, grp, period, q].filter(Boolean).length} onClear={() => { setWho(''); setGrp(''); setPeriod(''); setQ('') }}
      extra={<button className="btn btn-sm" onClick={exportCsv} title={L('كل تغيير في صف: من، إلى، بواسطة، الوقت', 'One row per change: from, to, by, time')}><Icon name="download" />{L('تصدير السجل', 'Export log')}</button>}>
      <FilterChip label={L('بواسطة', 'By')} icon="user" value={who} onChange={setWho}><option value="">{L('الكل', 'All')}</option>{people.map(p => <option key={p} value={p}>{uname(p)}</option>)}</FilterChip>
      <FilterChip label={L('النوع', 'Type')} icon="layers" value={grp} onChange={setGrp}><option value="">{L('الكل', 'All')}</option>{groups.map(g => <option key={g} value={g}>{AUDIT_GROUP[g as AuditGroup][i]}</option>)}</FilterChip>
      <FilterChip label={L('الفترة', 'Period')} icon="calendar" value={period} onChange={setPeriod}><option value="">{L('الكل', 'All')}</option><option value="1">{L('آخر 24 ساعة', 'Last 24 hours')}</option><option value="7">{L('آخر 7 أيام', 'Last 7 days')}</option><option value="30">{L('آخر 30 يومًا', 'Last 30 days')}</option></FilterChip>
      <FilterSearch value={q} onChange={setQ} placeholder={L('ابحث برقم الكود أو بأي قيمة', 'Search by code number or any value')} />
    </FilterBar>}
    {shown.length === 0 ? <Empty icon="search" title={L('لا توجد نتائج', 'No matches')} /> : <ol className="aud-list">{shown.slice(0, limit).map((e, n) => { const k = key(e, n); const ch = e.changes || []; const codes = auditCodes(e); const isOpen = open.has(k); const list = isOpen ? ch : ch.slice(0, FOLD); const g = auditGroupOf(e)
      return <li key={k} className="aud" data-g={g}>
        <div className="aud-head">
          <span className="aud-who"><Avatar name={uname(e.by)} photo={cfg.users.find(u => u.id === e.by)?.photo} />{e.action === 'evidence-folder' && <span className="aud-w">{L('رُصد من أداة', 'noticed by the tool of')}</span>}<b>{uname(e.by)}</b></span>
          <span className={`pill aud-pill aud-${g}`}>{AUDIT_GROUP[g][i]} · {(ACTION[e.action] || [e.action, e.action])[i]}</span>
          {ch.length > 1 && <span className="pill pill-muted num">{L('التغييرات', 'Changes')}: {ch.length}{codes.length > 1 ? ` · ${L('الأكواد', 'Codes')}: ${codes.length}` : ''}</span>}
          <time className="aud-at num" dateTime={e.at}>{when(e.at)}</time>
          {e.page && !compact && <span className="aud-page">{L('من صفحة', 'from')} {(PAGE[e.page.split('/')[0]] || [e.page, e.page])[i]}</span>}
        </div>
        {e.action === 'evidence-intake' && <div className="aud-span">{L('من مجلد', 'From folder')} <bdi dir="auto"><b>{e.target}</b></bdi> {e.detail && <>{L('إلى مجلد', 'to folder')} <bdi dir="auto"><b>{e.detail}</b></bdi></>}</div>}
        {e.action === 'evidence-folder' && <div className="aud-span">{e.detail ? <>{L('حدث التغيير بين القراءة السابقة', 'The change happened between the previous reading')} <b className="num">{when(e.detail)}</b> {L('وهذه القراءة', 'and this reading')} <b className="num">{when(e.at)}</b></> : null}{!compact && e.target ? <> · <bdi dir="auto">{e.target}</bdi></> : null}</div>}
        {ch.length > 0 ? <ul className="aud-changes">{list.map((c, m) => <Change key={m} c={c} />)}</ul>
          : <div className="aud-legacy"><span className="code-id">{e.target || '—'}</span> <span>{L('سجل قديم: لم تكن التفاصيل (من / إلى) تُسجَّل وقتها.', 'Older entry: the details (from / to) were not recorded at the time.')}</span></div>}
        {ch.length > FOLD && <button type="button" className="aud-more" onClick={() => setOpen(s => { const x = new Set(s); if (x.has(k)) x.delete(k); else x.add(k); return x })}>{isOpen ? L('إخفاء', 'Show less') : `${L('عرض كل التغييرات', 'Show all changes')} (${ch.length})`}</button>}
      </li> })}</ol>}
    {shown.length > limit && <div className="text-center mt-3"><button className="btn btn-sm" onClick={() => setLimit(limit + STEP)}>{L('عرض المزيد', 'Show more')} ({shown.length - limit})</button></div>}
  </div>
}
