import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import { useApp } from '../store/state'
import type { Pair } from '../store/criteriaTypes'
import { subById } from '../store/scoring'
import { CAUSES, EMPLOYEE, FIRST_ENHANCE, FLOW, ITEM_FIELDS, MATRIX, ROLES, SOP, SOP_VERSION, TRACK_A, TRACK_B, stepOf, type Role } from '../store/sop'
import { Empty, StatusPill } from '../components/ui'
import { FilterSearch } from '../components/filters'
import { Icon } from '../components/icons'
import { norm } from '../components/Shell'
import { StoryChrome, useStory } from '../components/story'
import creek from '../assets/sop/creek.webp'
import grid from '../assets/sop/grid.webp'
import dunes from '../assets/intro/dunes.webp'

/* The project SOP as a page to read, to present and to look things up in. The text is the document's (see store/sop.ts); the
 * one-word names on the map, the placing of weeks 5 to 8 on the calendar and the presenter view are arrangements made for this page.
 * `#/sop?step=9` opens one activity in the full reference. */
const SCENES = ['hero', 'purpose', 'map', 'walk', 'time', 'tracks', 'priority', 'targets', 'whatif', 'all', 'close'] as const
type Scene = typeof SCENES[number]
const TITLES: Record<Scene, Pair> = {
  hero: ['البداية', 'Opening'], purpose: ['غرضان معًا', 'Two purposes'], map: ['خريطة الإجراء', 'Process map'], walk: ['خطوة بخطوة', 'Step by step'], time: ['الجدول الزمني', 'The calendar'],
  tracks: ['قراءة الفجوة', 'Reading a gap'], priority: ['الأولوية', 'Priority'], targets: ['مستهدفات الأداء', 'Performance targets'], whatif: ['ماذا لو؟', 'What if?'], all: ['الإجراء كاملًا', 'The full SOP'], close: ['الخطوات التالية', 'Next steps'],
}
const N = FLOW.length
const laneOf = (r: Role) => ROLES.findIndex(x => x.key === r)
/* weeks on the calendar, start and end in half weeks. Weeks 1 to 4 are given in the document; 5 to 8 follow from its durations. */
const PLAN: { n: number[]; name: Pair; from: number; to: number; tone?: 'b'; open?: boolean }[] = [
  { n: [4, 5], name: ['إعداد الأدلة', 'Evidence preparation'], from: 0, to: 2 }, { n: [6, 7, 8], name: ['التقييم ولقاء توضيح أسبوعي', 'Assessment, with a weekly check-in'], from: 1, to: 4 },
  { n: [9, 10], name: ['المراجعة والإغلاق', 'Review and close'], from: 4, to: 5 }, { n: [11], name: ['تحليل الفجوات', 'Gap analysis'], from: 5, to: 6, tone: 'b' },
  { n: [12, 13], name: ['التوصيات ومراجعة الإدارة', 'Recommendations and management review'], from: 6, to: 7, tone: 'b' }, { n: [14], name: ['القرار', 'Decision'], from: 7, to: 8, tone: 'b', open: true }]
const LIMITS: [Pair, Pair, Pair][] = [[['5', '5'], ['أيام عمل', 'working days'], ['لتقدّم الإدارة الدليل أو تفيد بعدم وجوده', 'for a department to provide evidence, or say there is none']], [['3', '3'], ['أيام عمل', 'working days'], ['لقرار المراجعة على كل كود مرسل', 'for the review decision on each submitted code']],
  [['أسبوعان', '2'], ['', 'weeks'], ['من الإغلاق إلى مراجعة الإدارة', 'from close to the management review']], [['10', '10'], ['أيام عمل', 'working days'], ['لقرار الإدارة على التوصيات', 'for management to decide on the recommendations']]]
const LOST: Pair[] = [['عالية', 'High'], ['متوسطة', 'Medium'], ['منخفضة', 'Low']]
const EFFORT: [Pair, Pair][] = [[['صغير', 'Small'], ['حتى شهر', 'up to 1 month']], [['متوسط', 'Medium'], ['حتى ربع سنة', 'up to 1 quarter']], [['كبير', 'Large'], ['أكثر من ربع سنة', 'over 1 quarter']]]
const ANSWER_KEYS = ['yes', 'partial', 'no', 'na'] as const
const d = (i: number) => ({ '--i': i }) as CSSProperties
const stepInHash = () => Number(new URLSearchParams(location.hash.split('?')[1] || '').get('step')) || 0

/* the line of the map: from node to node, dropping down or climbing between the lanes in the gap before the next column */
const MAP_LINE = FLOW.map((f, i) => { const X = (i + .5) * 100, Y = (laneOf(f.role) + .5) * 100; if (!i) return `M${X} ${Y}`; const py = (laneOf(FLOW[i - 1].role) + .5) * 100
  return py === Y ? `L${X} ${Y}` : `L${X - 50} ${py} L${X - 50} ${Y} L${X} ${Y}` }).join(' ')

export default function Sop() {
  const { t, lang, isAdmin } = useApp(); const x = (p: Pair) => p[lang === 'ar' ? 0 : 1]; const L = (ar: string, en: string) => lang === 'ar' ? ar : en
  const asked = stepInHash(); const [open, setOpen] = useState<Set<string>>(() => new Set(asked ? ['s' + asked] : [])); const [jump, setJump] = useState({ k: asked ? 's' + asked : '', n: 0 })
  const [q, setQ] = useState(''); const [role, setRole] = useState<Role | null>(null); const [sel, setSel] = useState(0); const [wi, setWi] = useState(0)
  const [cell, setCell] = useState<[number, number]>([0, 0]); const [seen, setSeen] = useState(false)
  const story = useStory({ scenes: SCENES, lang, pinned: { scene: 'walk', count: N } }); const { root, pin, present, pi } = story

  useEffect(() => { if (jump.k) story.reveal(document.getElementById('sop-' + jump.k), 'start') }, [jump]) // eslint-disable-line react-hooks/exhaustive-deps
  const openPart = (k: string) => { setQ(''); setOpen(s => new Set(s).add(k)); setJump(j => ({ k, n: j.n + 1 })) }
  const flip = (k: string) => setOpen(s => { const n = new Set(s); if (!n.delete(k)) n.add(k); return n })

  const no = (n: number) => <span className="num" dir="ltr">{n}.0</span>
  const roleName = (r: Role) => x(ROLES[laneOf(r)].name)
  const who = (n: number) => { const f = FLOW.find(v => v.n === n)!; return roleName(f.role) + (f.with ? L(' مع ', ' with ') + roleName(f.with) : '') }
  const table = (heads: Pair[], rows: Pair[][]) => <div className="sp-tw"><table className="sp-table"><thead><tr>{heads.map((h, i) => <th key={i} scope="col">{x(h)}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => j ? <td key={j}>{x(c)}</td> : <th key={j} scope="row">{x(c)}</th>)}</tr>)}</tbody></table></div>
  const bullets = (list: Pair[]) => <ul className="sp-ul">{list.map((p, i) => <li key={i}>{x(p)}</li>)}</ul>

  /* the full reference: the activities, then everything the document keeps in its tables and appendices */
  const parts = useMemo(() => {
    const flat = (v: unknown): string => typeof v === 'string' ? v : Array.isArray(v) ? v.map(flat).join(' ') : v && typeof v === 'object' ? Object.values(v).map(flat).join(' ') : ''
    const steps = SOP.steps.map(s => ({ k: 's' + s.n, group: 'steps' as const, text: norm(`${s.n}.0 ${flat([s.title, s.items, s.notes])} ${s.n > 1 ? flat(ROLES[laneOf(FLOW.find(f => f.n === s.n)!.role)].name) : ''}`) }))
    const refs = ([['answers', SOP.answers], ['defs', SOP.defs], ['scoring', SOP.scoring], ['subs', [SOP.subs, SOP.subs.map(s => [subById.get(s[0])?.name_ar, subById.get(s[0])?.name_en])]], ['register', SOP.register], ['item', ITEM_FIELDS], ['pack', SOP.pack], ['io', [SOP.inputs, SOP.outputs]], ['raci', SOP.raci], ['records', SOP.records], ['systems', [SOP.systems, SOP.docs]], ['lean', SOP.lean], ...(isAdmin ? [['open', SOP.open]] : [])] as [string, unknown][])
      .map(([k, v]) => ({ k, group: 'refs' as const, text: norm(flat(v)) }))
    return [...steps, ...refs] }, [isAdmin])
  const REF: Record<string, Pair> = { answers: ['الإجابات الأربع وشروطها', 'The four answers and their conditions'], defs: ['التعريفات', 'Definitions'], scoring: ['الاحتساب والأوزان', 'Scoring and weighting'], subs: ['المحاور الفرعية: المسار ومجال التحسين', 'Sub-pillars: track and enhancement area'], register: ['حقول سجل الفجوات', 'Gap register fields'], item: ['قالب بند التطوير', 'Development item template'], pack: ['محتويات عرض مراجعة الإدارة', 'Management review pack contents'], io: ['المدخلات والمخرجات', 'Inputs and outputs'], raci: ['الأدوار والمسؤوليات', 'Roles and responsibilities'], records: ['السجلات ومدة الاحتفاظ', 'Records and retention'], systems: ['الأنظمة والوثائق', 'Systems and documents'], lean: ['لماذا هذا الإجراء مختصر', 'What keeps this process lean'], open: ['نقاط مفتوحة تحتاج إلى تأكيد', 'Open points to confirm'] }
  const shown = q ? parts.filter(p => p.text.includes(norm(q)) || norm((REF[p.k] || []).join(' ')).includes(norm(q))) : parts
  const partTitle = (k: string) => k[0] === 's' && stepOf.has(Number(k.slice(1))) ? stepOf.get(Number(k.slice(1)))!.title : REF[k]
  const partBody = (k: string): ReactNode => { const s = stepOf.get(Number(k.slice(1)))
    if (s && k[0] === 's') { const f = FLOW.find(v => v.n === s.n)
      return <>{f && <p className="sp-meta"><span><Icon name="user" />{who(s.n)}</span><span><Icon name="clock" />{x(f.time)}{f.wait && <> · {x(f.wait)}</>}</span>{f.link && <span><Icon name="link" />{L('إجراء مرتبط', 'Linked process')}: {x(f.link)}</span>}</p>}
        {s.items.length > 0 && <ol className="sp-ol">{s.items.map((p, i) => <li key={i}>{x(p)}</li>)}</ol>}
        {s.notes.map((nt, i) => <div key={i} className="sp-note"><b>{x(nt.q)}</b>{nt.a.map((a, j) => <p key={j}>{x(a)}</p>)}</div>)}
        {s.n === 6 && toolNote}</> }
    switch (k) {
      case 'answers': return <><div className="sp-ans">{ANSWER_KEYS.map((a, i) => <div key={a}><StatusPill status={a} /><p>{x(SOP.answers[i][0])}</p><p className="sp-cond">{x(SOP.answers[i][1])}</p></div>)}</div>{toolNote}</>
      case 'defs': return table([['المصطلح', 'Term'], ['التعريف', 'Definition']], SOP.defs)
      case 'scoring': return table([['المستوى', 'Level'], ['المعادلة', 'Formula']], SOP.scoring)
      case 'subs': return <><p>{L('A: رحلة دافع الضريبة. B: رحلة الطلب والموظف.', 'A: the taxpayer journey. B: the application and employee journey.')}</p><div className="sp-tw"><table className="sp-table sp-subs"><thead><tr><th scope="col">{L('المحور الفرعي', 'Sub-pillar')}</th><th scope="col">{L('المسار', 'Track')}</th><th scope="col">{L('مجال التحسين المعتاد في الهيئة', 'Usual enhancement area at the FTA')}</th></tr></thead><tbody>{SOP.subs.map(([id, tr, ar, en]) => { const sb = subById.get(id); return <tr key={id}><th scope="row"><span className="num" dir="ltr">{id}</span> {sb && (lang === 'ar' ? sb.name_ar : sb.name_en)}</th><td><span className="sp-tr num" dir="ltr">{tr}</span></td><td>{L(ar, en)}</td></tr> })}</tbody></table></div></>
      case 'register': return table([['الحقل', 'Field'], ['المصدر أو القاعدة', 'Source or rule']], SOP.register)
      case 'item': return bullets(ITEM_FIELDS)
      case 'pack': return <ol className="sp-ol sp-num">{SOP.pack.map((p, i) => <li key={i}>{x(p)}</li>)}</ol>
      case 'io': return <><h4>{L('المدخلات', 'Inputs')}</h4>{table([['المدخل', 'Input'], ['من', 'From'], ['كيف يُستخدم', 'How it is used']], SOP.inputs)}<h4>{L('المخرجات', 'Outputs')}</h4>{table([['المخرج', 'Output'], ['إلى', 'To'], ['كيف يُستخدم', 'How it is used']], SOP.outputs)}</>
      case 'raci': return table([['الدور', 'Role'], ['من', 'Who']], SOP.raci)
      case 'records': return table([['السجل', 'Record'], ['أين يُحفظ', 'Where it is kept'], ['مدة الاحتفاظ', 'Retention']], SOP.records)
      case 'systems': return <><h4>{L('الأنظمة', 'Systems')}</h4>{bullets(SOP.systems)}<h4>{L('الوثائق', 'Documents')}</h4><ul className="sp-ul">{SOP.docs.map(([f, p]) => <li key={f}><bdi className="sp-file" dir="ltr">{f}</bdi> {x(p)}</li>)}</ul></>
      case 'lean': return bullets(SOP.lean)
      default: return bullets(SOP.open)
    } }
  const toolNote = <p className="sp-tool"><Icon name="info" /><span><b>{L('في هذه الأداة:', 'In this tool:')}</b> {L('الدليل إلزامي أيضًا مع «جزئي»، وليس مع «نعم» فقط.', 'evidence is required for Partial as well, not only for Yes.')}</span></p>

  const words = (text: string) => text.split(' ').map((w, i) => <span key={i}><span className="in-w" style={{ '--w': i } as CSSProperties}>{w}</span>{' '}</span>)
  const head = (id: Scene, eyebrow: string, title: string) => <><p className="in-eyebrow in-rv">{eyebrow}</p><h2 id={'sp-h-' + id} className="in-h2 in-rv" style={d(1)}>{title}</h2></>
  const printAll = () => { setQ(''); setRole(null); setOpen(new Set(parts.map(p => p.k))); setTimeout(() => window.print(), 250) }
  const F = FLOW[pi]; const S = stepOf.get(F.n)!; const M = FLOW[sel]
  const mine = role ? FLOW.filter(f => f.role === role) : []; const helps = role ? FLOW.filter(f => f.with === role) : []
  const lit = (f: typeof FLOW[number]) => !role || f.role === role || f.with === role
  const base = MATRIX[cell[0]][cell[1]]; const level = seen ? Math.max(1, base.level - 1) : base.level
  const levelName = (l: number) => l === 4 ? L('تأجيل ومراجعة لاحقة', 'Defer and review') : L(`الأولوية ${l}`, `Priority ${l}`)
  const trackCount = (k: string) => SOP.subs.filter(s => s[1] === k).length
  const line = (list: typeof TRACK_A, tag: string) => <ol className="sp-line" style={{ '--n': list.length } as CSSProperties}>{list.map((s, i) => <li key={i} className={s.up ? 'up' : ''} style={{ '--k': i } as CSSProperties}><span className="sp-stop num" aria-hidden="true">{tag}{i + 1}</span><b>{x(s.name)}</b>{s.up && <small><Icon name="arrowUp" />{L('ترتفع مستوى واحدًا', 'moves up one level')}</small>}</li>)}</ol>

  return <div ref={root} tabIndex={-1} className={`intro sop-story${present ? ' in-present' : ''}`} style={story.style} aria-label={present ? L('وضع العرض', 'Presenter view') : undefined} role={present ? 'region' : undefined}>
    {/* 1 · opening */}
    <section data-scene="hero" className="in-scene in-photo in-hero" aria-labelledby="sp-h-hero">
      <div className="in-bg" aria-hidden="true"><img src={creek} alt="" decoding="async" /></div>
      <div className="in-wrap"><div className="in-hero-t">
        <p className="in-eyebrow in-rv"><Icon name="layers" />{t('guidance')} · {t('sop')}<span className="sp-ver"><span className="num" dir="ltr">v{SOP_VERSION}</span> · {L('مسودة', 'Draft')}</span></p>
        <h1 id="sp-h-hero" className="in-h1 sp-h1">{words(L('من التقييم إلى التحسين', 'From assessment to improvement'))}</h1>
        <p className="in-lead in-rv" style={d(2)}>{L('كيف ندير التقييم الذاتي وفق كود الإمارات، ونحوّل كل فجوة إلى خطة لها مالك.', 'How we run the self-assessment against the UAE Code, and turn every gap into a plan that someone owns.')}</p>
        <dl className="gd-facts in-rv" style={d(3)}><div><dd className="num">{N}</dd><dt>{L('نشاطًا من التخطيط إلى إعادة التقييم', 'activities, from planning to re-assessment')}</dt></div><div><dd className="num">{ROLES.length}</dd><dt>{L('أدوار، لكل منها جزء واضح', 'roles, each with a clear part')}</dt></div><div><dd className="num">8</dd><dt>{L('أسابيع تقريبًا لكل دورة', 'weeks per cycle, roughly')}</dt></div></dl>
        <div className="in-actions in-rv no-print" style={d(4)}>
          <button type="button" className="in-btn in-btn-gold" onClick={story.enter}><svg viewBox="0 0 24 24" aria-hidden="true" className="ico-mirror"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>{L('ابدأ الجلسة', 'Start the session')}</button>
          <button type="button" className="in-btn" onClick={() => story.goScene(SCENES.indexOf('map'))}><Icon name="map" />{L('اعرف دورك', 'Find your part')}</button>
          <button type="button" className="in-btn" onClick={() => story.goScene(SCENES.indexOf('all'))}><Icon name="search" />{L('ابحث في الإجراء', 'Search the SOP')}</button>
          <button type="button" className="in-btn" onClick={printAll}><Icon name="print" />{L('اطبع الإجراء', 'Print the SOP')}</button>
        </div>
      </div></div>
    </section>

    {/* 2 · two purposes that run together */}
    <section data-scene="purpose" className="in-scene" aria-labelledby="sp-h-purpose"><div className="in-wrap">
      {head('purpose', L('الغرض', 'The purpose'), L('غرضان يسيران معًا دائمًا', 'Two purposes that always run together'))}
      <div className="sp-two">
        <div className="in-card in-rv" style={d(2)}><span className="in-ricon" aria-hidden="true"><Icon name="checkCircle" /></span><h3>{L('التقييم الذاتي', 'Self-evaluation')}</h3><p>{L('تقييم كل كود ومتطلب بالدليل، واعتماد الإجابات، واحتساب نسب الاستيفاء حسب المحور والإدارة والمقيّم، حتى تعرف الهيئة موقعها قبل أي رصد حكومي.', 'Assess every code and requirement with evidence, approve the answers, and calculate fulfilment by pillar, department and evaluator, so that the Authority knows its position before any government monitoring.')}</p><small><Icon name="layers" />{L('الأنشطة', 'Activities')} <span className="num" dir="ltr">2.0–10.0</span></small></div>
        <div className="sp-loop in-rv" style={d(3)} aria-hidden="true"><svg viewBox="0 0 120 120"><path d="M20 48a42 42 0 0 1 76-8" /><path d="M100 72a42 42 0 0 1-76 8" /><path d="M99 22v20H79M21 98V78h20" /></svg></div>
        <div className="in-card in-rv" style={d(4)}><span className="in-ricon" aria-hidden="true"><Icon name="target" /></span><h3>{L('التحسين والتطوير', 'Enhancement and development')}</h3><p>{L('تحويل كل فجوة إلى خطة تحسين أو توصية مصنّفة ومرتبة الأولوية ولها مالك، وتزويد مشاريع التطوير بما يحتاج إلى تطوير، ثم إعادة القياس في الدورة التالية لإثبات التحسن.', 'Convert every gap into a classified, prioritised and owned enhancement plan or recommendation, feed the development projects, and re-measure in the next cycle to prove the uplift.')}</p><small><Icon name="layers" />{L('الأنشطة', 'Activities')} <span className="num" dir="ltr">11.0–16.0</span></small></div>
      </div>
      <blockquote className="sp-quote in-rv" style={d(5)}>{L('النتيجة وحدها ليست المخرَج. المخرَج نتيجة معتمدة، ومعها خطة لها مالك تغلق الفجوات التي وراءها.', 'A score on its own is not the deliverable. The deliverable is a validated score plus an owned plan that closes the gaps behind it.')}</blockquote>
    </div></section>

    {/* 3 · the process map, with a lens for each role */}
    <section data-scene="map" className="in-scene in-alt" aria-labelledby="sp-h-map"><div className="in-wrap">
      {head('map', L('خريطة الإجراء', 'The process map'), L('ما دورك؟', 'Which part is yours?'))}
      <div className="gd-tabs sp-roles in-rv no-print" style={d(2)} role="group" aria-label={L('الأدوار', 'Roles')}><button type="button" className={role ? '' : 'on'} aria-pressed={!role} onClick={() => setRole(null)}><span className="num">{N}</span>{L('كل الأدوار', 'All roles')}</button>{ROLES.map(r => <button key={r.key} type="button" className={role === r.key ? 'on' : ''} aria-pressed={role === r.key} onClick={() => { setRole(r.key); setSel(FLOW.findIndex(f => f.role === r.key)) }}><span className="num">{FLOW.filter(f => f.role === r.key).length}</span>{x(r.short)}</button>)}</div>
      <div className="sp-map in-rv" style={{ ...d(3), '--cols': N, '--rows': ROLES.length } as CSSProperties}>
        <div className="sp-phase" aria-hidden="true"><span style={{ gridColumn: `2 / span ${FLOW.filter(f => f.n < FIRST_ENHANCE).length}` }}>{L('دورة التقييم', 'Assessment cycle')}</span><span className="b" style={{ gridColumn: `span ${FLOW.filter(f => f.n >= FIRST_ENHANCE).length}` }}>{L('دورة التحسين', 'Enhancement cycle')}</span></div>
        <div className="sp-lanes">
          {ROLES.map((r, i) => <div key={r.key} className={`sp-lane${role && role !== r.key ? ' dim' : ''}`} style={{ gridRow: i + 1 }}><span>{x(r.short)}</span></div>)}
          <div className="sp-field"><svg viewBox={`0 0 ${N * 100} ${ROLES.length * 100}`} preserveAspectRatio="none" aria-hidden="true"><path d={MAP_LINE} vectorEffect="non-scaling-stroke" /></svg></div>
          {FLOW.map((f, i) => <button key={f.n} type="button" className={`sp-node${f.n >= FIRST_ENHANCE ? ' b' : ''}${i === sel ? ' on' : ''}${lit(f) ? '' : ' dim'}`} style={{ gridColumn: i + 2, gridRow: laneOf(f.role) + 1, '--k': i } as CSSProperties} aria-pressed={i === sel} aria-label={`${f.n} ${x(f.short)}: ${x(stepOf.get(f.n)!.title)} · ${who(f.n)}`} onClick={() => setSel(i)}><i className="num" aria-hidden="true">{f.n}</i>{' '}<b aria-hidden="true">{x(f.short)}</b></button>)}
          {FLOW.map((f, i) => f.with && <span key={'w' + f.n} className={`sp-with${role && role !== f.with ? ' dim' : ''}`} style={{ gridColumn: i + 2, gridRow: laneOf(f.with) + 1 }} title={L('يشارك في النشاط', 'Takes part in activity') + ` ${f.n}.0`} aria-hidden="true"><i className="num">{f.n}</i></span>)}
        </div>
      </div>
      <ol className="sp-vlist">{FLOW.filter(lit).map(f => <li key={f.n} className={f.n >= FIRST_ENHANCE ? 'b' : ''}><button type="button" onClick={() => openPart('s' + f.n)}><i className="num">{f.n}</i><span><b>{x(stepOf.get(f.n)!.title)}</b><small>{who(f.n)}</small></span></button></li>)}</ol>
      <div className="sp-pick in-rv" style={d(4)} aria-live="polite">
        <div key={M.n} className="sp-pick-b"><p className="in-ptag">{no(M.n)} · {who(M.n)} · {x(M.time)}</p><h3>{x(stepOf.get(M.n)!.title)}</h3>{M.link && <p className="sp-linked"><Icon name="link" />{L('إجراء مرتبط', 'Linked process')}: {x(M.link)}</p>}</div>
        {role && <p className="sp-mine"><b>{roleName(role)}</b>{L('ينفّذ', 'leads')} <span className="num" dir="ltr">{mine.map(f => f.n + '.0').join(', ')}</span>{helps.length > 0 && <>{L('، ويشارك في', ', and takes part in')} <span className="num" dir="ltr">{helps.map(f => f.n + '.0').join(', ')}</span></>}</p>}
        <button type="button" className="in-btn in-btn-line no-print" onClick={() => openPart('s' + M.n)}>{L('افتح التعليمات', 'Open the instructions')}<Icon name="arrowR" className="ico-mirror" /></button>
      </div>
    </div></section>

    {/* 4 · step by step: the stage stays in place while the scroll walks through the activities */}
    <section ref={pin} data-scene="walk" className="in-scene in-pin sp-pin" aria-labelledby="sp-h-walk"><div className="in-stage sp-stage">
      <div className="in-stage-h">{head('walk', L('خطوة بخطوة', 'Step by step'), F.n < FIRST_ENHANCE ? L('نعرف موقعنا', 'Know where we stand') : L('نغلق الفجوة', 'Close the gap'))}
        <div className="sp-rail in-rv no-print" style={d(2)} role="group" aria-label={L('الأنشطة', 'Activities')}>{FLOW.map((f, i) => <button key={f.n} type="button" className={`num${i === pi ? ' on' : ''}${i < pi ? ' done' : ''}${f.n >= FIRST_ENHANCE ? ' b' : ''}`} aria-pressed={i === pi} aria-label={`${f.n} ${x(stepOf.get(f.n)!.title)}`} title={x(stepOf.get(f.n)!.title)} onClick={() => story.pick(i)}>{f.n}</button>)}</div></div>
      <div className="in-ppanel-w in-rv" style={d(3)} aria-live="polite"><div key={F.n} className="in-ppanel sp-step">
        <div className="sp-step-h"><span className="sp-bign num" aria-hidden="true">{F.n}</span><p className="in-ptag">{L('النشاط', 'Activity')} {no(F.n)} · {F.n < FIRST_ENHANCE ? L('دورة التقييم', 'Assessment cycle') : L('دورة التحسين', 'Enhancement cycle')}</p><h3>{x(S.title)}</h3>
          <dl className="sp-dl"><div><dt>{L('من', 'Who')}</dt><dd>{who(F.n)}</dd></div><div><dt>{L('الوقت', 'Time')}</dt><dd>{x(F.time)}</dd></div>{F.wait && <div><dt>{L('الحد أو الانتظار', 'Limit or wait')}</dt><dd>{x(F.wait)}</dd></div>}</dl>
          <button type="button" className="in-link sp-more no-print" onClick={() => openPart('s' + F.n)}>{S.notes.length ? L('الأسئلة والملاحظات', 'Questions and notes') : L('افتح في المرجع', 'Open in the reference')}<Icon name="arrowR" className="ico-mirror" /></button></div>
        <ol className="sp-todo">{S.items.map((p, i) => <li key={i} style={{ '--i': i } as CSSProperties}><span className="num" aria-hidden="true">{i + 1}</span><p>{x(p)}</p></li>)}</ol>
      </div></div>
    </div></section>

    {/* 5 · the calendar */}
    <section data-scene="time" className="in-scene" aria-labelledby="sp-h-time"><div className="in-wrap">
      {head('time', L('الجدول الزمني', 'The calendar'), L('ثمانية أسابيع، من الدليل إلى القرار', 'Eight weeks, from evidence to decision'))}
      <div className="sp-cal in-rv" style={d(2)}>
        <div className="sp-weeks" aria-hidden="true"><span>{L('الأسبوع', 'Week')}</span>{Array.from({ length: 8 }, (_, i) => <span key={i} className="num">{i + 1}</span>)}</div>
        <ol>{PLAN.map((p, i) => <li key={i} style={{ '--k': i } as CSSProperties}><span className="sp-cn"><b>{x(p.name)}</b><small className="num" dir="ltr">{p.n.map(n => n + '.0').join(' · ')}</small></span><span className="sp-track"><i className={`${p.tone || ''}${p.open ? ' open' : ''}`} style={{ insetInlineStart: `${p.from / 8 * 100}%`, width: `${(p.to - p.from) / 8 * 100}%` }}><em><span>{p.from + 1 === p.to ? L('الأسبوع', 'Week') : L('الأسابيع', 'Weeks')} </span>{p.from + 1 === p.to ? p.to : `${p.from + 1}–${p.to}`}</em></i></span></li>)}</ol>
      </div>
      <dl className="sp-limits">{LIMITS.map(([n, unit, text], i) => <div key={i} className="in-card in-rv" style={d(3 + i)}><dd><span className="num">{x(n)}</span> {x(unit)}</dd><dt>{x(text)}</dt></div>)}</dl>
      <p className="in-fine in-rv" style={d(7)}>{L('الأسابيع 1–4 كما وردت في الإجراء. الأسابيع 5–8 موضوعة وفق المدد المذكورة فيه. التنفيذ (15.0) والمتابعة الشهرية (16.0) يستمران بعد ذلك.', 'Weeks 1–4 are as the SOP gives them. Weeks 5–8 are placed from the durations it states. Delivery (15.0) and monthly tracking (16.0) continue afterwards.')}</p>
    </div></section>

    {/* 6 · where a gap sits, and why it happened */}
    <section data-scene="tracks" className="in-scene in-alt" aria-labelledby="sp-h-tracks"><div className="in-wrap">
      {head('tracks', L('قراءة الفجوة', 'Reading a gap'), L('أين تقع الفجوة؟ ولماذا؟', 'Where does the gap sit, and why?'))}
      <div className="sp-tracks">
        <div className="in-rv" style={d(2)}><h3><span className="sp-tag a">A</span>{L('رحلة دافع الضريبة', 'The taxpayer journey')}</h3>{line(TRACK_A, 'A')}</div>
        <div className="in-rv" style={d(3)}><h3><span className="sp-tag">B</span>{L('رحلة الطلب والموظف', 'The application and employee journey')}</h3>{line(TRACK_B, 'B')}<p className="sp-emp">{L('ومعها رحلة الموظف:', 'Together with the employee journey:')} {EMPLOYEE.map(x).join(L('، ', ', '))}.</p></div>
      </div>
      <div className="sp-why in-rv" style={d(4)}><h3>{L('ستة أسباب جذرية', 'Six root causes')}</h3><ul>{CAUSES.map((c, i) => <li key={i}>{x(c)}</li>)}</ul><p>{L('وصف العَرَض لا يكفي. سمِّ السبب وأثبته حتى تعالجه التوصية.', 'Describing the symptom is not enough. Name the cause and evidence it, so the recommendation treats it.')}</p></div>
      <p className="in-fine in-rv" style={d(5)}>{L(`من أصل ${SOP.subs.length} محورًا فرعيًا: ${trackCount('A')} على المسار A، و${trackCount('B')} على المسار B، و${trackCount('A+B')} على كليهما.`, `Of the ${SOP.subs.length} sub-pillars, ${trackCount('A')} sit on track A, ${trackCount('B')} on track B and ${trackCount('A+B')} on both.`)} <button type="button" className="sp-inline no-print" onClick={() => openPart('subs')}>{L('اعرض القائمة', 'See the list')}</button></p>
    </div></section>

    {/* 7 · the priority matrix, to try */}
    <section data-scene="priority" className="in-scene" aria-labelledby="sp-h-priority"><div className="in-wrap">
      {head('priority', L('الأولوية', 'Priority'), L('ما الذي نصلحه أولًا؟', 'What do we fix first?'))}
      <div className="sp-pri">
        <div className="sp-mx in-rv" style={d(2)} role="group" aria-label={L('مصفوفة الأولوية', 'Priority matrix')}>
          <span className="sp-ax">{L('النقاط المفقودة', 'Points lost')} \ {L('الجهد', 'Effort')}</span>{EFFORT.map(([a, b], i) => <span key={i} className="sp-ch"><b>{x(a)}</b><small>{x(b)}</small></span>)}
          {MATRIX.map((row, r) => [<span key={'r' + r} className="sp-rh"><b>{x(LOST[r])}</b></span>, ...row.map((c, k) => { const on = cell[0] === r && cell[1] === k; return <button key={r + '-' + k} type="button" className={`sp-cell p${c.level}${on ? ' on' : ''}`} aria-pressed={on} aria-label={`${c.level === 4 ? '–' : c.level} ${c.how ? x(c.how) : c.level === 4 ? L('تأجيل ومراجعة', 'defer and review') : ''} · ${L('النقاط المفقودة', 'Points lost')}: ${x(LOST[r])}, ${L('الجهد', 'Effort')}: ${x(EFFORT[k][0])}`} onClick={() => setCell([r, k])}><b className="num">{c.level === 4 ? '–' : c.level}</b>{' '}<small>{c.how ? x(c.how) : c.level === 4 ? L('تأجيل ومراجعة', 'defer and review') : ' '}</small></button> })])}
        </div>
        <div className="in-card sp-verdict in-rv" style={d(3)} aria-live="polite">
          <p className="in-ptag">{L('النقاط المفقودة', 'Points lost')}: {x(LOST[cell[0]])} · {L('الجهد', 'Effort')}: {x(EFFORT[cell[1]][0])}</p>
          <p className="sp-lv" key={level + '-' + cell.join()}>{levelName(level)}</p>
          <p>{seen && base.level > 1 ? L('ارتفعت مستوى واحدًا، لأن هذه المراحل هي الأكثر ظهورًا في الرصد الحكومي.', 'Moved up one level, because these stages are the most visible in government monitoring.') : base.how ? x(base.how).replace(/^./, c => c.toUpperCase()) + '.' : level === 4 ? L('تُراجع في الدورة التالية قبل أي عمل.', 'Looked at again before any work is started.') : L('تدخل خطة التحسين حسب ترتيبها.', 'Enters the enhancement plan in its order.')}</p>
          <label className="sp-check"><input type="checkbox" checked={seen} onChange={e => setSeen(e.target.checked)} /><span>{L('الفجوة على المسار A في مرحلة التسجيل أو الدفع أو المتابعة أو الشكوى', 'The gap is on track A, at the registration, payment, tracking or complaint stage')}</span></label>
          <p className="sp-dep"><Icon name="info" />{L('الفجوة التي تعتمد على جهة خارجية تُسجَّل اعتمادًا، لا بند تنفيذ.', 'A gap that depends on an external entity is recorded as a dependency, not a delivery item.')}</p>
        </div>
      </div>
      <p className="in-fine in-rv" style={d(4)}>{L('عالية: كود عالي الأثر أو عدة متطلبات. وتصبح المجموعة ذات أولوية إذا فقدت 60 نقطة أو أكثر، أو إذا تكررت من الدورة السابقة دون إجراء له مالك.', 'High: a high-impact code, or several requirements. A group of gaps becomes a priority theme when it loses 60 points or more, or repeats from the previous cycle without an owned action.')}</p>
    </div></section>

    {/* 8 · targets */}
    <section data-scene="targets" className="in-scene in-photo in-numbers" aria-labelledby="sp-h-targets">
      <div className="in-bg" aria-hidden="true"><img src={dunes} alt="" loading="lazy" decoding="async" /></div>
      <div className="in-wrap">{head('targets', L('مستهدفات الأداء', 'Performance targets'), L('كيف نعرف أن الإجراء يعمل', 'How we know the process works'))}
        <dl className="sp-targets">{SOP.targets.map(([p, v], i) => { const m = /^(\D*?)(\+?\d+%?)(.*)$/.exec(v)!; const unit = m[3].includes('percentage') ? L('نقاط مئوية', 'points') : m[3].includes('working') ? L('أيام عمل', 'working days') : ''; const pre = m[1].startsWith('Within') ? L('خلال', 'within') : m[1].trim()
          return <div key={i} className="in-rv" style={d(2 + i * .5)}><dd>{pre && <small>{pre}</small>}<span className="num" dir="ltr">{m[2]}</span>{unit && <small>{unit}</small>}</dd><dt>{x(p)}</dt></div> })}</dl></div>
    </section>

    {/* 9 · what if */}
    <section data-scene="whatif" className="in-scene" aria-labelledby="sp-h-whatif"><div className="in-wrap">
      {head('whatif', L('ماذا لو؟', 'What if?'), L('عندما لا تسير الأمور كما خُطّط لها', 'When things do not go to plan'))}
      <div className="sp-wi">
        <div className="sp-wl in-rv no-print" style={d(2)} role="group" aria-label={L('الحالات', 'Situations')}>{SOP.whatif.map(([a], i) => <button key={i} type="button" className={i === wi ? 'on' : ''} aria-pressed={i === wi} onClick={() => setWi(i)}>{x(a)}</button>)}</div>
        <div className="in-card sp-wa in-rv" style={d(3)} aria-live="polite"><div key={wi} className="in-pop"><p className="in-ptag">{x(SOP.whatif[wi][0])}</p><p className="sp-big">{x(SOP.whatif[wi][1])}</p></div></div>
      </div>
      <dl className="sp-wp">{SOP.whatif.map(([a, b], i) => <div key={i}><dt>{x(a)}</dt><dd>{x(b)}</dd></div>)}</dl>
    </div></section>

    {/* 10 · the whole document, searchable */}
    <section data-scene="all" data-free="" className="in-scene gd-all sp-all" aria-labelledby="sp-h-all"><div className="in-wrap">
      <div className="flex flex-wrap items-end gap-3 mb-4"><div className="flex-1 min-w-[16rem]"><p className="in-eyebrow">{L('المرجع الكامل', 'The full reference')}</p><h2 id="sp-h-all" className="in-h2 !mb-2">{L('الإجراء كاملًا', 'The full SOP')}</h2><p className="m-0 text-sm text-muted measure">{L('إدارة التقييم الذاتي لكود الإمارات وتحسين الخدمات بناءً على الفجوات', 'Manage UAE Code Self-Assessment and Gap-Driven Service Enhancement')} · <span className="num" dir="ltr">v{SOP_VERSION}</span> {L('مسودة', 'Draft')}</p></div>
        <FilterSearch value={q} onChange={setQ} /><button className="btn btn-sm" onClick={() => setOpen(open.size ? new Set() : new Set(shown.map(p => p.k)))}>{t(open.size ? 'gCloseAll' : 'gOpenAll')}</button></div>
      {shown.length === 0 ? <Empty icon="search" title={t('noMatches')} /> : (['steps', 'refs'] as const).map(g => { const list = shown.filter(p => p.group === g); return list.length > 0 && <div key={g} className="mb-5"><h3 className="sp-gh">{g === 'steps' ? L('الأنشطة', 'Activities') : L('المراجع', 'Reference')}</h3><div className="card overflow-hidden">{list.map(({ k }) => { const on = open.has(k); const n = g === 'steps' ? Number(k.slice(1)) : 0
        return <section key={k} id={'sop-' + k} className="guide-type sp-part" data-on={on || undefined}>
          <h4><button type="button" aria-expanded={on} aria-controls={'sop-b-' + k} onClick={() => flip(k)}>{n > 0 && <span className="sp-n">{no(n)}</span>}<span className="sp-pt">{x(partTitle(k))}</span><span className="sp-pw">{n > 1 ? who(n) : ''}</span><Icon name="chevronD" className="guide-chev" /></button></h4>
          {on && <div id={'sop-b-' + k} className="guide-body sp-body">{partBody(k)}</div>}
        </section> })}</div></div> })}
      <p className="in-fine">{L('النص العربي ترجمة أُعدّت لهذه الأداة، والنص الإنجليزي هو نص وثيقة الإجراء.', 'The English text is the SOP document’s. The Arabic is a translation made for this tool.')}</p>
    </div></section>

    {/* 11 · next steps */}
    <section data-scene="close" className="in-scene in-photo in-close" aria-labelledby="sp-h-close">
      <div className="in-bg" aria-hidden="true"><img src={grid} alt="" loading="lazy" decoding="async" /></div>
      <div className="in-wrap">
        <p className="in-eyebrow in-rv">{L('الخطوات التالية', 'Next steps')}</p>
        <h2 id="sp-h-close" className="in-h1">{words(L('كل فجوة لها مالك', 'Every gap has an owner'))}</h2>
        <p className="in-lead in-rv" style={d(2)}>{L('ابدأ من أكوادك، وقدّم أفضل دليل، واكتب ما الناقص. من هنا تبدأ خطة التحسين.', 'Start with your codes, bring the best evidence, and write down what is missing. That note is where the improvement plan begins.')}</p>
        <div className="in-actions in-rv no-print" style={d(3)}>
          <a className="in-btn in-btn-gold" href="#/my"><Icon name="tasks" />{t('myWork')}</a>
          <a className="in-btn" href="#/guide"><Icon name="info" />{t('guide')}</a>
          <a className="in-btn" href="#/ready"><Icon name="compass" />{t('ready')}</a>
          {isAdmin && <a className="in-btn" href="#/cycles"><Icon name="calendar" />{t('cycles')}</a>}
        </div>
        <p className="in-src in-rv" style={d(4)}>{L(`مصدر المحتوى: إجراء «إدارة التقييم الذاتي لكود الإمارات وتحسين الخدمات بناءً على الفجوات»، الإصدار ${SOP_VERSION} (مسودة). المالك: أحمد حلمي. قائد النتائج ومراجعة الإدارة: أبو المجد حمد. صور الأقمار الصناعية: تحتوي على بيانات «كوبرنيكوس سنتينل-2» معدّلة (2026).`, `Source: the SOP “Manage UAE Code Self-Assessment and Gap-Driven Service Enhancement”, v${SOP_VERSION} (draft). Owner: Ahmed Helmy. Results and Management Review Lead: Abu Almajd Hamad. Satellite pictures: contains modified Copernicus Sentinel-2 data (2026).`)}</p>
      </div>
    </section>
    <StoryChrome s={story} title={i => x(TITLES[SCENES[i]])} L={L} />
  </div>
}
