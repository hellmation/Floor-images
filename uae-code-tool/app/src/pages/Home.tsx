import { useMemo } from 'react'
import { useApp } from '../store/state'
import { Calc } from '../components/Calc'
import { master, rollup, assigneeOf, deptStandings, effective, evPartsPending, departmentOf, deptName } from '../store/scoring'
import { pick } from '../i18n'
import { Bar, fmtPct, tone, fmtDay } from '../components/ui'
import { Icon } from '../components/icons'
import { Field } from '../components/Field'
import { Donut, STATE_COLOR, Ring } from '../components/charts'
import type { WorkState } from '../types'
import { readRecent } from '../store/local'
import { ASSESSOR_ASKS } from './Ready'

export default function Home() {
  const { t, lang, snap, user, cycleId } = useApp(); const cfg = snap!.config; const cy = cycleId!
  const cycle = cfg.cycles.find(c => c.id === cy)
  const all = useMemo(() => rollup(snap!, cy, master.codes, true), [snap, cy])
  const states = useMemo(() => { const s: Record<WorkState, number> = { approved: 0, submitted: 0, returned: 0, draft: 0, none: 0 }; for (const c of master.codes) s[effective(snap!, cy, c.id).state]++; return s }, [snap, cy])
  const mineCodes = useMemo(() => master.codes.filter(c => assigneeOf(c.id, cy, cfg) === user!.id), [cy, cfg, user])
  const mine = useMemo(() => rollup(snap!, cy, mineCodes, false), [snap, cy, mineCodes])
  const byPillar = useMemo(() => master.pillars.map(p => ({ p, r: rollup(snap!, cy, master.codes.filter(c => c.pillar === p.id), true), subs: master.subpillars.filter(s => s.pillar === p.id).length })), [snap, cy])
  /* the same picture by responsible department, largest share of the Code first; codes with no department last */
  const byDept = useMemo(() => { const g = new Map<string, typeof master.codes>(); for (const c of master.codes) { const k = departmentOf(snap!, cy, c.id) || '_none'; g.set(k, [...(g.get(k) || []), c]) }
    return [...g.entries()].map(([k, codes]) => ({ k, codes, name: k === '_none' ? t('noDept') : deptName(snap!.config, k, lang), r: rollup(snap!, cy, codes, true) }))
      .sort((a, b) => (a.k === '_none' ? 1 : 0) - (b.k === '_none' ? 1 : 0) || b.r.total - a.r.total) }, [snap, cy, lang, t])
  const table = useMemo(() => deptStandings(snap!, cy).filter(s => s.rank), [snap, cy])
  const acts = useMemo(() => { let returned = 0, drafts = 0, unanswered = 0, replies = 0, evq = 0
    for (const c of mineCodes) { const e = effective(snap!, cy, c.id); if (e.state !== 'none' && evPartsPending(e.answer) > 0) evq++; if (e.state === 'returned') returned++; else if (e.state === 'draft') drafts++; else if (e.state === 'none') unanswered++
      for (const r of c.requirements) { const it = e.answer?.items[String(r.n)]; if (it?.clarify?.flag && snap!.reviews.clarifications?.[cy]?.[c.id]?.[String(r.n)]) replies++ } }
    return { returned, drafts, unanswered, replies, evq } }, [mineCodes, snap, cy])
  const recent = useMemo(() => readRecent(user!.id).slice(0, 6), [user])
  /* one of the assessor's questions each day, from the readiness guide */
  const ask = ASSESSOR_ASKS[Math.floor(Date.now() / 86400000) % ASSESSOR_ASKS.length][lang === 'ar' ? 0 : 1]
  const daysLeft = cycle ? Math.ceil((new Date(cycle.due).getTime() - Date.now()) / 86400000) : null
  // the ring runs from the start of the cycle to its due date, so it tells the same story as the days-left number inside it
  const total = cycle ? Math.max(1, (Math.max(new Date(cycle.end).getTime(), new Date(cycle.due).getTime()) - new Date(cycle.start).getTime()) / 86400000) : 1
  const elapsed = cycle ? Math.min(100, Math.max(0, ((Date.now() - new Date(cycle.start).getTime()) / 86400000) / total * 100)) : 0
  const cname = cycle ? (lang === 'ar' ? cycle.name : (cycle.name_en || cycle.name)) : ''
  type Act = { n: number; label: string; href: string; icon: 'alert' | 'edit' | 'question' | 'tasks'; kind: 'bad' | 'warn' | 'flag' | 'muted' }
  const actions: Act[] = ([
    { n: acts.returned, label: t('returnedToYou'), href: '#/my?f=returned', icon: 'alert', kind: 'bad' }, { n: acts.replies, label: t('awaitingYourReply'), href: '#/my?f=clarify', icon: 'question', kind: 'flag' },
    { n: acts.evq, label: t('answerEvQ'), href: '#/my?f=evq', icon: 'question', kind: 'warn' }, { n: acts.drafts, label: t('continueDraft'), href: '#/my?f=draft', icon: 'edit', kind: 'warn' }, { n: acts.unanswered, label: t('notStarted'), href: '#/my?f=none', icon: 'tasks', kind: 'muted' }] as Act[]).filter(a => a.n > 0)
  return (
    <div>
      <section className="hero mb-4">
        <Field intensity={1.15} />
        <div className="veil" />
        <div className="hero-in">
          <div className="min-w-0 flex-1">
            <div className="eyebrow mb-1">{cname}</div>
            <h1 className="page-title text-3xl md:text-4xl">{`${t('welcome')}${lang === 'ar' ? '،' : ','} ${lang === 'ar' ? user!.name_ar : user!.name_en}`}</h1>
            <p className="page-sub max-w-2xl">{t('appTagline')}</p>
          </div>
          <div className="home-kpis flex items-center gap-4">
            <div className="home-kpi text-end text-sm"><div className="text-muted">{t('readiness')}<Calc k="readiness" /></div><div className="num font-bold text-lg">{fmtPct(all.total ? (all.approved / all.total) * 100 : 0)}</div></div>
            <div className="home-kpi text-end text-sm"><div className="text-muted">{t('compliance')}<Calc k="assessed" approvedOnly /></div><div className="num font-bold text-lg">{fmtPct(all.score)}</div></div>
            <a className="btn btn-primary no-underline !py-2.5 !px-5" href="#/my"><Icon name="tasks" />{t('goToMyWork')} ({mine.total})</a>
          </div>
        </div>
      </section>
      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 flex flex-col gap-4">
          <section className="card pad">
            <div className="flex items-center justify-between mb-3"><h2 className="card-title"><Icon name="target" className="text-accent-ink" />{t('nextActions')}</h2><span className="text-sm text-muted num">{mine.answered}/{mine.total} {t('answered')}</span></div>
            {actions.length === 0 ? <div className="flex items-center gap-3 text-ok-ink bg-ok-soft rounded-lg px-4 py-3"><Icon name="checkCircle" />{t('allCaughtUp')}</div>
              : <div className="grid sm:grid-cols-2 gap-2">{actions.map(a => <a key={a.label} href={a.href} className={`no-underline text-fg flex items-center gap-3 rounded-lg border border-line px-3 py-2.5 hover:bg-surface-2`}><span className={`inline-grid place-items-center w-9 h-9 rounded-lg bg-${a.kind}-soft text-${a.kind}-ink`}><Icon name={a.icon} /></span><span className="flex-1 font-medium">{a.label}</span><span className="text-xl font-bold num">{a.n}</span><Icon name={lang === 'ar' ? 'chevronL' : 'chevronR'} className="text-muted" /></a>)}</div>}
            {recent.length > 0 && <div className="flex flex-wrap items-center gap-1.5 mt-3 pt-3 border-t border-line text-sm"><span className="text-muted flex items-center gap-1.5"><Icon name="clock" style={{ width: 14, height: 14 }} />{t('recentCodes')}</span>{recent.map(id => <a key={id} className="code-id no-underline" href={'#/code/' + id}>{id}</a>)}</div>}
          </section>
          <section className="card pad">
            <div className="flex items-center justify-between mb-3"><h2 className="card-title"><Icon name="layers" className="text-accent-ink" />{t('thePillars')}</h2><span className="text-xs text-muted">{master.subpillars.length} {t('subpillarsCount')} · {master.codes.length} {t('codesCount')}</span></div>
            <div className="home-tiles grid sm:grid-cols-2 gap-3">{byPillar.map(({ p, r, subs }) => { const codes = master.codes.filter(c => c.pillar === p.id); return <div key={p.id} className="tile-link text-fg rounded-lg border border-line p-3 flex gap-3 hover:bg-surface-2 transition-colors">
              <span className="display text-3xl font-bold text-accent-ink num leading-none w-8">{p.id}</span>
              <span className="flex-1 min-w-0"><a className="tile-a block font-semibold leading-tight" href={'#/browse?p=' + p.id}>{pick(lang, p)}</a><span className="block text-xs text-muted mt-0.5 mb-2">{subs} {t('subpillarsCount')} · {r.total} {t('codesCount')}</span><Bar value={r.approved} max={r.total} thin /><span className="flex justify-between text-xs mt-1"><span className="text-muted num"><Calc k="approvedOf" codes={codes}>{`${r.approved}/${r.total}`}</Calc> {t('approved')}</span><span className={`num font-semibold text-${tone(r.score)}-ink`}><Calc k="assessed" codes={codes} approvedOnly>{fmtPct(r.score)}</Calc></span></span></span></div> })}</div>
          </section>
          <section className="card pad">
            <div className="flex items-center justify-between mb-3"><h2 className="card-title"><Icon name="users" className="text-accent-ink" />{t('theDepartments')}</h2><span className="text-xs text-muted">{byDept.filter(d => d.k !== '_none').length} {t('departmentsCount')} · {master.codes.length} {t('codesCount')}</span></div>
            <div className="home-tiles grid sm:grid-cols-2 gap-3">{byDept.map(({ k, name, r, codes }) => <div key={k} className="tile-link text-fg rounded-lg border border-line p-3 flex gap-3 hover:bg-surface-2 transition-colors">
              <span className={`inline-grid place-items-center w-9 h-9 rounded-full shrink-0 ${k === '_none' ? 'bg-surface-2 text-muted' : 'bg-accent-soft text-accent-ink'}`}><Icon name={k === '_none' ? 'alert' : 'users'} style={{ width: 17, height: 17 }} /></span>
              <span className="flex-1 min-w-0"><a className={`tile-a block font-semibold leading-tight ${k === '_none' ? 'text-muted' : ''}`} href={k === '_none' ? '#/browse' : '#/browse?dep=' + k}>{name}</a><span className="block text-xs text-muted mt-0.5 mb-2">{r.total} {t('codesCount')} · <Calc k="share" codes={codes}>{`${r.total / master.codes.length * 100 < 1 ? '<1' : Math.round(r.total / master.codes.length * 100)}%`}</Calc> {t('ofTheCode')}</span><Bar value={r.approved} max={r.total} thin /><span className="flex justify-between text-xs mt-1"><span className="text-muted num"><Calc k="approvedOf" codes={codes}>{`${r.approved}/${r.total}`}</Calc> {t('approved')}</span><span className={`num font-semibold text-${tone(r.score)}-ink`}><Calc k="assessed" codes={codes} approvedOnly>{fmtPct(r.score)}</Calc></span></span></span></div>)}</div>
          </section>
        </div>
        <div className="flex flex-col gap-4">
          <section className="card pad">
            <div className="label">{t('currentCycle')}<Calc k="daysLeft" /></div><div className="font-semibold text-lg leading-tight">{cname}</div>
            <div className="flex items-center gap-4 mt-3"><Ring value={elapsed} size={76} tone="info" label={String(daysLeft !== null && daysLeft >= 0 ? daysLeft : 0)} sub={t('days')} /><div className="text-sm"><div className="text-muted">{t('dueDate')}</div><div className="font-semibold"><bdi>{fmtDay(cycle?.due, lang)}</bdi></div><div className={`mt-1 ${daysLeft !== null && daysLeft < 0 ? 'text-bad' : 'text-muted'}`}>{daysLeft !== null && daysLeft >= 0 ? `${daysLeft} ${t('daysLeft')}` : t('overdue')}</div></div></div>
          </section>
          <section className="card pad flex flex-wrap items-center justify-around gap-3" title={t('overallHint')}>
            <div className="relative"><Calc className="calc-corner" k="readiness" /><Donut legend={false} size={144} total={master.codes.length} center={[fmtPct(all.total ? (all.approved / all.total) * 100 : 0), t('readiness')]}
              parts={(['approved', 'submitted', 'returned', 'draft', 'none'] as WorkState[]).map(k => ({ key: k, label: k === 'none' ? t('notStarted') : t(k), value: states[k], color: STATE_COLOR[k] }))} /></div>
            <div className="relative"><Calc className="calc-corner" k="overall" /><Donut legend={false} size={144} center={[fmtPct(all.overall), t('overallCompliance')]}
              parts={all.overall === null ? [] : [{ key: 'score', label: t('overallCompliance'), value: Math.round(all.overall * 10) / 10, color: 'var(--accent)' }, { key: 'gap', label: t('overallGap'), value: Math.round((100 - all.overall) * 10) / 10, color: 'var(--surface-3)' }]} /></div>
          </section>
          <section className="card pad">
            <div className="flex items-center justify-between mb-2"><h2 className="card-title"><Icon name="trophy" className="text-accent-ink" />{t('standings')}</h2><a href="#/standings" className="text-sm">{t('viewAll')}</a></div>
            {table.length === 0 ? <div className="text-sm text-muted">{t('stNoneYet')}</div> : <ol className="m-0 p-0 list-none flex flex-col gap-1">{table.slice(0, 5).map(s => <li key={s.dept} className="flex items-center gap-2 text-sm rounded-lg px-2 py-1.5"><span className="num w-6 text-center font-bold">{s.rank! <= 3 ? ['🥇', '🥈', '🥉'][s.rank! - 1] : s.rank}</span><span className="flex-1 min-w-0 font-medium leading-snug">{deptName(snap!.config, s.dept, lang)}</span><span className="num text-muted text-xs lg:max-xl:hidden">{s.approved}/{s.codes.length}</span><span className="num font-bold text-end"><Calc k="deptScore" codes={s.codes}>{s.score.toFixed(1)}%</Calc></span></li>)}</ol>}
          </section>
          <a className="card pad ask-card no-underline text-fg" href="#/ready">
            <span className="eyebrow">{lang === 'ar' ? 'قد يسألك المقيّم' : 'An assessor may ask'}</span>
            <span className="ask-q display">{ask}</span>
            <span className="text-sm text-accent-ink font-semibold flex items-center gap-1.5">{t('ready')}<Icon name="arrowR" className="ico-mirror" /></span>
          </a>
        </div>
      </div>
    </div>
  )
}
