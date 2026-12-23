import { useEffect, useMemo, useState } from 'react'
import { useApp } from '../store/state'
import type { Key } from '../i18n'
import { CRIT_TYPES, codesOfType, critCount, type Pair } from '../store/criteriaTypes'
import { Empty, PageHeader, StatusPill } from '../components/ui'
import { FilterSearch } from '../components/filters'
import { Icon } from '../components/icons'
import { norm } from '../components/Shell'

const STEPS: Key[] = ['gStep1', 'gStep2', 'gStep3', 'gStep4', 'gStep5']
const ANSWERS = [['yes', 'gYes'], ['partial', 'gPartial'], ['no', 'gNo'], ['na', 'gNa']] as const
const typeInHash = () => new URLSearchParams(location.hash.split('?')[1] || '').get('type') || ''

/** Evidence guidelines: how to judge a requirement, then every type of monitoring criterion with the evidence that suits it.
 *  Reading only. `#/guide?type=time` opens one type, which is where the label under a criterion leads. */
export default function Guide() {
  const { t, lang } = useApp(); const x = (p: Pair) => p[lang === 'ar' ? 0 : 1]
  const asked = typeInHash(); const [q, setQ] = useState(''); const [open, setOpen] = useState<Set<string>>(() => new Set(asked ? [asked] : []))
  useEffect(() => { if (asked) document.getElementById('type-' + asked)?.scrollIntoView({ block: 'center' }) }, [asked])
  const list = useMemo(() => CRIT_TYPES.filter(([, c]) => !q || norm([c.name, c.what, c.best, c.also, c.not, c.check].flat().join(' ')).includes(norm(q))), [q])
  const flip = (k: string) => setOpen(s => { const n = new Set(s); if (!n.delete(k)) n.add(k); return n })
  return <div>
    <PageHeader eyebrow={t('guidance')} title={t('guide')} sub={t('guideSub')} actions={<a className="btn no-underline" href="#/ready"><Icon name="compass" />{t('ready')}</a>} />
    <div className="grid gap-4 lg:grid-cols-2 mb-4">
      <section className="card pad"><h2 className="card-title !mt-0 !mb-3">{t('gHow')}</h2>
        <ol className="guide-steps">{STEPS.map((k, i) => <li key={k}><span className="num">{i + 1}</span><span>{t(k)}</span></li>)}</ol></section>
      <section className="card pad"><h2 className="card-title !mt-0 !mb-3">{t('gAnswer')}</h2>
        <dl className="guide-ans">{ANSWERS.map(([s, k]) => <div key={s}><dt><StatusPill status={s} /></dt><dd>{t(k)}</dd></div>)}</dl></section>
      <section className="card pad"><h2 className="card-title !mt-0 !mb-3">{t('whatIsEvidence')}</h2><p className="m-0 mb-2 text-sm text-fg-2">{t('evidenceGuideIntro')}</p>
        <ol className="guide-steps">{(['evGuideSop', 'evGuideExec', 'evGuideMonitor'] as Key[]).map((k, i) => <li key={k}><span className="num">{i + 1}</span><span>{t(k)}</span></li>)}</ol>
        <p className="m-0 mt-3 text-sm text-muted">{t('evGuideNot')}</p></section>
      <section className="card pad"><h2 className="card-title !mt-0 !mb-3">{t('gStrength')}</h2>
        <dl className="guide-ans"><div><dt><b>{t('rateStrong')}</b></dt><dd>{t('gStrong')}</dd></div><div><dt><b>{t('rateWeak')}</b></dt><dd>{t('gWeak')}</dd></div></dl>
        <h2 className="card-title !mt-5 !mb-2">{t('gPrivacy')}</h2><p className="m-0 text-sm text-fg-2">{t('gPrivacyText')}</p></section>
    </div>
    <div className="flex flex-wrap items-end gap-3 mt-8 mb-3"><div className="flex-1 min-w-[16rem]"><h2 className="sec-title !m-0">{t('gTypes')}</h2><p className="m-0 mt-1 text-sm text-muted measure">{t('gTypesHint')}</p></div>
      <FilterSearch value={q} onChange={setQ} /><button className="btn btn-sm" onClick={() => setOpen(open.size ? new Set() : new Set(list.map(([k]) => k)))}>{t(open.size ? 'gCloseAll' : 'gOpenAll')}</button></div>
    {list.length === 0 ? <Empty icon="search" title={t('noMatches')} /> : <div className="card overflow-hidden">{list.map(([k, c]) => { const on = open.has(k)
      return <section key={k} id={'type-' + k} className="guide-type" data-on={on || undefined}>
        <h3><button type="button" aria-expanded={on} aria-controls={'type-body-' + k} onClick={() => flip(k)}><span className="guide-name">{x(c.name)}</span><span className="guide-best"><b>{t('critBest')}:</b> {x(c.best)}</span><span className="num text-muted text-sm shrink-0">{t('gCriteria')}: {critCount(k)}</span><Icon name="chevronD" className="guide-chev" /></button></h3>
        {on && <div id={'type-body-' + k} className="guide-body"><p>{x(c.what)}</p>
          <dl><div><dt>{t('critAlso')}</dt><dd>{x(c.also)}</dd></div><div><dt>{t('critNot')}</dt><dd>{x(c.not)}</dd></div><div><dt>{t('critCheck')}</dt><dd>{x(c.check)}</dd></div></dl>
          <div className="text-sm text-muted mb-1.5">{t('gCodes')}</div><div className="flex flex-wrap gap-1.5">{codesOfType(k).map(id => <a key={id} className="code-id no-underline" href={'#/code/' + id}>{id}</a>)}</div></div>}
      </section> })}</div>}
  </div>
}
