import { Fragment, useMemo, useState } from 'react'
import { useApp } from '../store/state'
import { Calc } from '../components/Calc'
import { standings, deptStandings, competitionScore, deptName, departmentOf, sortIds, master, assigneeOf, rollup, LARGE_FROM, MIN_RANKED, type DeptSize } from '../store/scoring'
import { useViewState } from '../store/viewState'
import { FilterTabs } from '../components/filters'
import { Avatar, Bar, PageHeader, fmtPct, tone } from '../components/ui'
import { Icon } from '../components/icons'

/** The evaluators' own progress, on the second tab. */
function Evaluators() {
  const { t, lang, snap, user, cycleId } = useApp(); const cfg = snap!.config; const cy = cycleId!
  const table = useMemo(() => standings(snap!, cy), [snap, cy])
  const prevCycle = useMemo(() => cfg.cycles.filter(c => c.status === 'closed' && c.id !== cy).sort((a, b) => b.start.localeCompare(a.start))[0], [cfg, cy])
  const prev = useMemo(() => prevCycle ? standings(snap!, prevCycle.id) : [], [snap, prevCycle])
  const uname = (id: string) => { const u = cfg.users.find(x => x.id === id); return u ? (lang === 'ar' ? u.name_ar : u.name_en) : t('unassigned') }
  const photo = (id: string) => cfg.users.find(x => x.id === id)?.photo
  const projectsOf = (id: string) => cfg.projects.filter(p => p.active && p.ownerId === id).length
  const top = [table[1], table[0], table[2]]
  const codesOf = (uid: string) => master.codes.filter(c => assigneeOf(c.id, cy, cfg) === uid)
  return (
    <div>
      {table.length === 0 ? <div className="card p-8 text-center text-muted">{t('noItems')}</div> : <>
        <section className="card pad mb-4"><h2 className="card-title mb-4"><Icon name="trophy" className="text-accent-ink" />{t('podium')}<Calc k="points" /></h2>
          <div className="podium max-w-2xl mx-auto">{top.map((s, i) => s ? <div key={s.userId} className={`step ${s.rank === 1 ? 'first' : ''}`} style={{ paddingTop: s.rank === 1 ? 28 : s.rank === 2 ? 18 : 10 }}>
            <div className="text-2xl">{['🥇', '🥈', '🥉'][s.rank - 1]}</div><div className="my-2 inline-block"><Avatar name={uname(s.userId)} photo={photo(s.userId)} size="xl" /></div><div className="font-semibold leading-snug">{uname(s.userId)}</div><div className="text-muted text-xs num">{s.approved}/{s.total} · {fmtPct(s.score)}</div><div className="display text-2xl font-bold num mt-1"><Calc k="points" codes={codesOf(s.userId)}>{Math.round(s.points)}</Calc></div><div className="text-xs text-muted">{t('points')}</div></div> : <div key={i} />)}</div></section>
        <section className="card overflow-x-auto"><table className="tbl"><thead><tr><th>{t('rank')}</th><th>{t('evaluator')}</th><th>{t('projects')}</th><th>{t('codes')}</th><th>{t('progress')}</th><th>{t('approved')}<Calc k="approvalRate" /></th><th>{t('compliance')}<Calc k="assessed" /></th><th>{t('points')}<Calc k="points" /></th>{prevCycle && <th><bdi dir="ltr">{prevCycle.id}</bdi></th>}</tr></thead><tbody>
          {table.map(s => { const p = prev.find(x => x.userId === s.userId); const mv = p ? p.rank - s.rank : null
            return <tr key={s.userId} className={s.userId === user!.id ? '!bg-accent-soft' : ''}><td className="num font-bold text-lg">{s.rank <= 3 ? ['🥇', '🥈', '🥉'][s.rank - 1] : s.rank}</td><td><div className="flex items-center gap-2"><Avatar name={uname(s.userId)} photo={photo(s.userId)} /><span className="font-medium">{uname(s.userId)}</span></div></td><td className="num">{projectsOf(s.userId)}</td><td className="num">{s.total}</td><td style={{ minWidth: 140 }}><Bar value={s.approved} max={s.total} thin /><span className="text-xs text-muted num">{s.answered} {t('answered')}</span></td><td className="num">{s.approved} <span className="text-muted">(<Calc k="approvalRate" codes={codesOf(s.userId)}>{Math.round(s.approvedPct)}%</Calc>)</span></td><td className={`num font-semibold text-${tone(s.score)}-ink`}><Calc k="assessed" codes={codesOf(s.userId)}>{fmtPct(s.score)}</Calc></td><td className="num font-bold text-lg"><Calc k="points" codes={codesOf(s.userId)}>{Math.round(s.points)}</Calc></td>{prevCycle && <td className="num text-sm">{mv === null ? '—' : mv > 0 ? <span className="text-ok-ink">▲ {mv}</span> : mv < 0 ? <span className="text-bad-ink">▼ {-mv}</span> : '='}</td>}</tr> })}</tbody></table></section>
        <p className="text-xs text-muted mt-3">{t('coreTeam')}: {cfg.settings.defaultAssigneeId ? uname(cfg.settings.defaultAssigneeId) : t('unassigned')} · {t('unmappedCodes')}: {master.codes.filter(c => !(cfg.mapping[c.id] || []).length).length} · {t('approvedOnly')}: {fmtPct((() => { const r = rollup(snap!, cy, master.codes.filter(c => assigneeOf(c.id, cy, cfg)), true); return r.score })())}</p>
      </>}
    </div>
  )
}

/** The department competition: compliance with the department's own codes, counting accepted evidence only. */
function Departments() {
  const { lang, snap, cycleId, t } = useApp(); const cfg = snap!.config; const cy = cycleId!; const L = (ar: string, en: string) => lang === 'ar' ? ar : en
  const [vs, setVs] = useViewState('standings-size', { size: 'all' as DeptSize | 'all' }); const size = vs.size; const [open, setOpen] = useState<string | null>(null)
  const all = useMemo(() => deptStandings(snap!, cy), [snap, cy]); const table = useMemo(() => size === 'all' ? all : deptStandings(snap!, cy, size), [snap, cy, size, all])
  const prevCycle = useMemo(() => cfg.cycles.filter(c => c.status === 'closed' && c.id !== cy).sort((a, b) => b.start.localeCompare(a.start))[0], [cfg, cy])
  const prev = useMemo(() => prevCycle ? deptStandings(snap!, prevCycle.id, size) : [], [snap, prevCycle, size])
  const name = (id: string) => deptName(cfg, id, lang) || id; const pct = (v: number) => v.toFixed(1) + '%'; const medal = (r: number | null) => r === null ? '—' : r <= 3 ? ['🥇', '🥈', '🥉'][r - 1] : r
  const ranked = table.filter(s => s.rank); const top = [ranked[1], ranked[0], ranked[2]]
  const SIZE: Record<DeptSize, string> = { large: L('كبيرة', 'Large'), medium: L('متوسطة', 'Medium'), small: L('صغيرة', 'Small') }
  const noDept = useMemo(() => master.codes.filter(c => !departmentOf(snap!, cy, c.id)).length, [snap, cy]); const n = (g: DeptSize) => all.filter(s => s.size === g).length
  const Codes = ({ s }: { s: typeof table[number] }) => { const list = s.codes.slice().sort((a, b) => sortIds(a.id, b.id)).map(c => ({ c, x: competitionScore(snap!, cy, c) })); const done = list.filter(y => y.x.approved), rest = list.filter(y => !y.x.approved)
    return <>{done.length > 0 && <section><h3>{L('أكواد معتمدة ونتيجة كل منها', 'Approved codes and what each scored')} (<span className="num">{done.length}</span>)</h3><div className="flex flex-wrap gap-1.5">{done.map(({ c, x }) => <a key={c.id} href={'#/code/' + c.id} className={`pill pill-${x.score === null ? 'muted' : tone(x.score)} st-chip`} title={x.unbacked ? `${L('إجابات بلا دليل مقبول', 'Answers without accepted evidence')}: ${x.unbacked}` : undefined}><b className="num">{c.id}</b><span className="num">{x.score === null ? t('na') : Math.round(x.score) + '%'}</span></a>)}</div></section>}
      {rest.length > 0 && <section><h3>{L('أكواد لم تُعتمد بعد، نتيجتها صفر حتى الآن', 'Codes not approved yet, scoring zero for now')} (<span className="num">{rest.length}</span>)</h3><div className="flex flex-wrap gap-1.5">{rest.map(({ c }) => <a key={c.id} href={'#/code/' + c.id} className="code-id no-underline">{c.id}</a>)}</div></section>}</> }
  return <>
    <div className="mb-4 overflow-x-auto"><FilterTabs value={size} onChange={k => { setVs({ size: k }); setOpen(null) }} label={L('حجم الإدارة', 'Department size')} tabs={[{ k: 'all', label: L('كل الإدارات', 'All departments'), n: all.length }, { k: 'large', label: `${SIZE.large} (${LARGE_FROM}+)`, n: n('large') }, { k: 'medium', label: `${SIZE.medium} (${MIN_RANKED}–${LARGE_FROM - 1})`, n: n('medium') }, { k: 'small', label: `${SIZE.small} (${L('أقل من', 'under')} ${MIN_RANKED})`, n: n('small') }]} /></div>
    <section className="card pad mb-4"><h2 className="card-title mb-4"><Icon name="trophy" className="text-accent-ink" />{t('podium')}<Calc k="deptScore" /></h2>
      {ranked.length === 0 ? <p className="m-0 text-center text-muted">{t('stNoneYet')}. {L('تُكسب النقاط عند اعتماد الأكواد بأدلة مقبولة.', 'Points are earned when codes are approved with accepted evidence.')}</p>
        : <div className="podium max-w-3xl mx-auto">{top.map((s, i) => s ? <div key={s.dept} className={`step ${s.rank === 1 ? 'first' : ''}`} style={{ paddingTop: s.rank === 1 ? 28 : s.rank === 2 ? 18 : 10 }}>
          <div className="text-2xl">{medal(s.rank)}</div><div className="font-semibold leading-snug my-2">{name(s.dept)}</div><div className="display text-2xl font-bold num"><Calc k="deptScore" codes={s.codes}>{pct(s.score)}</Calc></div><div className="text-muted text-xs"><span className="num">{s.approved}/{s.codes.length}</span> {L('كودًا معتمدًا', 'codes approved')}</div></div> : <div key={i} />)}</div>}</section>
    <section className="card overflow-x-auto"><table className="tbl"><thead><tr><th>{t('rank')}</th><th>{t('department')}</th><th>{L('النتيجة', 'Score')}<Calc k="deptScore" /></th><th>{t('codes')}</th><th>{t('approved')}</th><th>{L('النقاط المحققة', 'Points earned')}</th><th>{L('إجابات بلا دليل مقبول', 'Answers without accepted evidence')}</th>{prevCycle && <th><bdi dir="ltr">{prevCycle.id}</bdi></th>}</tr></thead><tbody>
      {table.map(s => { const p = prev.find(x => x.dept === s.dept)?.rank; const mv = p && s.rank ? p - s.rank : null; const on = open === s.dept
        return <Fragment key={s.dept}><tr className="st-row"><td className="num font-bold text-lg">{medal(s.rank)}</td>
          <td><button type="button" className="st-open" aria-expanded={on} onClick={() => setOpen(on ? null : s.dept)}>{name(s.dept)}<Icon name="chevronD" /></button><div className="text-xs text-muted">{SIZE[s.size]}{size === 'all' && s.size === 'small' && <> · {L('تُرتَّب ضمن الصغيرة فقط', 'ranked among small ones only')}</>}</div></td>
          <td style={{ minWidth: 130 }}><div className="num font-bold text-lg"><Calc k="deptScore" codes={s.codes}>{pct(s.score)}</Calc></div><Bar value={s.score} max={100} thin /></td>
          <td className="num">{s.codes.length} <span className="text-muted text-xs">({Math.round(s.codes.length / master.codes.length * 100) || '<1'}%)</span></td><td className="num">{s.approved}</td><td className="num"><bdi dir="ltr">{Math.round(s.earned).toLocaleString('en')} / {s.possible.toLocaleString('en')}</bdi></td><td className={`num ${s.unbacked ? 'text-bad-ink font-semibold' : 'text-muted'}`}>{s.unbacked}</td>
          {prevCycle && <td className="num text-sm">{mv === null ? '—' : mv > 0 ? <span className="text-ok-ink">▲ {mv}</span> : mv < 0 ? <span className="text-bad-ink">▼ {-mv}</span> : '='}</td>}</tr>
          {on && <tr className="st-codes"><td colSpan={prevCycle ? 8 : 7}><Codes s={s} /></td></tr>}</Fragment> })}</tbody></table></section>
    <section className="card pad mt-4"><h2 className="card-title !mt-0 mb-2">{L('قواعد المنافسة', 'How the competition works')}</h2><ul className="st-rules">
      <li>{L('تُقاس كل إدارة على أكوادها هي. الدرجة الكاملة 100%، سواء كان عليها 20 كودًا أو 190.', 'Each department is measured on its own codes. Full marks are 100%, whether it has 20 codes or 190.')}</li>
      <li>{L('لا تُكسب النقاط إلا من كود معتمد، وعن إجابة لها دليل مقبول. الدليل الذي قيّمه المراجع «ضعيف» لا يكسب نقاطًا.', 'Points come only from approved codes, and only for answers with accepted evidence. Evidence the reviewer rated Weak earns nothing.')}</li>
      <li>{L('الأكواد الأعلى أثرًا تساوي نقاطًا أكثر.', 'Codes with higher impact are worth more points.')}</li>
      <li>{L(`الإدارة التي عليها أقل من ${MIN_RANKED} أكواد لا تدخل الترتيب العام، لأن كودًا واحدًا يغيّر نتيجتها كثيرًا. ترتيبها ضمن الإدارات الصغيرة.`, `A department with fewer than ${MIN_RANKED} codes is not in the overall ranking, because a single code changes its score too much. It is ranked among the small departments.`)}</li>
      {noDept > 0 && <li>{L('أكواد بلا إدارة مسؤولة ولا تُحسب لأي إدارة:', 'Codes with no responsible department, counted for none:')} <span className="num">{noDept}</span></li>}</ul></section>
  </>
}

export default function Standings() {
  const { t, lang } = useApp(); const [vs, setVs] = useViewState('standings', { tab: 'depts' as 'depts' | 'people' })
  return <div><PageHeader eyebrow={t('insights')} title={t('standings')} sub={vs.tab === 'depts' ? t('standingsHint') : lang === 'ar' ? 'تقدم المقيّمين: نصف نسبة الاعتماد + نصف نسبة الامتثال على ما أُجيب عنه' : 'Evaluators\' progress: half the approval rate + half the compliance on answered codes'} />
    <div className="mb-4"><FilterTabs value={vs.tab} onChange={k => setVs({ tab: k })} label={t('standings')} tabs={[{ k: 'depts', label: lang === 'ar' ? 'الإدارات' : 'Departments', icon: 'trophy' }, { k: 'people', label: lang === 'ar' ? 'المقيّمون' : 'Evaluators', icon: 'users' }]} /></div>
    {vs.tab === 'depts' ? <Departments /> : <Evaluators />}</div>
}
