import { useMemo } from 'react'
import { useApp } from '../store/state'
import { master, effective, rollup, fulfilRows, fulfilSum, departmentOf, deptName, assigneeOf, workdaysUntil } from '../store/scoring'
import { PageHeader, PrintHeader, fmtPct, fmtDay } from '../components/ui'
import { Icon } from '../components/icons'
import type { WorkState } from '../types'

/* Management brief: the state of the project on one page, for the moment someone asks "where are we?".
 * Every figure is read from the data as it stands when the page is opened; nothing is typed in by hand.
 * Order: the verdict in one line, four headline figures, where the codes stand, who holds what, and what needs a decision. */
const STATES: WorkState[] = ['approved', 'submitted', 'returned', 'draft', 'none']
const COLOR: Record<WorkState, string> = { approved: 'var(--ok)', submitted: 'var(--info)', returned: 'var(--warn)', draft: 'var(--accent)', none: 'var(--line-2)' }
const DAY = 86400000

export default function Brief() {
  const { lang, snap, cycleId, t } = useApp(); const cfg = snap!.config; const cy = cycleId!; const L = (ar: string, en: string) => lang === 'ar' ? ar : en
  const cycle = cfg.cycles.find(c => c.id === cy)
  const d = useMemo(() => {
    const rows = master.codes.map(c => ({ c, e: effective(snap!, cy, c.id), dept: departmentOf(snap!, cy, c.id) || '', who: assigneeOf(c.id, cy, cfg) || '' }))
    const count = (xs: typeof rows) => { const m: Record<WorkState, number> = { approved: 0, submitted: 0, returned: 0, draft: 0, none: 0 }; for (const x of xs) m[x.e.state]++; return m }
    const group = (key: (x: typeof rows[number]) => string) => { const g = new Map<string, typeof rows>(); for (const x of rows) { const k = key(x); const a = g.get(k); if (a) a.push(x); else g.set(k, [x]) }
      return [...g.entries()].map(([k, xs]) => ({ k, n: xs.length, s: count(xs), score: rollup(snap!, cy, xs.map(x => x.c), false).overall })).sort((a, b) => (a.k ? 0 : 1) - (b.k ? 0 : 1) || b.n - a.n) }
    const all = rollup(snap!, cy, master.codes, false); const f = fulfilSum(fulfilRows(snap!, cy, true)); const st = count(rows)
    const ans = { yes: 0, partial: 0, no: 0, na: 0, none: 0 }; for (const r of fulfilRows(snap!, cy, false)) { if (r.status) ans[r.status]++; else ans.none++ }
    const now = Date.now(); const waiting = rows.filter(x => x.e.state === 'submitted'); const oldest = waiting.reduce((m, x) => { const at = new Date(x.e.answer?.submittedAt || x.e.answer?.updatedAt || now).getTime(); return Math.max(m, Math.floor((now - at) / DAY)) }, 0)
    let clar = 0; for (const x of rows) for (const [n, it] of Object.entries(x.e.answer?.items || {})) if (it.clarify?.flag && !snap!.reviews.clarifications?.[cy]?.[x.c.id]?.[n]?.answer) clar++
    const due = cycle ? new Date(cycle.due + 'T23:59:59').getTime() : 0; const today = new Date(); today.setHours(0, 0, 0, 0)
    /* days left count today; once the date has passed, the delay is counted in whole calendar days since the due date */
    const daysLeft = !cycle ? null : due >= now ? Math.ceil((due - now) / DAY) : -Math.round((today.getTime() - new Date(cycle.due + 'T00:00:00').getTime()) / DAY); const workdays = cycle ? workdaysUntil(cycle.due, cfg) : 0
    const remaining = master.codes.length - st.approved; const week = now - 7 * DAY
    const recent = rows.filter(x => x.e.review?.state === 'approved' && x.e.state === 'approved' && new Date(x.e.review.reviewedAt).getTime() >= week).length
    return { rows, st, depts: group(x => x.dept), people: group(x => x.who), all, f, ans, waiting: waiting.length, oldest, clar, daysLeft, workdays, remaining, recent, noDept: rows.filter(x => !x.dept).length }
  }, [snap, cy, cfg, cycle])
  const N = master.codes.length; const pc = (a: number, b = N) => fmtPct(b ? a / b * 100 : 0); const inProg = (s: Record<WorkState, number>) => s.submitted + s.returned + s.draft
  const stLabel: Record<WorkState, string> = { approved: L('معتمد', 'Approved'), submitted: L('بانتظار المراجعة', 'Awaiting review'), returned: L('مُعاد للتعديل', 'Returned'), draft: L('مسودة', 'Draft'), none: L('لم يبدأ', 'Not started') }
  const uname = (id: string) => { const u = cfg.users.find(x => x.id === id); return u ? (lang === 'ar' ? u.name_ar : u.name_en) : L('غير مُسند', 'Unassigned') }
  const dname = (id: string) => id ? deptName(cfg, id, lang) || id : L('بدون إدارة', 'No department')
  const need = d.daysLeft !== null && d.daysLeft >= 0 && d.workdays > 0 ? d.remaining / d.workdays : null
  /* the verdict: late once the due date has passed with codes still open; at risk when the pace of the last week cannot close the gap */
  const verdict: 'done' | 'late' | 'risk' | 'ok' = d.remaining === 0 ? 'done' : d.daysLeft !== null && d.daysLeft < 0 ? 'late' : need !== null && d.recent / 5 < need * 0.9 ? 'risk' : 'ok'
  const VERDICT = { done: ['ok', L('اكتمل اعتماد كل الأكواد', 'Every code is approved')], late: ['bad', L('متأخر عن الموعد', 'Past the due date')], risk: ['warn', L('معرّض للخطر', 'At risk')], ok: ['ok', L('على المسار', 'On track')] }[verdict]
  const idle = d.depts.filter(x => x.k && x.s.none === x.n); const topOpen = d.depts.filter(x => x.s.none > 0).sort((a, b) => b.s.none - a.s.none).slice(0, 3)
  const answered = d.ans.yes + d.ans.partial + d.ans.no
  const points: { tone: string; text: string }[] = []
  if (d.daysLeft !== null && d.daysLeft < 0 && d.remaining) points.push({ tone: 'bad', text: L(`مرّ موعد الاستحقاق (${fmtDay(cycle!.due, lang)}) منذ ${-d.daysLeft} يومًا، وما زال ${d.remaining} كودًا غير معتمد.`, `The due date (${fmtDay(cycle!.due, lang)}) passed ${-d.daysLeft} days ago, and ${d.remaining} codes are still not approved.`) })
  if (need !== null && d.remaining) points.push({ tone: verdict === 'risk' ? 'warn' : 'ok', text: L(`للانتهاء في الموعد يلزم اعتماد ${need.toFixed(1)} كودًا في كل يوم عمل (${d.remaining} كودًا ÷ ${d.workdays} يوم عمل). اعتُمد في آخر 7 أيام ${d.recent} كودًا.`, `Finishing on time needs ${need.toFixed(1)} codes approved per working day (${d.remaining} codes ÷ ${d.workdays} working days). ${d.recent} codes were approved in the last 7 days.`) })
  if (d.st.none) points.push({ tone: d.st.none / N > 0.5 ? 'bad' : 'warn', text: L(`${d.st.none} كودًا لم يبدأ العمل عليها (${pc(d.st.none)}). أكثرها في: ${topOpen.map(x => `${dname(x.k)} (${x.s.none})`).join('، ')}.`, `${d.st.none} codes have not been started (${pc(d.st.none)}). Most are in: ${topOpen.map(x => `${dname(x.k)} (${x.s.none})`).join(', ')}.`) })
  if (idle.length) points.push({ tone: 'warn', text: L(`إدارات لم يبدأ أي كود من أكوادها: ${idle.map(x => `${dname(x.k)} (${x.n})`).join('، ')}.`, `Departments with none of their codes started: ${idle.map(x => `${dname(x.k)} (${x.n})`).join(', ')}.`) })
  if (d.waiting) points.push({ tone: 'info', text: L(`${d.waiting} كودًا بانتظار المراجعة${d.oldest ? `، أقدمها منذ ${d.oldest} يومًا` : ''}.`, `${d.waiting} codes are awaiting review${d.oldest ? `, the oldest for ${d.oldest} days` : ''}.`) })
  if (d.st.returned) points.push({ tone: 'warn', text: L(`${d.st.returned} كودًا أُعيدت للتعديل ولم يُعَد إرسالها.`, `${d.st.returned} codes were returned for changes and not sent back yet.`) })
  if (d.clar) points.push({ tone: 'info', text: L(`${d.clar} طلب توضيح بلا رد.`, `${d.clar} clarification requests have no reply.`) })
  if (d.noDept) points.push({ tone: 'warn', text: L(`${d.noDept} كودًا بلا إدارة مسؤولة.`, `${d.noDept} codes have no responsible department.`) })
  if (answered) points.push({ tone: d.ans.no / answered > 0.4 ? 'bad' : 'info', text: L(`من ${answered} متطلبًا مُقيَّمًا: «نعم» ${d.ans.yes} (${pc(d.ans.yes, answered)})، «جزئي» ${d.ans.partial} (${pc(d.ans.partial, answered)})، «لا» ${d.ans.no} (${pc(d.ans.no, answered)}).`, `Of ${answered} requirements assessed: Yes ${d.ans.yes} (${pc(d.ans.yes, answered)}), Partial ${d.ans.partial} (${pc(d.ans.partial, answered)}), No ${d.ans.no} (${pc(d.ans.no, answered)}).`) })
  const Bar = ({ s, n }: { s: Record<WorkState, number>; n: number }) => <span className="brief-bar" role="img" aria-label={STATES.map(k => `${stLabel[k]} ${s[k]}`).join(' · ')}>{STATES.map(k => s[k] > 0 && <i key={k} style={{ flex: s[k] / n, background: COLOR[k] }} />)}</span>
  const stamp = new Date().toLocaleString(lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { dateStyle: 'long', timeStyle: 'short' })
  const title = L('ملخص تقدّم مشروع كود الإمارات', 'UAE Code project progress brief')
  return (
    <div className="brief-page">
      <PrintHeader title={title} sub={`${cycle ? (lang === 'ar' ? cycle.name : cycle.name_en || cycle.name) : cy} · ${L('كما في', 'as of')} ${stamp}`} />
      <PageHeader eyebrow={t('insights')} title={L('ملخص للإدارة', 'Management brief')} sub={`${L('الوضع الحالي في صفحة واحدة، محسوب من بيانات الأداة الآن', 'The current state on one page, worked out from the tool\'s data now')} · ${stamp}`}
        actions={<><a className="btn btn-sm no-underline" href="#/dashboard"><Icon name="chart" />{t('dashboard')}</a><button className="btn btn-primary btn-sm" onClick={() => window.print()}><Icon name="download" />{L('طباعة / حفظ PDF', 'Print / save as PDF')}</button></>} />

      <section className={`brief-verdict v-${VERDICT[0]}`}><span className="brief-flag">{VERDICT[1]}</span>
        <p>{L(`اعتُمد ${d.st.approved} كودًا من ${N} (${pc(d.st.approved)}). قيد التنفيذ ${inProg(d.st)}، ولم يبدأ ${d.st.none}.`, `${d.st.approved} of ${N} codes are approved (${pc(d.st.approved)}). ${inProg(d.st)} are in progress and ${d.st.none} not started.`)}
          {cycle && <> {d.daysLeft !== null && d.daysLeft >= 0 ? L(`الموعد ${fmtDay(cycle.due, lang)}: باقٍ ${d.daysLeft} يومًا (${d.workdays} يوم عمل).`, `Due ${fmtDay(cycle.due, lang)}: ${d.daysLeft} days left (${d.workdays} working days).`) : L(`الموعد كان ${fmtDay(cycle.due, lang)}.`, `The due date was ${fmtDay(cycle.due, lang)}.`)}</>}</p></section>

      <div className="brief-kpis">
        <div className="brief-kpi"><span>{L('الجاهزية (المعتمد)', 'Readiness (approved)')}</span><b className="num">{pc(d.st.approved)}</b><small className="num" dir="ltr">{d.st.approved} / {N}</small></div>
        <div className="brief-kpi"><span>{L('الامتثال الكلي', 'Overall compliance')}</span><b className="num">{fmtPct(d.all.overall)}</b><small>{L('نقاط محققة ÷ نقاط كل الأكواد', 'points earned ÷ points of all codes')}</small></div>
        <div className="brief-kpi"><span>{L('الاستيفاء الكلي', 'Overall fulfilment')}</span><b className="num">{fmtPct(d.f.pct)}</b><small className="num" dir="ltr">{Math.round(d.f.earned).toLocaleString('en')} / {Math.round(d.f.possible).toLocaleString('en')}</small></div>
        <div className={`brief-kpi ${d.daysLeft !== null && d.daysLeft < 0 ? 'k-bad' : ''}`}><span>{L('الموعد', 'Due date')}</span><b className="num">{d.daysLeft === null ? '—' : d.daysLeft < 0 ? L(`متأخر ${-d.daysLeft} يومًا`, `${-d.daysLeft} days late`) : L(`${d.daysLeft} يومًا`, `${d.daysLeft} days`)}</b><small>{cycle ? fmtDay(cycle.due, lang) : ''}</small></div>
      </div>

      <section className="brief-card"><h2>{L('أين تقف الأكواد', 'Where the codes stand')}</h2><Bar s={d.st} n={N} />
        <div className="brief-legend">{STATES.map(k => <span key={k}><i style={{ background: COLOR[k] }} />{stLabel[k]} <b className="num">{d.st[k]}</b> <small className="num">{pc(d.st[k])}</small></span>)}</div></section>

      <div className="brief-two">
        <section className="brief-card"><h2>{L('حسب الإدارة المسؤولة', 'By responsible department')}</h2>
          <div className="brief-scroll" tabIndex={0} role="region" aria-label={t('department')}><table className="brief-tbl"><thead><tr><th>{t('department')}</th><th>{L('الأكواد', 'Codes')}</th><th>{stLabel.approved}</th><th>{L('قيد التنفيذ', 'In progress')}</th><th>{stLabel.none}</th><th>{L('التوزيع', 'Split')}</th></tr></thead>
            <tbody>{d.depts.map(x => <tr key={x.k || '_'}><td>{dname(x.k)}</td><td className="num">{x.n}</td><td className="num ok">{x.s.approved}</td><td className="num">{inProg(x.s)}</td><td className={`num ${x.s.none === x.n ? 'bad' : ''}`}>{x.s.none}</td><td><Bar s={x.s} n={x.n} /></td></tr>)}</tbody></table></div></section>
        <section className="brief-card"><h2>{L('حسب المقيّم', 'By evaluator')}</h2>
          <div className="brief-scroll" tabIndex={0} role="region" aria-label={L('المقيّم', 'Evaluator')}><table className="brief-tbl"><thead><tr><th>{L('المقيّم', 'Evaluator')}</th><th>{L('مُسند', 'Assigned')}</th><th>{stLabel.approved}</th><th>{L('قيد التنفيذ', 'In progress')}</th><th>{stLabel.none}</th><th>{L('التوزيع', 'Split')}</th></tr></thead>
            <tbody>{d.people.map(x => <tr key={x.k || '_'}><td>{uname(x.k)}</td><td className="num">{x.n}</td><td className="num ok">{x.s.approved}</td><td className="num">{inProg(x.s)}</td><td className="num">{x.s.none}</td><td><Bar s={x.s} n={x.n} /></td></tr>)}</tbody></table></div></section>
      </div>

      <section className="brief-card brief-open"><h2>{L('ما يحتاج متابعة أو قرارًا', 'What needs follow-up or a decision')}</h2>
        {points.length === 0 ? <p className="brief-none">{L('لا توجد نقاط مفتوحة.', 'Nothing is open.')}</p> : <ul className="brief-points">{points.map((x, i) => <li key={i} className={`p-${x.tone}`}>{x.text}</li>)}</ul>}</section>
      <p className="brief-foot">{L('كل الأرقام محسوبة مباشرة من بيانات أداة بطولة كود الإمارات وقت فتح الصفحة.', 'Every figure is worked out from the UAE Code Championship tool\'s data when the page is opened.')} · {stamp}</p>
    </div>
  )
}
