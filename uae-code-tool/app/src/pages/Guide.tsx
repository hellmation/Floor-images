import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { useApp } from '../store/state'
import type { Key } from '../i18n'
import { CRIT_TYPES, codesOfType, critCount, critType, type CritType, type Pair } from '../store/criteriaTypes'
import { codeById } from '../store/scoring'
import { Empty, StatusPill } from '../components/ui'
import { FilterSearch } from '../components/filters'
import { Icon } from '../components/icons'
import { norm } from '../components/Shell'
import { StoryChrome, reduced, useStory } from '../components/story'
import archive from '../assets/guide/archive.webp'
import cabinets from '../assets/guide/cabinets.webp'
import desk from '../assets/guide/desk.webp'
import tablet from '../assets/guide/tablet.webp'
import numbers from '../assets/guide/numbers.svg'
import datacenter from '../assets/guide/datacenter.webp'
import reception from '../assets/guide/reception.webp'
import entrance from '../assets/guide/entrance.webp'

/* Evidence guidelines: how to judge a requirement, then every type of monitoring criterion with the evidence that suits it.
 * Told as a sequence of scenes that can also be presented. Reading only: nothing here changes an answer or a score.
 * `#/guide?type=time` opens one type in the full list, which is where the label under a criterion leads.
 * The wording of the guidance and of the types is the wording already in the tool. The five families, the workshop plan and
 * the practice questions are an arrangement made for this page; none of it is text from the UAE Code. */
const SCENES = ['hero', 'steps', 'answers', 'parts', 'strength', 'map', 'families', 'quiz', 'workshop', 'all', 'close'] as const
type Scene = typeof SCENES[number]
const TITLES: Record<Scene, Pair> = {
  hero: ['البداية', 'Opening'], steps: ['خمس خطوات', 'Five steps'], answers: ['أي إجابة', 'Which answer'], parts: ['ثلاثة أمور', 'Three things'],
  strength: ['قوي أم ضعيف', 'Strong or weak'], map: ['الأنواع بالأرقام', 'The types in numbers'], families: ['خمس مجموعات', 'Five families'],
  quiz: ['جرّب بنفسك', 'Try it'], workshop: ['ورشة العمل', 'Workshop'], all: ['كل الأنواع', 'All the types'], close: ['الخطوات التالية', 'Next steps'],
}
const STEPS: Key[] = ['gStep1', 'gStep2', 'gStep3', 'gStep4', 'gStep5']
const ANSWERS = [['yes', 'gYes'], ['partial', 'gPartial'], ['no', 'gNo'], ['na', 'gNa']] as const
const PARTS: Key[] = ['evGuideSop', 'evGuideExec', 'evGuideMonitor']

/* photographs: Open Images, each listed there under Creative Commons Attribution 2.0 with its author and source page */
const CC = 'https://creativecommons.org/licenses/by/2.0/'
/* A picture is chosen by what its slide talks about: documents for paper evidence, a screen for what the customer sees,
 * charts and a watch for figures and time, the machines for what runs behind the service, a counter for field visits.
 * `by` + `page`: a credited photograph (CC BY 2.0). `own`: supplied by the project team, or drawn for this tool. */
type ShotInfo = { src: string; cap: Pair; by?: string; title?: string; page?: string; own?: Pair }
const SHOTS = {
  archive: { src: archive, cap: ['أرشيف', 'An archive'], by: 'Cofrin Library', title: '14', page: 'https://www.flickr.com/photos/cofrin_library/4093454459' },
  cabinets: { src: cabinets, cap: ['خزائن الملفات', 'Filing cabinets'], by: 'Phil Roeder', title: 'Moving Out', page: 'https://www.flickr.com/photos/tabor-roeder/16673695384' },
  desk: { src: desk, cap: ['نماذج ومستندات جاهزة للمراجعة', 'Forms and documents, ready for review'], own: ['صورة من فريق المشروع', 'Image supplied by the project team'] },
  tablet: { src: tablet, cap: ['الخدمة كما يراها المتعامل', 'A service as the customer sees it'], by: 'ITU Pictures', title: 'ITU 150 Platform.jpg', page: 'https://www.flickr.com/photos/itupictures/16695031612' },
  numbers: { src: numbers, cap: ['نسبة، وزمن، واتجاه، وصفر', 'A rate, a time, a trend and a zero'], own: ['رسم توضيحي بأرقام غير حقيقية', 'Illustration, not real figures'] },
  datacenter: { src: datacenter, cap: ['الأنظمة خلف الخدمة', 'The systems behind the service'], by: 'Ministerio TIC Colombia', title: 'Data Center', page: 'https://www.flickr.com/photos/ministerio_tic/6812435353' },
  reception: { src: reception, cap: ['عند مكتب الاستقبال في مركز الخدمة', 'At the reception desk of a service centre'], own: ['صورة توضيحية من فريق المشروع', 'Illustrative image supplied by the project team'] },
  entrance: { src: entrance, cap: ['مدخل مركز الهيئة', 'The entrance of an FTA centre'], own: ['صورة من فريق المشروع', 'Image supplied by the project team'] },
} satisfies Record<string, ShotInfo>
type Shot = keyof typeof SHOTS
const MOSAIC: Shot[][] = [['desk', 'numbers'], ['tablet', 'datacenter', 'reception']]

/* the seventeen types in five families, an arrangement made for this page */
const FAMILIES: { key: string; shot: Shot; name: Pair; about: Pair; types: string[] }[] = [
  { key: 'papers', shot: 'desk', name: ['على الورق', 'On paper'], about: ['أدلة تعيش في الملفات: الوثيقة المعتمدة، والنشاط الموثّق، والسجلّ، وتقرير التدريب.', 'Evidence that lives in files: the approved document, the documented activity, the register and the training report.'], types: ['record', 'log', 'doc', 'train'] },
  { key: 'seen', shot: 'tablet', name: ['ما يراه المتعامل', 'What the customer sees'], about: ['أدلة يراها المتعامل بنفسه: الشاشة، والمحتوى المنشور، وتطابق النسخ، وإتاحة الوصول للجميع.', 'Evidence the customer could see for themselves: the screen, the published content, the match between versions, and access for everyone.'], types: ['review', 'screen', 'compare', 'access'] },
  { key: 'numbers', shot: 'numbers', name: ['بالأرقام', 'By the numbers'], about: ['أدلة هي رقم: نسبة، أو زمن، أو عدد، أو صفر يجب أن يبقى صفرًا.', 'Evidence that is a figure: a rate, a time, a count, or a zero that must stay zero.'], types: ['percent', 'time', 'count', 'zero'] },
  { key: 'systems', shot: 'datacenter', name: ['خلف الخدمة', 'Behind the service'], about: ['أدلة من خلف الخدمة: هل تعمل عند اختبارها، وكيف تُحمى، وكيف أُعدّ النظام.', 'Evidence from behind the service: whether it works when tested, how it is protected, and how the system is set up.'], types: ['test', 'secure', 'system'] },
  { key: 'field', shot: 'reception', name: ['في الميدان', 'In the field'], about: ['أدلة تُجمع ميدانيًا: زيارة للمركز، أو تجربة متعامل.', 'Evidence gathered in person: a visit to the centre, or a customer’s experience.'], types: ['site', 'mystery'] },
]
const TYPE = Object.fromEntries(CRIT_TYPES) as Record<string, CritType>
const TOTAL = CRIT_TYPES.reduce((a, [k]) => a + critCount(k), 0)
const MAX = Math.max(...CRIT_TYPES.map(([k]) => critCount(k)))
const famCount = (f: typeof FAMILIES[number]) => f.types.reduce((a, k) => a + critCount(k), 0)

/* practice: four real monitoring criteria from the Code; the reader picks the evidence that fits. The answers are the tool's "best evidence" lines. */
const sample = (k: string) => { let best: { id: string; ar: string; en: string } | null = null
  for (const id of codesOfType(k)) for (const c of codeById.get(id)?.criteria ?? []) { if (critType(id, c.n)?.[0] !== k) continue
    if (c.text_en.length >= 45 && c.text_en.length <= 170 && (!best || c.text_en.length < best.en.length)) best = { id, ar: c.text_ar, en: c.text_en } }
  return best }
const QUIZ = ([['time', 'doc', 'screen'], ['screen', 'percent', 'record'], ['secure', 'train', 'compare'], ['record', 'test', 'count']] as const)
  .map(([right, a, b], i) => { const s = sample(right); const order = [[right, a, b], [a, right, b], [a, b, right], [b, right, a]][i]; return s ? { ...s, right: order.indexOf(right), options: order } : null })
  .filter((q): q is NonNullable<typeof q> => !!q)

const AGENDA: [number, Pair, Pair][] = [
  [5, ['البداية', 'Opening'], ['لماذا نحكم على الدليل بالطريقة نفسها', 'Why we judge evidence the same way']],
  [10, ['الحكم على المتطلب', 'Judging a requirement'], ['الخطوات الخمس، والإجابات الأربع، والأمور الثلاثة', 'The five steps, the four answers, the three things']],
  [10, ['الأنواع', 'The types'], ['المجموعات الخمس وأفضل دليل لكل نوع', 'The five families and the best evidence for each type']],
  [15, ['تطبيق عملي', 'Hands-on'], ['الأنشطة الثلاثة أدناه في مجموعات صغيرة', 'The three activities below, in small groups']],
  [5, ['الختام', 'Close'], ['الأسئلة، وأين تُحفظ الأدلة', 'Questions, and where evidence is kept']],
]
const ACTIVITIES: [Pair, Pair][] = [
  [['سمِّ النوع', 'Name the type'], ['افتح أحد أكواد إدارتك واقرأ معيار الرصد. ما نوعه؟ وما أفضل دليل له؟', 'Open one of your department’s codes and read the monitoring criterion. What type is it? What is its best evidence?']],
  [['قوي أم ضعيف؟', 'Strong or weak?'], ['خذ دليلًا موجودًا لديك. هل هو مؤرخ، ومن مصدر رسمي، ويغطي المعيار كاملًا؟', 'Take a piece of evidence you already have. Is it dated, from an official source, and does it cover the whole criterion?']],
  [['اكتب الملاحظة', 'Write the note'], ['اختر متطلبًا إجابته «جزئيًا»، واكتب في جملة واحدة ما الناقص حتى تعرف الإدارة ما ترسله.', 'Pick a requirement you would answer “Partial”. Write in one sentence what is missing, so the department knows what to send.']],
]

const typeInHash = () => new URLSearchParams(location.hash.split('?')[1] || '').get('type') || ''
const d = (i: number) => ({ '--i': i }) as CSSProperties

export default function Guide() {
  const { t, lang } = useApp(); const x = (p: Pair) => p[lang === 'ar' ? 0 : 1]; const L = (ar: string, en: string) => lang === 'ar' ? ar : en
  const asked = typeInHash(); const [q, setQ] = useState(''); const [open, setOpen] = useState<Set<string>>(() => new Set(asked ? [asked] : []))
  const [jump, setJump] = useState<{ k: string; n: number }>({ k: asked, n: 0 })
  const [k, setK] = useState(() => reduced() ? 1 : 0); const [counted, setCounted] = useState(false)
  const [picked, setPicked] = useState<Record<number, number>>({}); const [qi, setQi] = useState(0)
  const story = useStory({ scenes: SCENES, lang, pinned: { scene: 'families', count: FAMILIES.length }, onSeen: s => { if (s === 'map') setCounted(true) } })
  const { root, pin, present, pi } = story

  /* a type asked for by link, by a bar or by a card: opened in the full list and brought into view */
  useEffect(() => { if (jump.k) document.getElementById('type-' + jump.k)?.scrollIntoView({ block: 'center' }) }, [jump])
  const openType = (key: string) => { setQ(''); setOpen(s => new Set(s).add(key)); setJump(j => ({ k: key, n: j.n + 1 })) }
  /* the bars grow and their figures count up once, the first time they are seen */
  useEffect(() => { if (!counted || reduced()) return; let raf = 0; const t0 = performance.now(); const dur = 1400
    const tick = (now: number) => { const p = Math.min(1, (now - t0) / dur); setK(1 - Math.pow(1 - p, 3)); if (p < 1) raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf) }, [counted])
  useEffect(() => { const f = () => setK(1); window.addEventListener('beforeprint', f); return () => window.removeEventListener('beforeprint', f) }, [])

  const list = useMemo(() => CRIT_TYPES.filter(([, c]) => !q || norm([c.name, c.what, c.best, c.also, c.not, c.check].flat().join(' ')).includes(norm(q))), [q])
  const flip = (key: string) => setOpen(s => { const n = new Set(s); if (!n.delete(key)) n.add(key); return n })
  const printAll = () => { setOpen(new Set(CRIT_TYPES.map(([key]) => key))); setTimeout(() => window.print(), 250) }
  const words = (text: string) => text.split(' ').map((w, i) => <span key={i}><span className="in-w" style={{ '--w': i } as CSSProperties}>{w}</span>{' '}</span>)
  const head = (id: Scene, eyebrow: string, title: string) => <><p className="in-eyebrow in-rv">{eyebrow}</p><h2 id={'gd-h-' + id} className="in-h2 in-rv" style={d(1)}>{title}</h2></>
  const num = (n: number) => Math.round(n * k).toLocaleString('en-US')
  const F = FAMILIES[pi]; const shot: ShotInfo = SHOTS[F.shot]
  const score = QUIZ.filter((qz, i) => picked[i] === qz.right).length; const Q = QUIZ[qi]; const got = picked[qi]; const done = got !== undefined

  return <div ref={root} tabIndex={-1} className={`intro guide-story${present ? ' in-present' : ''}`} style={story.style} aria-label={present ? L('وضع العرض', 'Presenter view') : undefined} role={present ? 'region' : undefined}>
    {/* 1 · opening */}
    <section data-scene="hero" className="in-scene in-photo in-hero gd-hero" aria-labelledby="gd-h-hero">
      <div className="in-bg gd-soft" aria-hidden="true"><img src={archive} alt="" decoding="async" /></div>
      <div className="in-wrap gd-hero-g">
        <div className="in-hero-t">
          <p className="in-eyebrow in-rv"><Icon name="sparkle" />{t('guidance')} · {L('مادة ورشة العمل', 'Workshop material')}</p>
          <h1 id="gd-h-hero" className="in-h1">{words(t('guide'))}</h1>
          <p className="in-lead in-rv" style={d(2)}>{t('guideSub')}</p>
          <dl className="gd-facts in-rv" style={d(3)}><div><dd className="num">{CRIT_TYPES.length}</dd><dt>{L('نوعًا من معايير الرصد', 'types of monitoring criteria')}</dt></div><div><dd className="num">{TOTAL}</dd><dt>{L('معيار رصد في الكود', 'monitoring criteria in the Code')}</dt></div><div><dd className="num">{FAMILIES.length}</dd><dt>{L('مجموعات', 'families')}</dt></div></dl>
          <div className="in-actions in-rv no-print" style={d(4)}>
            <button type="button" className="in-btn in-btn-gold" onClick={story.enter}><svg viewBox="0 0 24 24" aria-hidden="true" className="ico-mirror"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>{L('ابدأ الجلسة', 'Start the session')}</button>
            <button type="button" className="in-btn" onClick={() => story.goScene(SCENES.indexOf('all'))}><Icon name="search" />{L('ابحث عن نوع', 'Find a type')}</button>
            <button type="button" className="in-btn" onClick={printAll}><Icon name="print" />{L('اطبع الإرشادات', 'Print the guidelines')}</button>
          </div>
        </div>
        <div className="gd-mosaic" aria-hidden="true">{MOSAIC.map((col, c) => <div key={c}>{col.map((s, i) => <figure key={s} className="gd-tile" style={{ '--t': c + i * 2, '--sh': `${-60 - (c + i * 2) * 34}px` } as CSSProperties}><img src={SHOTS[s].src} alt="" decoding="async" /></figure>)}</div>)}</div>
      </div>
    </section>

    {/* 2 · five steps */}
    <section data-scene="steps" className="in-scene" aria-labelledby="gd-h-steps"><div className="in-wrap">
      {head('steps', L('الطريقة', 'The method'), t('gHow'))}
      <ol className="gd-path">{STEPS.map((key, i) => <li key={key} className="in-rv" style={d(2 + i)}><span className="gd-node num" aria-hidden="true">{i + 1}</span><p>{t(key)}</p></li>)}</ol>
    </div></section>

    {/* 3 · the four answers */}
    <section data-scene="answers" className="in-scene in-alt" aria-labelledby="gd-h-answers"><div className="in-wrap">
      {head('answers', L('الإجابة', 'The answer'), t('gAnswer'))}
      <div className="in-g4 in-gap">{ANSWERS.map(([s, key], i) => <div key={s} className={`in-card gd-ans ${s} in-rv`} style={d(2 + i)}><StatusPill status={s} /><p>{t(key)}</p></div>)}</div>
    </div></section>

    {/* 4 · three things the evidence proves */}
    <section data-scene="parts" className="in-scene in-photo in-quote" aria-labelledby="gd-h-parts">
      <div className="in-bg gd-soft" aria-hidden="true"><img src={cabinets} alt="" loading="lazy" decoding="async" /></div>
      <div className="in-wrap">
        <p className="in-eyebrow in-rv">{t('whatIsEvidence')}</p>
        <h2 id="gd-h-parts" className="in-h1">{words(L('ثلاثة أمور يثبتها الدليل', 'Three things the evidence proves'))}</h2>
        <p className="in-lead in-rv" style={d(2)}>{t('evidenceGuideIntro')}</p>
        <div className="in-g3 in-gap">{PARTS.map((key, i) => <div key={key} className="in-card in-glass in-rv" style={d(3 + i)}><span className="in-badge num" aria-hidden="true">{i + 1}</span><p className="gd-part">{t(key)}</p></div>)}</div>
        <p className="gd-not in-rv" style={d(6)}><Icon name="alert" />{t('evGuideNot')}</p>
      </div>
    </section>

    {/* 5 · strong or weak, and protecting the data */}
    <section data-scene="strength" className="in-scene" aria-labelledby="gd-h-strength"><div className="in-wrap">
      {head('strength', L('الجودة', 'Quality'), t('gStrength'))}
      <div className="gd-scale">
        <div className="in-card gd-strong in-rv" style={d(2)}><h3><Icon name="checkCircle" />{t('rateStrong')}</h3><p>{t('gStrong')}</p></div>
        <div className="in-card gd-weak in-rv" style={d(3)}><h3><Icon name="x" />{t('rateWeak')}</h3><p>{t('gWeak')}</p></div>
      </div>
      <div className="in-card gd-privacy in-rv" style={d(4)}><span className="gd-shield" aria-hidden="true"><Icon name="shield" /></span><div><h3>{t('gPrivacy')}</h3><p>{t('gPrivacyText')}</p></div></div>
    </div></section>

    {/* 6 · the types in numbers */}
    <section data-scene="map" className="in-scene in-alt" aria-labelledby="gd-h-map"><div className="in-wrap">
      {head('map', L('الأنواع بالأرقام', 'The types in numbers'), L(`${CRIT_TYPES.length} نوعًا، ${TOTAL} معيار رصد`, `${CRIT_TYPES.length} types, ${TOTAL} monitoring criteria`))}
      <p className="gd-hint in-rv" style={d(2)}>{L('عدد معايير الرصد من كل نوع في الكود. اختر نوعًا لفتحه.', 'How many monitoring criteria of each type the Code holds. Choose a type to open it.')}</p>
      <ol className="gd-bars in-rv" style={d(3)}>{CRIT_TYPES.map(([key, c], i) => { const n = critCount(key)
        return <li key={key}><button type="button" onClick={() => openType(key)} title={L(`${n} معيارًا في ${codesOfType(key).length} كودًا`, `${n} criteria in ${codesOfType(key).length} codes`)}>
          <span className="gd-bn">{x(c.name)}</span><span className="gd-bt" aria-hidden="true"><i style={{ width: `${n / MAX * 100}%`, '--b': i } as CSSProperties} /></span><span className="gd-bv num">{num(n)}</span></button></li> })}</ol>
    </div></section>

    {/* 7 · five families: the stage stays in place while the scroll walks through them */}
    <section ref={pin} data-scene="families" className="in-scene in-pin gd-pin" aria-labelledby="gd-h-families"><div className="in-stage gd-stage">
      <div className="in-stage-h">{head('families', L('أنواع المعايير', 'Types of criteria'), L('خمس مجموعات من الأدلة', 'Five families of evidence'))}
        <div className="gd-tabs in-rv no-print" style={d(2)} role="group" aria-label={L('المجموعات', 'Families')}>{FAMILIES.map((f, i) => <button key={f.key} type="button" className={i === pi ? 'on' : ''} aria-pressed={i === pi} onClick={() => story.pick(i)}><span className="num">{i + 1}</span>{x(f.name)}</button>)}</div></div>
      <figure className="gd-shot in-rv" style={d(3)}>{FAMILIES.map((f, i) => <img key={f.key} src={SHOTS[f.shot].src} alt="" className={i === pi ? 'on' : ''} loading="lazy" decoding="async" />)}
        <figcaption><b>{x(shot.cap)}</b><span>{shot.own ? x(shot.own) : `${L('الصورة', 'Photo')}: ${shot.by} · CC BY 2.0`}</span></figcaption></figure>
      <div className="in-ppanel-w in-rv" style={d(4)} aria-live="polite">
        <div key={F.key} className="in-ppanel gd-fam">
          <p className="in-ptag">{L('المجموعة', 'Family')} <span className="num">{pi + 1}</span> {L('من', 'of')} <span className="num">{FAMILIES.length}</span> · <span className="num">{famCount(F)}</span> {L('معيارًا', 'criteria')}</p>
          <h3>{x(F.name)}</h3>
          <p className="in-pdesc">{x(F.about)}</p>
          <ul className="gd-types">{F.types.map((key, i) => <li key={key} style={{ '--i': i } as CSSProperties}><button type="button" onClick={() => openType(key)}><span className="gd-tn"><b>{x(TYPE[key].name)}</b><span className="num">{critCount(key)}</span></span><span className="gd-tb">{x(TYPE[key].best)}</span></button></li>)}</ul>
        </div>
        <div className="in-pticks" aria-hidden="true">{FAMILIES.map((f, i) => <i key={f.key} className={i <= pi ? 'on' : ''} />)}</div>
      </div>
    </div></section>

    {/* 8 · practice with real criteria */}
    <section data-scene="quiz" className="in-scene" aria-labelledby="gd-h-quiz"><div className="in-wrap">
      {head('quiz', L('جرّب بنفسك', 'Try it'), L('أي دليل يناسب هذا المعيار؟', 'Which evidence fits this criterion?'))}
      <div className="gd-q in-rv" style={d(2)}>
        <div key={Q.id} className="in-card gd-qc">
          <p className="in-ptag">{L('السؤال', 'Question')} <span className="num">{qi + 1}</span> {L('من', 'of')} <span className="num">{QUIZ.length}</span> · {L('معيار رصد من الكود', 'a monitoring criterion from the Code')}</p>
          <blockquote>{lang === 'ar' ? Q.ar : Q.en}</blockquote>
          <a className="in-link no-print" href={'#/code/' + Q.id}>{L('الكود', 'Code')} <span className="num">{Q.id}</span><Icon name="arrowR" className="ico-mirror" /></a>
        </div>
        <fieldset key={'o' + Q.id} className={`in-card in-qz gd-qo${done ? (got === Q.right ? ' ok' : ' no') : ''}`}><legend>{L('اختر أفضل دليل', 'Choose the best evidence')}</legend>
          <div className="in-opts">{Q.options.map((o, j) => <button key={o} type="button" aria-pressed={got === j} disabled={done} className={done ? (j === Q.right ? 'right' : j === got ? 'wrong' : '') : ''} onClick={() => setPicked(p => ({ ...p, [qi]: j }))}>{done && j === Q.right && <Icon name="check" />}{done && j === got && j !== Q.right && <Icon name="x" />}{x(TYPE[o].best)}</button>)}</div>
          <p className="in-why" role="status">{done ? <><b>{got === Q.right ? L('صحيح.', 'Correct.') : L('ليس تمامًا.', 'Not quite.')}</b> {x(TYPE[Q.options[Q.right]].name)}: {x(TYPE[Q.options[Q.right]].what)}</> : ''}</p>
          <div className="gd-qnav no-print"><span className="gd-score" role="status"><b className="num">{score}</b> {L('صحيحة من', 'correct of')} <span className="num">{QUIZ.length}</span></span>
            {qi < QUIZ.length - 1 ? <button type="button" className="in-btn in-btn-line" disabled={!done} onClick={() => setQi(qi + 1)}>{L('السؤال التالي', 'Next question')}<Icon name="arrowR" className="ico-mirror" /></button>
              : <button type="button" className="in-btn in-btn-line" disabled={!done} onClick={() => { setPicked({}); setQi(0) }}><Icon name="refresh" />{L('ابدأ من جديد', 'Start again')}</button>}</div>
        </fieldset>
      </div>
      <p className="in-fine in-rv" style={d(3)}>{L('المعايير من نص الكود. الخيارات هي «أفضل دليل» المقترح لكل نوع في هذه الأداة.', 'The criteria are from the Code. The choices are the “best evidence” this tool suggests for each type.')}</p>
    </div></section>

    {/* 9 · workshop */}
    <section data-scene="workshop" className="in-scene in-alt" aria-labelledby="gd-h-workshop"><div className="in-wrap">
      {head('workshop', L('ورشة العمل', 'Workshop'), L('حوّل الإرشادات إلى تمرين', 'Turn the guidelines into practice'))}
      <div className="in-ws">
        <div className="in-card in-rv" style={d(2)}><h3>{L('خطة مقترحة لخمس وأربعين دقيقة', 'A suggested 45-minute plan')}</h3>
          <ol className="in-agenda">{AGENDA.map(([m, h, b], i) => <li key={i}><span className="in-min"><b className="num">{m}</b> {L('د', 'min')}</span><div><b>{x(h)}</b><p>{x(b)}</p></div></li>)}</ol></div>
        <div className="in-acts">{ACTIVITIES.map(([h, b], i) => <div key={i} className="in-card in-rv" style={d(3 + i)}><span className="in-no num" aria-hidden="true">{L('نشاط', 'Activity')} {i + 1}</span><h3>{x(h)}</h3><p>{x(b)}</p></div>)}</div>
      </div>
      <p className="in-fine in-rv" style={d(6)}>{L('خطة الورشة والأنشطة والمجموعات الخمس ترتيب أُعدّ لهذه الصفحة، وليست من نص كود الإمارات.', 'The workshop plan, the activities and the five families are an arrangement made for this page; they are not text from the UAE Code.')}</p>
    </div></section>

    {/* 10 · every type, searchable */}
    <section data-scene="all" data-free="" className="in-scene gd-all" aria-labelledby="gd-h-all"><div className="in-wrap">
      <div className="flex flex-wrap items-end gap-3 mb-4"><div className="flex-1 min-w-[16rem]"><p className="in-eyebrow">{L('المرجع الكامل', 'The full reference')}</p><h2 id="gd-h-all" className="in-h2 !mb-2">{t('gTypes')}</h2><p className="m-0 text-sm text-muted measure">{t('gTypesHint')}</p></div>
        <FilterSearch value={q} onChange={setQ} /><button className="btn btn-sm" onClick={() => setOpen(open.size ? new Set() : new Set(list.map(([key]) => key)))}>{t(open.size ? 'gCloseAll' : 'gOpenAll')}</button></div>
      {list.length === 0 ? <Empty icon="search" title={t('noMatches')} /> : <div className="card overflow-hidden">{list.map(([key, c]) => { const on = open.has(key)
        return <section key={key} id={'type-' + key} className="guide-type" data-on={on || undefined}>
          <h3><button type="button" aria-expanded={on} aria-controls={'type-body-' + key} onClick={() => flip(key)}><span className="guide-name">{x(c.name)}</span><span className="guide-best"><b>{t('critBest')}:</b> {x(c.best)}</span><span className="num text-muted text-sm shrink-0">{t('gCriteria')}: {critCount(key)}</span><Icon name="chevronD" className="guide-chev" /></button></h3>
          {on && <div id={'type-body-' + key} className="guide-body"><p>{x(c.what)}</p>
            <dl><div><dt>{t('critAlso')}</dt><dd>{x(c.also)}</dd></div><div><dt>{t('critNot')}</dt><dd>{x(c.not)}</dd></div><div><dt>{t('critCheck')}</dt><dd>{x(c.check)}</dd></div></dl>
            <div className="text-sm text-muted mb-1.5">{t('gCodes')}</div><div className="flex flex-wrap gap-1.5">{codesOfType(key).map(id => <a key={id} className="code-id no-underline" href={'#/code/' + id}>{id}</a>)}</div></div>}
        </section> })}</div>}
    </div></section>

    {/* 11 · next steps */}
    <section data-scene="close" className="in-scene in-photo in-close" aria-labelledby="gd-h-close">
      <div className="in-bg gd-soft" aria-hidden="true"><img src={archive} alt="" loading="lazy" decoding="async" /></div>
      <div className="in-wrap gd-close-g"><div>
        <p className="in-eyebrow in-rv">{L('الخطوات التالية', 'Next steps')}</p>
        <h2 id="gd-h-close" className="in-h1">{words(L('دليل قوي، من أول مرة', 'Strong evidence, first time'))}</h2>
        <p className="in-lead in-rv" style={d(2)}>{L('اعرف نوع المعيار، وقدّم أفضل دليل له، واحفظه في مجلد الكود.', 'Know the type of the criterion, bring its best evidence, and keep it in the code’s folder.')}</p>
        <div className="in-actions in-rv no-print" style={d(3)}>
          <a className="in-btn in-btn-gold" href="#/ready"><Icon name="compass" />{t('ready')}</a>
          <a className="in-btn" href="#/intro"><Icon name="sparkle" />{t('intro')}</a>
          <a className="in-btn" href="#/browse"><Icon name="book" />{L('تصفّح الكود', 'Browse the code')}</a>
        </div>
        <p className="in-src gd-credits in-rv" style={d(4)}>{L('الصور من مجموعة Open Images، وهي مدرجة فيها برخصة المشاع الإبداعي «نَسب المصنّف 2.0»، وقد قُصّت وحُسّن تباينها قليلًا: ', 'Photographs from the Open Images set, listed there under the Creative Commons Attribution 2.0 licence; cropped and lightly colour-graded: ')}
          {(Object.values(SHOTS) as ShotInfo[]).filter(s => s.page).map((s, i) => <span key={s.page}>{i ? '; ' : ''}<a href={s.page} target="_blank" rel="noopener noreferrer">“{s.title}”</a> {L('تصوير', 'by')} {s.by}</span>)}. <a href={CC} target="_blank" rel="noopener noreferrer">CC BY 2.0</a>. {L('صور مكتب الاستقبال، والمكتب والنماذج، ومدخل الهيئة مقدَّمة من فريق المشروع. رسم الأرقام أُعدّ لهذه الأداة وأرقامه غير حقيقية.', 'The reception, desk and entrance images were supplied by the project team. The figures graphic was drawn for this tool; its numbers are not real.')}</p>
      </div>
        <figure className="gd-door in-rv" style={d(2)}><img src={entrance} alt={x(SHOTS.entrance.cap)} loading="lazy" decoding="async" /><figcaption>{x(SHOTS.entrance.cap)}</figcaption></figure>
      </div>
    </section>

    <StoryChrome s={story} title={i => x(TITLES[SCENES[i]])} L={L} />
  </div>
}
