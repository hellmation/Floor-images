import { useMemo, useState } from 'react'
import { FilterBar, FilterChip, FilterTabs } from '../components/filters'
import { SavedViews } from '../components/SavedViews'
import { useViewState } from '../store/viewState'
import { useApp } from '../store/state'
import { Calc } from '../components/Calc'
import { master, effective, codeScore, sortIds, now, evPartsPending, evPartsAnswered, clarStatus, type ClarStatus } from '../store/scoring'
import { pickDesc, pickText } from '../i18n'
import { Avatar, Empty, PageHeader, StatusPill, useToast, fmtDate, fmtPct, tone, Modal, RefreshButton, Opt, Req } from '../components/ui'
import { Icon } from '../components/icons'
import { EvidenceRate } from '../components/EvidenceRate'
import { EvidencePartsView, partsCount } from '../components/EvidenceParts'

export default function Review() {
  const { t, lang, snap, user, cycleId, saveReviews } = useApp(); const cfg = snap!.config; const cy = cycleId!
  const toast = useToast()
  type QEv = 'any' | 'complete' | 'none' | 'missAny' | 'unrated' | 'rated'
  type Tab = 'queue' | 'clar' | 'approved'; type EvF = 'any' | 'none' | 'weak' | 'unrated' | 'editable' | 'notStrong' | 'missAny' | 'missDoc' | 'missExec' | 'missMonitor'
  const urlTab = new URLSearchParams(location.hash.split('?')[1] || '').get('tab') as Tab | null
  const [vs, setVs] = useViewState('review', { tab: 'queue' as Tab, open: null as string | null, evFilter: 'any' as EvF, whoF: '', clarF: 'pending' as ClarStatus | 'all', qWho: '', qEv: 'any' as QEv }, urlTab ? { tab: urlTab } : undefined)
  const { tab, open, evFilter, whoF, clarF, qWho, qEv } = vs
  const setTab = (v: Tab) => setVs({ tab: v }), setOpen = (v: string | null) => setVs({ open: v }), setEvFilter = (v: EvF) => setVs({ evFilter: v }), setWhoF = (v: string) => setVs({ whoF: v })
  const [comment, setComment] = useState('')
  const [reply, setReply] = useState<Record<string, string>>({})
  const [sel, setSel] = useState<Set<string>>(new Set())
  /* Bulk review of the pending queue: tick codes, then approve or return them in one step. */
  const [qsel, setQsel] = useState<Set<string>>(new Set()); const [qAsk, setQAsk] = useState<null | 'approve' | 'verified' | 'return'>(null); const [qComment, setQComment] = useState(''); const [qSkip, setQSkip] = useState(true)
  const [bulk, setBulk] = useState(false); const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false)
  const userName = (id: string | null) => { const u = cfg.users.find(x => x.id === id); return u ? (lang === 'ar' ? u.name_ar : u.name_en) : t('unassigned') }
  const photo = (id: string | null) => cfg.users.find(x => x.id === id)?.photo
  const rows = useMemo(() => master.codes.map(c => ({ c, e: effective(snap!, cy, c.id) })).sort((a, b) => sortIds(a.c.id, b.c.id)), [snap, cy])
  const cycle = cfg.cycles.find(c => c.id === cy); const canReview = cycle?.status === 'open' || cycle?.status === 'review'
  const queue = rows.filter(r => r.e.state === 'submitted'), approved = rows.filter(r => r.e.state === 'approved')
  /* Every clarification of the cycle with its status, numbered in the order it was raised (oldest = 1). */
  const clarAll = rows.flatMap(r => r.c.requirements.map(rq => String(rq.n)).map(n => { const it = r.e.answer?.items[n]; const ans = snap!.reviews.clarifications?.[cy]?.[r.c.id]?.[n]; const st = clarStatus(it, ans); return st && it ? { ...r, n, it, ans, st } : null }))
    .filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) => (a.it.clarify?.raisedAt || a.ans?.answeredAt || '').localeCompare(b.it.clarify?.raisedAt || b.ans?.answeredAt || '') || sortIds(a.c.id, b.c.id) || Number(a.n) - Number(b.n))
    .map((x, i) => ({ ...x, no: i + 1 }))
  const clarCount = (s: ClarStatus) => clarAll.filter(x => x.st === s).length
  const clars = clarAll.filter(x => clarF === 'all' || x.st === clarF)
  const CLAR_PILL: Record<ClarStatus, string> = { pending: 'pill-warn', replied: 'pill-info', closed: 'pill-ok' }
  const CLAR_LABEL: Record<ClarStatus, 'clarPending' | 'clarReplied' | 'clarClosed'> = { pending: 'clarPending', replied: 'clarReplied', closed: 'clarClosed' }
  const key = (codeId: string, n: string) => `${codeId}/${n}`
  /** Evidence picture of one approved code: answered requirements with / without evidence, and the reviewer verdicts on its links. */
  const evInfo = (codeId: string, a: NonNullable<typeof rows[number]['e']['answer']>) => { const ratings = snap!.reviews.evidenceRatings?.[cy]?.[codeId] || {}; let withEv = 0, without = 0, strong = 0, weak = 0, unrated = 0, editable = 0, missDoc = 0, missExec = 0, missMonitor = 0, complete = 0, toRate = 0, weakBacked = 0, noParts = 0
    for (const it of Object.values(a.items)) { if (!it.status || it.status === 'na') continue; if (it.evidence.length) withEv++; else if (it.status !== 'no') without++;   // a No claims nothing, so it needs no evidence
      if (it.status === 'yes') { if (it.evidenceParts?.doc !== true) missDoc++; if (it.evidenceParts?.exec !== true) missExec++; if (it.evidenceParts?.monitor !== true) missMonitor++; if (partsCount(it) === 3) complete++ } const backed = it.status === 'yes' || it.status === 'partial'; if (backed && !evPartsAnswered(it)) noParts++
      for (const ev of it.evidence) { const v = ratings[ev.id]?.rating; if (v === 'strong') strong++; else if (v === 'weak') weak++; else unrated++; if (backed && !v) toRate++; if (backed && v === 'weak') weakBacked++; if (ev.strength === 'editable') editable++ } }
    return { withEv, without, strong, weak, unrated, editable, missDoc, missExec, missMonitor, complete, toRate, weakBacked, noParts } }   // toRate: links on Yes / Partial answers that still have no verdict
  const approvedRows = useMemo(() => approved.map(r => ({ ...r, ev: evInfo(r.c.id, r.e.answer!) })).filter(r => (!whoF || r.e.userId === whoF) && (evFilter === 'any' || (evFilter === 'none' && r.ev.without > 0) || (evFilter === 'weak' && r.ev.weak > 0) || (evFilter === 'unrated' && r.ev.unrated > 0) || (evFilter === 'editable' && r.ev.editable > 0) || (evFilter === 'notStrong' && r.ev.strong === 0) || (evFilter === 'missAny' && (r.ev.missDoc + r.ev.missExec + r.ev.missMonitor) > 0) || (evFilter === 'missDoc' && r.ev.missDoc > 0) || (evFilter === 'missExec' && r.ev.missExec > 0) || (evFilter === 'missMonitor' && r.ev.missMonitor > 0))), [approved, whoF, evFilter, snap]) // eslint-disable-line react-hooks/exhaustive-deps
  /* The pending queue with each code's evidence picture; "incomplete" = an answered requirement without evidence, or a Yes whose three evidence parts are not all confirmed. */
  const queueRows = useMemo(() => queue.map(r => { const ev = evInfo(r.c.id, r.e.answer!); return { ...r, ev, incomplete: ev.without > 0 || (ev.missDoc + ev.missExec + ev.missMonitor) > 0 || ev.noParts > 0 } })
    .filter(r => (!qWho || r.e.userId === qWho) && (qEv === 'any' || (qEv === 'complete' && !r.incomplete) || (qEv === 'none' && r.ev.without > 0) || (qEv === 'missAny' && (r.ev.missDoc + r.ev.missExec + r.ev.missMonitor) > 0) || (qEv === 'unrated' && r.ev.toRate > 0) || (qEv === 'rated' && r.ev.toRate === 0))), [queue, qWho, qEv, snap]) // eslint-disable-line react-hooks/exhaustive-deps
  const qPicked = queueRows.filter(r => qsel.has(r.c.id)); const qAllShown = queueRows.length > 0 && queueRows.every(r => qsel.has(r.c.id))
  /* approving needs the reviewer's verdict on every link of a Yes / Partial answer; "evidence verified" also needs none of them weak */
  const needEv = cfg.settings.requireEvidence   // a Yes or Partial with no evidence at all cannot be approved while evidence is required
  const qBlocked = (r: typeof qPicked[number]) => qAsk === 'return' || !qAsk ? false : (needEv && r.ev.without > 0) || r.ev.toRate > 0 || (qAsk === 'verified' && r.ev.weakBacked > 0)
  const qTargets = (qAsk && qAsk !== 'return' && qSkip ? qPicked.filter(r => !r.incomplete) : qPicked).filter(r => !qBlocked(r))
  const bulkDecide = async () => {
    if (!qAsk || !qTargets.length || busy) return; const state = qAsk === 'return' ? 'returned' as const : 'approved' as const
    if (state === 'returned' && !qComment.trim()) return
    setBusy(true); const r = JSON.parse(JSON.stringify(snap!.reviews)); r.cycles[cy] = r.cycles[cy] || {}
    // each review is bound to the exact submission it was made on, as with a single decision
    for (const row of qTargets) r.cycles[cy][row.c.id] = { state, comment: qComment.trim(), reviewedBy: user!.id, reviewedAt: now(), evidenceVerified: qAsk === 'verified', userId: row.e.userId, submittedAt: row.e.answer!.submittedAt || row.e.answer!.updatedAt }
    try { await saveReviews(r, `bulk ${state}${qAsk === 'verified' ? ' (evidence verified)' : ''} ${qTargets.length}: ${qTargets.slice(0, 40).map(x => x.c.id).join(', ')}${qTargets.length > 40 ? ', …' : ''}`)
      toast(`${t(state === 'approved' ? 'approvedN' : 'returnedN')} ${qTargets.length}`, state === 'approved' ? 'ok' : 'bad'); setQsel(new Set()); setQAsk(null); setQComment(''); setOpen(null) }
    catch (e) { toast(String((e as Error).message || t('saveFailed')), 'bad') } finally { setBusy(false) }
  }
  const allSel = approvedRows.length > 0 && approvedRows.every(r => sel.has(r.c.id))
  const toggleAll = () => setSel(allSel ? new Set() : new Set(approvedRows.map(r => r.c.id)))
  const bulkReopen = async () => {
    const ids = approvedRows.filter(r => sel.has(r.c.id)); if (!ids.length) return; setBusy(true)
    const r = JSON.parse(JSON.stringify(snap!.reviews)); r.cycles[cy] = r.cycles[cy] || {}
    for (const row of ids) r.cycles[cy][row.c.id] = { state: 'returned', comment: reason.trim() || 'reopened', reviewedBy: user!.id, reviewedAt: now(), evidenceVerified: false, userId: row.e.userId, submittedAt: row.e.answer!.submittedAt || row.e.answer!.updatedAt }
    try { await saveReviews(r, `bulk reopen ${ids.length}`); toast(`${t('reopenedN')} ${ids.length}`, 'ok'); setSel(new Set()); setBulk(false); setReason('') } catch (e) { toast(String((e as Error).message || t('saveFailed')), 'bad') } finally { setBusy(false) }
  }
  const decide = async (codeId: string, state: 'approved' | 'returned', verified: boolean, text = comment) => {
    const row = rows.find(r => r.c.id === codeId); if (!row?.e.answer) return
    if (state === 'approved') { const ev = evInfo(codeId, row.e.answer); if (cfg.settings.requireEvidence && ev.without > 0) { toast(`${t('evNeedFirst')} ${ev.without}`, 'bad'); return } if (ev.toRate > 0) { toast(`${t('evRateFirst')} ${ev.toRate}`, 'bad'); return } if (verified && ev.weakBacked > 0) { toast(t('evWeakNoVerify'), 'bad'); return } if (ev.weakBacked > 0 && !window.confirm(t('evWeakConfirm'))) return }
    const r = JSON.parse(JSON.stringify(snap!.reviews)); r.cycles[cy] = r.cycles[cy] || {}
    // the review is bound to this exact submission (who + when), so it can never attach to a later or someone else's answer
    r.cycles[cy][codeId] = { state, comment: text, reviewedBy: user!.id, reviewedAt: now(), evidenceVerified: verified, userId: row.e.userId, submittedAt: row.e.answer.submittedAt || row.e.answer.updatedAt }
    try { await saveReviews(r, `${state} ${codeId}`); setOpen(null); setComment(''); toast(state === 'approved' ? t('approved') : t('returned'), state === 'approved' ? 'ok' : 'bad') }
    catch (e) { toast(String((e as Error).message || t('saveFailed')), 'bad') }
  }
  const answer = async (codeId: string, n: string) => {
    const r = JSON.parse(JSON.stringify(snap!.reviews)); r.clarifications[cy] = r.clarifications[cy] || {}; r.clarifications[cy][codeId] = r.clarifications[cy][codeId] || {}
    r.clarifications[cy][codeId][n] = { answer: reply[key(codeId, n)] || '', answeredBy: user!.id, answeredAt: now() }
    try { await saveReviews(r, `clarify ${codeId}/${n}`); setReply(s => ({ ...s, [key(codeId, n)]: '' })); toast(t('replied'), 'ok') } catch (e) { toast(String((e as Error).message || t('saveFailed')), 'bad') }
  }
  return (
    <div>
      <PageHeader cycle eyebrow={t('administration')} title={t('review')} sub={`${queue.length} ${t('pending')} · ${clarCount('pending')} ${t('clarificationQueue')}`} actions={<><RefreshButton />
        {/* a saved filter here keeps the tab and that tab's filters; choosing one clears any ticked rows, as changing a filter does */}
        <SavedViews page="review" current={{ tab, evFilter, whoF, clarF, qWho, qEv }} neutral={{ tab: 'queue', evFilter: 'any', whoF: '', clarF: 'pending', qWho: '', qEv: 'any' }} onApply={v => { setVs(v as Partial<typeof vs>); setSel(new Set()); setQsel(new Set()) }}
          describe={v => [v.tab === 'queue' ? t('pending') : v.tab === 'clar' ? t('clarificationQueue') : t('approved'),
            ...(v.tab === 'queue' ? [v.qEv !== 'any' && `${t('evidence')}: ${t(({ complete: 'evCompleteOnly', none: 'evNone', missAny: 'evMissingAny', unrated: 'evUnratedOnly', rated: 'evRatedReady' } as const)[v.qEv as 'none'])}`, v.qWho && userName(v.qWho)]
              : v.tab === 'clar' ? [v.clarF !== 'pending' && t(v.clarF === 'all' ? 'all' : CLAR_LABEL[v.clarF as ClarStatus])]
              : [v.evFilter !== 'any' && `${t('evidence')}: ${t(({ none: 'evNone', missAny: 'evMissingAny', missDoc: 'evMissDoc', missExec: 'evMissExec', missMonitor: 'evMissMonitor', weak: 'evWeak', unrated: 'evUnrated', notStrong: 'evNotStrong', editable: 'evEditable' } as const)[v.evFilter as 'none'])}`, v.whoF && userName(v.whoF)])].filter(Boolean) as string[]} />
        <div className="seg ftabs"><button aria-pressed={tab === 'queue'} onClick={() => setTab('queue')}><Icon name="shield" />{t('pending')} <span className="num">{queue.length}</span></button><button aria-pressed={tab === 'clar'} onClick={() => setTab('clar')}><Icon name="question" />{t('clarificationQueue')} <span className="num">{clarCount('pending')}</span></button><button aria-pressed={tab === 'approved'} onClick={() => setTab('approved')}><Icon name="checkCircle" />{t('approved')} <span className="num">{approved.length}</span></button></div></>} />
      <div className="flex flex-col gap-3">
        {!canReview && <div className="text-sm text-warn-ink bg-warn-soft rounded-lg px-3 py-2">{t(cycle?.status === 'closed' ? 'cycleClosedNotice' : 'cyclePlanningNotice')}</div>}
        {tab === 'queue' && queue.length > 0 && <FilterBar className="bulk-bar !mb-0" selected={qsel.size > 0} shown={queueRows.length} total={queue.length} active={[qEv !== 'any', qWho].filter(Boolean).length} onClear={() => { setVs({ qEv: 'any', qWho: '' }); setQsel(new Set()) }}
          extra={<><button className="btn btn-sm" disabled={!queueRows.length} onClick={() => setQsel(qAllShown ? new Set() : new Set(queueRows.map(r => r.c.id)))}>{qAllShown ? t('clearShown') : `${t('selectShown')} (${queueRows.length})`}</button>
            <span className="text-sm num"><b>{qPicked.length}</b> {t('selectedN')}</span>
            <button className="btn btn-ok btn-sm" disabled={!canReview || !qPicked.length} onClick={() => { setQSkip(true); setQComment(''); setQAsk('verified') }}><Icon name="checkCircle" />{t('approve')} · {t('evidenceVerified')}</button>
            <button className="btn btn-sm" disabled={!canReview || !qPicked.length} onClick={() => { setQSkip(true); setQComment(''); setQAsk('approve') }}><Icon name="check" />{t('approve')}</button>
            <button className="btn btn-danger btn-sm" disabled={!canReview || !qPicked.length} onClick={() => { setQComment(''); setQAsk('return') }}><Icon name={lang === 'ar' ? 'arrowR' : 'arrowL'} />{t('return')}</button></>}>
          <FilterChip id="rq-ev" label={t('evidence')} icon="link" neutral="any" value={qEv} onChange={v => { setVs({ qEv: v as QEv }); setQsel(new Set()) }}><option value="any">{t('all')}</option><option value="complete">{t('evCompleteOnly')}</option><option value="none">{t('evNone')}</option><option value="missAny">{t('evMissingAny')}</option><option value="unrated">{t('evUnratedOnly')}</option><option value="rated">{t('evRatedReady')}</option></FilterChip>
          <FilterChip id="rq-who" label={t('evaluator')} icon="user" value={qWho} onChange={v => { setVs({ qWho: v }); setQsel(new Set()) }}><option value="">{t('all')}</option>{cfg.users.filter(u => u.active).map(u => <option key={u.id} value={u.id}>{lang === 'ar' ? u.name_ar : u.name_en}</option>)}</FilterChip>
        </FilterBar>}
        {tab === 'queue' && queue.length > 0 && queueRows.length === 0 && <Empty icon="search" title={t('noMatches')} />}
        {tab === 'queue' && (queue.length === 0 ? <Empty icon="shield" title={t('allCaughtUp')} /> : queueRows.map(({ c, e, incomplete, ev: qe }) => <div key={c.id} className={`card pad flex flex-col gap-2 ${qsel.has(c.id) ? 'ring-sel' : ''}`}>
          <div className="rv-row flex flex-wrap items-center gap-3"><input type="checkbox" aria-label={`${t('selectAll')} ${c.id}`} checked={qsel.has(c.id)} onChange={() => setQsel(s => { const n = new Set(s); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); return n })} /><a className="code-id no-underline" href={'#/code/' + c.id}>{c.id}</a><span className="work-text flex-1 min-w-0 text-sm"><span className="clamp2" title={pickDesc(lang, c)}>{pickDesc(lang, c)}</span></span>{evPartsPending(e.answer) > 0 ? <span className="pill pill-warn" title={t('evLateWaiting')}>{t('evQNeeded')}</span> : incomplete ? <span className="pill pill-warn">{t('evIncomplete')}</span> : null}{needEv && qe.without > 0 && <span className="pill pill-bad" title={t('evNeedFirst')}>{t('evNoEvPill')} · <span className="num">{qe.without}</span></span>}{qe.toRate > 0 && <span className="pill pill-info" title={t('evRateFirst')}>{t('evUnratedPill')} · <span className="num">{qe.toRate}</span></span>}<span className="flex items-center gap-2 text-xs text-muted"><Avatar name={userName(e.userId)} photo={photo(e.userId)} />{userName(e.userId)} · {fmtDate(e.answer?.submittedAt, lang)}</span><span className={`num font-semibold text-${tone(codeScore(e.answer, c, cfg))}-ink`}><Calc k="codeScore" codes={[c]}>{fmtPct(codeScore(e.answer, c, cfg))}</Calc></span>
            <button className="btn btn-sm" onClick={() => { setOpen(open === c.id ? null : c.id); setComment('') }}><Icon name={open === c.id ? 'chevronD' : 'eye'} />{open === c.id ? t('cancel') : t('view')}</button></div>
          {open === c.id && <div className="flex flex-col gap-2 border-t border-line pt-3">
            {c.requirements.map(r => { const it = e.answer!.items[String(r.n)]; return <div key={r.n} className="text-sm panel p-2 flex flex-col gap-1"><div className="flex items-start gap-2"><span className="code-id">{r.n}</span><span className="flex-1">{pickText(lang, r)}</span><StatusPill status={it?.status ?? null} /></div>
              {it?.justification && <div className="text-muted ps-8">{t('justification')}: {it.justification}</div>}
              {it?.evidence?.length ? <div className="ps-8 flex flex-wrap gap-2 items-center">{it.evidence.map(ev => <span key={ev.id} className="inline-flex items-center gap-1"><a className={`pill ${ev.strength === 'conclusive' ? 'pill-ok' : ev.strength === 'editable' ? 'pill-warn' : 'pill-muted'} no-underline`} href={ev.url} target="_blank" rel="noreferrer" title={ev.strength ? t(ev.strength === 'conclusive' ? 'strengthConclusive' : 'strengthEditable') : undefined}><Icon name="link" style={{ width: 12, height: 12 }} />{ev.title || ev.url}</a><EvidenceRate codeId={c.id} ev={ev} /></span>)}</div> : null}
              {it?.evidenceParts && <div className="ps-8"><EvidencePartsView it={it} /></div>}
              {it?.note && <div className="text-muted ps-8">{t('note')}: {it.note}</div>}</div> })}
            <label className="label !mb-0" htmlFor={'rv-c-' + c.id}>{t('reviewerComment')}<Opt text={t('reqWhenReturn')} /></label><textarea id={'rv-c-' + c.id} className="textarea" rows={2} placeholder={t('reviewerComment')} value={comment} onChange={e2 => setComment(e2.target.value)} />
            {needEv && qe.without > 0 && <div className="text-sm text-bad-ink bg-bad-soft rounded-lg px-3 py-2 flex items-center gap-2" role="status"><Icon name="alert" className="shrink-0" />{t('evNeedFirst')} <b className="num">{qe.without}</b></div>}
            {qe.toRate > 0 && <div className="text-sm text-info-ink bg-info-soft rounded-lg px-3 py-2 flex items-center gap-2" role="status"><Icon name="info" className="shrink-0" />{t('evRateFirst')} <b className="num">{qe.toRate}</b></div>}
            <div className="flex flex-wrap gap-2 items-center"><button className="btn btn-ok btn-sm" disabled={!canReview || (needEv && qe.without > 0) || qe.toRate > 0 || qe.weakBacked > 0} title={qe.weakBacked > 0 ? t('evWeakNoVerify') : undefined} onClick={() => decide(c.id, 'approved', true)}><Icon name="checkCircle" />{t('approve')} · {t('evidenceVerified')}</button><button className="btn btn-sm" disabled={!canReview || (needEv && qe.without > 0) || qe.toRate > 0} onClick={() => decide(c.id, 'approved', false)}><Icon name="check" />{t('approve')}</button><button className="btn btn-danger btn-sm" disabled={!comment.trim() || !canReview} onClick={() => decide(c.id, 'returned', false)}><Icon name={lang === 'ar' ? 'arrowR' : 'arrowL'} />{t('return')}</button></div>
          </div>}
        </div>))}
        {tab === 'clar' && <>
          <FilterBar className="!mb-0" extra={<span className="text-xs text-muted">{t('clarNumberHint')}</span>}>
            <FilterTabs label={t('status')} value={clarF} onChange={k => setVs({ clarF: k })} tabs={(['pending', 'replied', 'closed', 'all'] as const).map(k => ({ k, label: t(k === 'all' ? 'all' : CLAR_LABEL[k]), n: k === 'all' ? clarAll.length : clarCount(k) }))} />
          </FilterBar>
          {clars.length === 0 ? <Empty icon="question" title={clarAll.length ? t('clarNoneInFilter') : undefined} /> : clars.map(({ c, e, n, it, ans, st, no }) => <div key={key(c.id, n)} className="card pad flex flex-col gap-2 text-sm">
            <div className="flex flex-wrap items-center gap-2"><span className="num font-bold text-accent-ink" title={t('clarNumberHint')}>#{no}</span><a className="code-id no-underline" href={'#/code/' + c.id}>{c.id}</a><span className="code-id">{n}</span><span className="flex-1 min-w-0">{pickText(lang, c.requirements.find(r => String(r.n) === n) || { text_ar: n, text_en: n })}</span><span className="text-xs text-muted">{userName(e.userId)}{it.clarify?.raisedAt ? ` · ${fmtDate(it.clarify.raisedAt, lang)}` : ''}</span><span className={`pill ${CLAR_PILL[st]}`}>{t(CLAR_LABEL[st])}</span></div>
            <div className="rounded-lg bg-flag-soft text-flag-ink p-3"><b>{t('needsClarification')}:</b> {it.clarify?.question || '—'}</div>
            {ans?.answer && <div className="text-muted"><b>{t('clarificationAnswer')}</b> ({userName(ans.answeredBy)} · {fmtDate(ans.answeredAt, lang)}): {ans.answer}</div>}
            {st !== 'closed' && <div className="flex gap-2"><span className="req-in flex-1"><Req /><input className="input" placeholder={st === 'replied' ? t('clarEditReply') : t('reply')} aria-label={t('reply')} aria-required value={reply[key(c.id, n)] || ''} onChange={e2 => setReply(s => ({ ...s, [key(c.id, n)]: e2.target.value }))} onKeyDown={e2 => { if (e2.key === 'Enter' && (reply[key(c.id, n)] || '').trim()) answer(c.id, n) }} /></span><button className="btn btn-sm" disabled={!(reply[key(c.id, n)] || '').trim()} onClick={() => answer(c.id, n)}><Icon name="send" />{t('reply')}</button></div>}
          </div>)}
        </>}
        <Modal open={!!qAsk} onClose={() => setQAsk(null)} title={`${qAsk === 'return' ? t('bulkReturn') : qAsk === 'verified' ? `${t('bulkApprove')} · ${t('evidenceVerified')}` : t('bulkApprove')} (${qTargets.length})`}
          footer={<><button className="btn" onClick={() => setQAsk(null)}>{t('cancel')}</button><button className={`btn ${qAsk === 'return' ? 'btn-danger' : 'btn-ok'}`} disabled={busy || !qTargets.length || (qAsk === 'return' && !qComment.trim())} onClick={bulkDecide}><Icon name={qAsk === 'return' ? (lang === 'ar' ? 'arrowR' : 'arrowL') : 'check'} />{t('confirm')}</button></>}>
          <p className="text-sm m-0 mb-3">{t(qAsk === 'return' ? 'bulkReturnConfirm' : 'bulkApproveConfirm')}</p>
          {qAsk !== 'return' && qPicked.some(r => r.incomplete) && <label className="text-sm flex items-start gap-2 bg-warn-soft text-warn-ink rounded-lg px-3 py-2 mb-3"><input type="checkbox" className="mt-1" checked={qSkip} onChange={e => setQSkip(e.target.checked)} /><span>{t('bulkSkipIncomplete')} <b className="num">({qPicked.filter(r => r.incomplete).length})</b></span></label>}
          {qAsk !== 'return' && needEv && qPicked.some(r => r.ev.without > 0) && <p className="text-sm bg-bad-soft text-bad-ink rounded-lg px-3 py-2 m-0 mb-3">{t('bulkLeftNoEv')}: <b className="num">{qPicked.filter(r => r.ev.without > 0).length}</b></p>}
          {qAsk !== 'return' && qPicked.some(r => r.ev.toRate > 0) && <p className="text-sm bg-info-soft text-info-ink rounded-lg px-3 py-2 m-0 mb-3">{t('bulkLeftUnrated')}: <b className="num">{qPicked.filter(r => r.ev.toRate > 0).length}</b></p>}
          {qAsk === 'verified' && qPicked.some(r => r.ev.toRate === 0 && r.ev.weakBacked > 0) && <p className="text-sm bg-warn-soft text-warn-ink rounded-lg px-3 py-2 m-0 mb-3">{t('bulkLeftWeak')}: <b className="num">{qPicked.filter(r => r.ev.toRate === 0 && r.ev.weakBacked > 0).length}</b></p>}
          <div className="field"><label className="label" htmlFor="rq-comment">{t(qAsk === 'return' ? 'bulkReturnReason' : 'reviewerComment')}{qAsk === 'return' ? <Req /> : <Opt />}</label><textarea id="rq-comment" className="textarea" rows={3} value={qComment} onChange={e => setQComment(e.target.value)} /></div>
          <ul className="m-0 mt-3 p-0 list-none flex flex-wrap gap-1 max-h-32 overflow-auto">{qTargets.map(r => <li key={r.c.id}><span className="code-id">{r.c.id}</span></li>)}</ul>
        </Modal>
        {tab === 'approved' && (approved.length === 0 ? <Empty icon="checkCircle" /> : <>
          <FilterBar className="bulk-bar !mb-0" selected={sel.size > 0} shown={approvedRows.length} total={approved.length} active={[evFilter !== 'any', whoF].filter(Boolean).length} onClear={() => { setVs({ evFilter: 'any', whoF: '' }); setSel(new Set()) }}
            extra={<><span className="text-sm num"><b>{sel.size}</b> {t('selectedN')}</span><button className="btn btn-sm" disabled={!canReview || sel.size === 0} onClick={() => setBulk(true)}><Icon name="refresh" />{t('reopenSelected')} {sel.size ? <span className="num">({sel.size})</span> : null}</button></>}>
            <FilterChip id="rv-ev" label={t('evidence')} icon="link" neutral="any" value={evFilter} onChange={v => { setEvFilter(v as typeof evFilter); setSel(new Set()) }}><option value="any">{t('all')}</option><option value="none">{t('evNone')}</option><option value="missAny">{t('evMissingAny')}</option><option value="missDoc">{t('evMissDoc')}</option><option value="missExec">{t('evMissExec')}</option><option value="missMonitor">{t('evMissMonitor')}</option><option value="weak">{t('evWeak')}</option><option value="unrated">{t('evUnrated')}</option><option value="notStrong">{t('evNotStrong')}</option><option value="editable">{t('evEditable')}</option></FilterChip>
            <FilterChip id="rv-who" label={t('evaluator')} icon="user" value={whoF} onChange={v => { setWhoF(v); setSel(new Set()) }}><option value="">{t('all')}</option>{cfg.users.filter(u => u.active).map(u => <option key={u.id} value={u.id}>{lang === 'ar' ? u.name_ar : u.name_en}</option>)}</FilterChip>
          </FilterBar>
          <div className="card overflow-x-auto"><table className="tbl"><thead><tr><th><input type="checkbox" aria-label={t('selectAll')} checked={allSel} onChange={toggleAll} /></th><th>{t('code')}</th><th>{t('codeText')}</th><th>{t('submittedBy')}</th><th>{t('score')}<Calc k="codeScore" /></th><th title={t('evCols')}>{t('evidence')}</th><th>{t('reviewerVerdict')}</th><th></th></tr></thead><tbody>
            {approvedRows.map(({ c, e, ev }) => <tr key={c.id} className={sel.has(c.id) ? 'bg-accent-soft/40' : ''}><td><input type="checkbox" aria-label={c.id} checked={sel.has(c.id)} onChange={() => setSel(s => { const n = new Set(s); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); return n })} /></td><td><a className="code-id no-underline" href={'#/code/' + c.id}>{c.id}</a></td><td className="text-sm"><span className="line-clamp-2" title={pickDesc(lang, c)}>{pickDesc(lang, c)}</span></td><td>{userName(e.userId)}</td><td className={`num font-semibold text-${tone(codeScore(e.answer, c, cfg))}-ink`}><Calc k="codeScore" codes={[c]}>{fmtPct(codeScore(e.answer, c, cfg))}</Calc></td>
              <td className="num text-sm whitespace-nowrap"><span className="text-ok-ink">{ev.withEv}</span> / <span className={ev.without ? 'text-bad-ink font-semibold' : 'text-muted'}>{ev.without}</span>{ev.editable ? <span className="text-warn-ink text-xs ms-2">({t('strengthEditableShort')} {ev.editable})</span> : null}{(ev.missDoc + ev.missExec + ev.missMonitor) > 0 && <span className="block text-xs text-bad-ink font-normal" title={`${t('evDocShort')} / ${t('evExecShort')} / ${t('evMonitorShort')}`}>{t('evMissingAny')}: {ev.missDoc} / {ev.missExec} / {ev.missMonitor}</span>}</td>
              <td className="num text-sm whitespace-nowrap"><span className="text-ok-ink">{ev.strong}</span> / <span className={ev.weak ? 'text-bad-ink font-semibold' : 'text-muted'}>{ev.weak}</span> / <span className="text-muted">{ev.unrated}</span></td>
              <td><button className="btn btn-sm" disabled={!canReview} onClick={() => { if (confirm(t('confirmReopen'))) decide(c.id, 'returned', false, 'reopened') }}><Icon name="refresh" />{t('reopen')}</button></td></tr>)}</tbody></table></div>
          <Modal open={bulk} onClose={() => setBulk(false)} title={`${t('reopenSelected')} (${sel.size})`} footer={<><button className="btn" onClick={() => setBulk(false)}>{t('cancel')}</button><button className="btn btn-primary" disabled={busy} onClick={bulkReopen}><Icon name="refresh" />{t('reopenSelected')}</button></>}>
            <p className="text-sm m-0 mb-3">{t('confirmBulkReopen')}</p>
            <div className="field"><label className="label" htmlFor="rv-reason">{t('reopenReason')}<Opt /></label><textarea id="rv-reason" className="textarea" rows={3} value={reason} onChange={e => setReason(e.target.value)} /></div>
            <ul className="m-0 mt-3 p-0 list-none flex flex-wrap gap-1 max-h-32 overflow-auto">{approvedRows.filter(r => sel.has(r.c.id)).map(r => <li key={r.c.id}><span className="code-id">{r.c.id}</span></li>)}</ul>
          </Modal>
        </>)}
      </div>
    </div>
  )
}
