import { useApp } from '../store/state'
import { critType, visitHelps, type Pair } from '../store/criteriaTypes'
import { InfoTip } from './ui'

/** Under a monitoring criterion: which type it is and the evidence that suits it best. The (i) opens the short guidance,
 *  the label itself leads to the same type in the full guidelines. */
export function CriterionGuide({ code, n }: { code: string; n: number }) {
  const { t, lang } = useApp(); const found = critType(code, n); if (!found) return null
  const [k, c] = found; const x = (p: Pair) => p[lang === 'ar' ? 0 : 1]; const visit = visitHelps(code, n)
  return <div className="crit-guide">
    <a className="pill pill-muted" href={'#/guide?type=' + k} title={t('gOpen')}>{x(c.name)}</a><InfoTip hint={t('critAbout')} title={x(c.name)}>
      <p className="what">{x(c.what)}</p>
      <div className="row"><b>{t('critBest')}</b><span>{x(c.best)}</span></div>
      <div className="row"><b>{t('critAlso')}</b><span>{x(c.also)}</span></div>
      <div className="row"><b>{t('critNot')}</b><span>{x(c.not)}</span></div>
      <div className="row"><b>{t('critCheck')}</b><span>{x(c.check)}</span></div>
      {visit && <div className="row"><b>{t('critMystery')}</b><span>{t('critMysteryHint')}</span></div>}
    </InfoTip>
    <span className="crit-best"><b>{t('critBest')}:</b> {x(c.best)}{visit && <> · {t('critMysteryAdd')}</>}</span>
  </div>
}
