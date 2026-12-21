import { useApp } from '../store/state'
import { partnersOf, partnerName } from '../store/scoring'
import { Icon } from './icons'

/* The partners of a department: the people in that department's own team who provide the evidence for its codes.
 * They do not sign in to the tool; they are listed so an evaluator knows who provided the files and whom to ask.
 * "line" is one short line for a table cell; "list" names everyone, with job title and e-mail. */
export function Partners({ deptId, mode = 'list', empty }: { deptId: string | null | undefined; mode?: 'line' | 'list'; empty?: boolean }) {
  const { lang, snap, isAdmin } = useApp(); const cfg = snap!.config; const L = (ar: string, en: string) => lang === 'ar' ? ar : en
  const list = partnersOf(cfg, deptId)
  if (!list.length) return empty ? <p className="text-xs text-muted m-0">{L('لا يوجد شركاء مسجّلون لهذه الإدارة بعد.', 'No partners are registered for this department yet.')}{isAdmin && <> <a href="#/admin?tab=partners">{L('أضفهم من الإدارة', 'Add them in Admin')}</a></>}</p> : null
  const full = list.map(p => [partnerName(p, lang), p.title, p.email].filter(Boolean).join(' · ')).join('\n')
  if (mode === 'line') return <div className="partners-line" title={full}><Icon name="users" />{list.slice(0, 2).map(p => partnerName(p, lang)).join(L('، ', ', '))}{list.length > 2 && <span className="num"> +{list.length - 2}</span>}</div>
  return <ul className="partners-list">{list.map(p => <li key={p.id}><b>{partnerName(p, lang)}</b>{p.lead && <span className="pill pill-info ev-new">{L('جهة الاتصال الرئيسية', 'Main contact')}</span>}{p.title && <span className="text-muted"> · {p.title}</span>}{p.email && <> · <a href={'mailto:' + p.email} dir="ltr">{p.email}</a></>}</li>)}</ul>
}
