import { useState } from 'react'
import { useApp } from '../store/state'
import { Icon } from '../components/icons'
import { readList, writeList } from '../store/local'
import pdfData from '../assets/docs/assessment-readiness-guide.pdf'

/* The Assessment Readiness Guide (five-page PDF) as a page of the tool. Wording follows the PDF in each language;
 * a few lines the PDF gives in one language only are translated here (marked `tr`). The "In this tool" notes are ours. */
type Pair = readonly [string, string]
const QUESTIONS: Pair[] = [['«متى راجعتم هذا النهج آخر مرة؟»', '“When did you last review this approach?”'], ['«ما الذي تغيّر بعد المراجعة؟»', '“What changed after the review?”'], ['«أعطني مثالًا من الشهر الماضي.»', '“Give me an example from last month.”']]
const ALIGN: [Pair, Pair][] = [
  [['هل يمكن تتبّع الخيط الذهبي؟', 'Can we trace the golden thread?'], ['من الرؤية إلى عمل الموظف', 'Vision → objectives → initiatives → KPIs → daily work']],
  [['هل الإجابات متوافقة؟', 'Are the answers aligned?'], ['القيادة، الإدارة الوسطى، الخط الأمامي', 'Leadership, middle management, front line']],
  [['هل الملف والعرض والواقع شيء واحد؟', 'Are the submission, presentation and reality one thing?'], ['رقم واحد مختلف يكفي للتحقق من كل الأرقام', 'One differing figure means every figure gets checked']],
  [['هل الملف مبني بمنطق المقيّم؟', 'Is it built the way an assessor thinks?'], ['من النهج إلى التطبيق إلى التحسين إلى النتيجة', 'Approach → deployment → refinement → results']],
]
const THREAD: Pair[] = [['الرؤية', 'Vision'], ['الأهداف', 'Objectives'], ['المبادرات', 'Initiatives'], ['المؤشرات', 'KPIs'], ['العمل اليومي', 'Daily work']]   // tr (Arabic)
const ANGLES: [Pair, Pair][] = [   // tr (English questions)
  [['الملاءمة', 'Relevance'], ['هل يقيس ما يهم أصحاب المصلحة فعلًا؟', 'Does it measure what really matters to stakeholders?']],
  [['الاتجاه', 'Trend'], ['ثلاث سنوات من التحسّن، أم لقطة واحدة جيدة؟', 'Three years of improvement, or one good snapshot?']],
  [['المستهدف', 'Target'], ['هل كان طموحًا ومبنيًا على منطق؟', 'Was it ambitious and based on sound reasoning?']],
  [['المقارنة', 'Comparison'], ['بمن قارنتم أنفسكم؟', 'Who did you compare yourselves with?']],
  [['العلاقة السببية', 'Causality'], ['هل تستطيعون إثبات أن النتيجة تحققت بسبب ما فعلتموه؟', 'Can you prove the result was achieved because of what you did?']],
]
const STORY: Pair[] = [['التحدي', 'Challenge'], ['النهج', 'Approach'], ['التطبيق', 'Deployment'], ['النتيجة', 'Result'], ['الأثر', 'Impact']]
const LENSES: [Pair, Pair][] = [[['التقييم', 'Assessment'], ['لمعرفة خط الأساس', 'to establish the baseline']], [['الكوتشنج', 'Coaching'], ['لإخراج ما لم يُقل', 'to draw out what was not said']], [['التدريب', 'Training'], ['لجاهزية أقوى', 'for stronger readiness']]]
const LEADERS: Pair[] = [['تتبّعوا الخيط الذهبي من الرؤية إلى عمل كل موظف.', 'Trace the golden thread from vision to each employee’s daily work.'], ['تأكدوا أن الملف والعرض والواقع شيء واحد.', 'Confirm the submission, presentation and reality are one thing.'], ['اقرؤوا كل رقم من الزوايا الخمس، وأثبتوا العلاقة السببية.', 'Read every number from the five angles, and evidence causality.']]
const TEAMS: Pair[] = [['اعرف كيف يرتبط عملك بأهداف المؤسسة.', 'Know how your work connects to the organisation’s goals.'], ['جهّز مثالًا من الشهر الماضي.', 'Have an example ready from last month.'], ['اروِ إنجازك من التحدي إلى الأثر.', 'Tell your achievement from challenge to impact.']]
/** What an assessor may ask, for the reminder card on Home. */
export const ASSESSOR_ASKS: Pair[] = [...QUESTIONS, ['«كيف يرتبط عملك بأهداف المؤسسة؟»', '“How does your work connect to the organisation’s goals?”']]

/** A smooth curve through the given points (Catmull-Rom turned into cubic Béziers). */
function curve(p: [number, number][]) { let d = `M${p[0][0]},${p[0][1]}`
  for (let i = 0; i < p.length - 1; i++) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], e = p[Math.min(p.length - 1, i + 2)]
    d += ` C${(b[0] + (c[0] - a[0]) / 6).toFixed(1)},${(b[1] + (c[1] - a[1]) / 6).toFixed(1)} ${(c[0] - (e[0] - b[0]) / 6).toFixed(1)},${(c[1] - (e[1] - b[1]) / 6).toFixed(1)} ${c[0]},${c[1]}` }
  return d }
const PTS: [number, number][] = [[-20, 214], [70, 196], [170, 112], [270, 168], [372, 96], [462, 52]]
/** The golden thread: one line through five points, from the vision to daily work. Decoration only. */
function ThreadArt() {
  return <svg className="rg-art ico-mirror" viewBox="0 0 520 260" aria-hidden="true" focusable="false">
    <defs><pattern id="rg-dots" width="26" height="26" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.2" fill="var(--line-2)" /></pattern>
      <linearGradient id="rg-fade" x1="0" x2="1"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".35" stopColor="#fff" /><stop offset="1" stopColor="#fff" /></linearGradient><mask id="rg-mask"><rect width="520" height="260" fill="url(#rg-fade)" /></mask></defs>
    <g mask="url(#rg-mask)"><rect width="520" height="260" fill="url(#rg-dots)" />
      {[58, 40, 24].map(r => <circle key={r} cx="462" cy="52" r={r} fill="none" stroke="var(--accent)" strokeOpacity={r === 24 ? .5 : .22} strokeWidth="1.2" />)}
      <path d={curve(PTS.map(([x, y]) => [x, y + 16] as [number, number]))} fill="none" stroke="var(--accent)" strokeOpacity=".3" strokeWidth="1.5" strokeDasharray="2 7" strokeLinecap="round" />
      <path d={curve(PTS)} fill="none" stroke="var(--accent)" strokeWidth="2.6" strokeLinecap="round" />
      {PTS.slice(1).map(([x, y], i) => i === 4 ? <circle key={i} cx={x} cy={y} r="9" fill="var(--accent-ink)" stroke="var(--surface)" strokeWidth="3" /> : <circle key={i} cx={x} cy={y} r="6.5" fill="var(--surface)" stroke="var(--accent)" strokeWidth="2.6" />)}</g>
  </svg>
}

export default function Ready() {
  const { lang, user } = useApp(); const x = (p: Pair) => p[lang === 'ar' ? 0 : 1]; const L = (ar: string, en: string) => lang === 'ar' ? ar : en
  const key = 'uae-code-tool:ready:' + user!.id
  const [done, setDone] = useState<Set<string>>(() => new Set(readList(key)))
  const flip = (id: string) => setDone(s => { const n = new Set(s); if (!n.delete(id)) n.add(id); writeList(key, [...n]); return n })
  const count = (p: string, n: number) => Array.from({ length: n }, (_, i) => p + i).filter(id => done.has(id)).length
  const check = (id: string, title: string, sub?: string) => <label key={id} className="rg-check"><input type="checkbox" checked={done.has(id)} onChange={() => flip(id)} /><span><b>{title}</b>{sub && <small>{sub}</small>}</span></label>
  const tally = (p: string, n: number) => <span className="rg-tally num" aria-label={L(`تم ${count(p, n)} من ${n}`, `${count(p, n)} of ${n} done`)}>{count(p, n)}/{n}</span>
  const bridge = (href: string, link: string, children: string) => <p className="rg-bridge no-print"><Icon name="link" className="shrink-0 mt-0.5" /><span><b>{L('في هذه الأداة', 'In this tool')}: </b>{children} <a href={href}>{link}</a></span></p>
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const savePdf = () => { const bin = atob(pdfData.slice(pdfData.indexOf(',') + 1)); const buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i)
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/pdf' })); a.download = 'Assessment-Readiness-Guide.pdf'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) }
  const total = count('l', 3) + count('t', 3)
  return <div className="rg">
    <header className="rg-hero">
      <div className="min-w-0">
        <div className="eyebrow">{L('الإرشادات · دليل الجاهزية للتقييم', 'Guidance · Assessment readiness guide')}</div>
        <h1>{L('أغلب المؤسسات لا تخسر لأنها ضعيفة.', 'Most organisations do not lose because they are weak.')}<em>{L('تخسر لأنها تدخل التقييم دون جاهزية.', 'They lose because they enter the assessment without readiness.')}</em></h1>
        <p className="page-sub">{L('لقادة الإدارات وفرقهم', 'For department leaders and their teams')}</p>
        <div className="flex flex-wrap gap-2 mt-5 no-print">
          <button type="button" className="btn btn-primary" onClick={() => go('rg-check')}><Icon name="checkCircle" />{L('الفحص السريع', 'Quick check')} <span className="num">{total}/6</span></button>
          <button type="button" className="btn" onClick={() => window.print()}><Icon name="print" />{L('طباعة / حفظ PDF', 'Print / save as PDF')}</button>
          <button type="button" className="btn" onClick={savePdf}><Icon name="download" />{L('الملف الأصلي (PDF)', 'Original PDF')}</button>
        </div>
      </div>
      <ThreadArt />
    </header>

    <div className="grid gap-4 lg:grid-cols-2">
      <section className="card pad rg-scene">
        <div className="rg-time display num" dir="ltr">09:00</div>
        <p>{L('فريق التقييم يدخل المؤسسة. الملف ممتاز. العرض أنيق. المؤشرات خضراء. ثم يسأل المقيّم موظفًا في الخط الأمامي:', 'The assessment team walks in. The submission is excellent. The indicators are green. Then a frontline employee is asked:')}</p>
        <p className="rg-quote">{x(ASSESSOR_ASKS[3])}</p>
        <p className="rg-silence display">{L('صمت.', 'Silence.')}</p>
      </section>
      <section className="card pad rg-truth">
        <div className="eyebrow">{L('الحقيقة التي لا يقولها أحد', 'The truth no one tells you')}</div>
        <p className="display">{L('المقيّم لا يقيّم ما كتبتَه.', 'Assessors do not assess what you wrote.')} <em>{L('يقيّم المسافة بين ما كتبتَه وما هو قائم فعلًا.', 'They assess the distance between what you wrote and what actually exists.')}</em></p>
      </section>
    </div>

    <div className="rg-head"><h2 className="sec-title !m-0">{L('أربعة أسباب تخسر بها المؤسسات', 'Four reasons organisations lose')}</h2>
      <div className="flex flex-wrap gap-1.5 no-print">{[1, 2, 3, 4].map(n => <button key={n} type="button" className="btn btn-sm" onClick={() => go('rg-' + n)} aria-label={L(`السبب ${n}`, `Reason ${n}`)}><span className="num">{n}</span></button>)}
        <button type="button" className="btn btn-sm" onClick={() => go('rg-lens')}>{L('العدسات الثلاث', 'The three lenses')}</button><button type="button" className="btn btn-sm" onClick={() => go('rg-check')}>{L('الفحص السريع', 'Quick check')}</button></div></div>

    <section id="rg-1" className="card pad rg-reason">
      <div><div className="rg-n display num">1</div><h3>{L('أنتم تعملون للجائزة... لا بالتميز والريادة', 'You work for the award, not through excellence and leadership')}</h3></div>
      <div><p className="rg-lead">{L('والمقيّم يكتشف ذلك بثلاثة أسئلة فقط:', 'An assessor sees through it with three questions:')} {tally('q', 3)}</p>
        <div className="rg-checks">{QUESTIONS.map((q, i) => check('q' + i, x(q)))}</div>
        <p className="rg-say">{L('التميز والريادة ليس مشروعًا موسميًا. هو طريقة عمل يومية، والجائزة فقط تكشفها.', 'Excellence and leadership are not a seasonal project. They are a daily way of working, and the award simply reveals it.')}</p>
        {bridge("#/evidence", L('افتح أرشيف الأدلة', 'Open the evidence archive'), L('أرشيف الأدلة يعرض تاريخ إضافة كل ملف، فترى أي الأكواد لديها دليل حديث.', 'The evidence archive shows the date each file was added, so you can see which codes have recent evidence.'))}</div>
    </section>

    <section id="rg-2" className="card pad rg-reason">
      <div><div className="rg-n display num">2</div><h3>{L('مؤسستكم تروي أكثر من قصة', 'Your organisation tells more than one story')}</h3>
        <p className="rg-side">{L('التوافق هو أول ما يختبره المقيّم، وأصدق مؤشر على النضج.', 'Alignment is the first thing an assessor tests, and the most honest sign of maturity.')}</p></div>
      <div><ol className="rg-thread" aria-label={L('الخيط الذهبي', 'The golden thread')}>{THREAD.map(p => <li key={p[1]}><span>{x(p)}</span></li>)}</ol>
        <div className="rg-checks">{ALIGN.map(([q, s], i) => check('a' + i, x(q), x(s)))}</div>
        {bridge("#/brief", L('افتح موجز الإدارة', 'Open the management brief'), L('موجز الإدارة ولوحة المؤشرات يقرآن البيانات نفسها، فالأرقام التي تعرضها هي الأرقام المسجّلة.', 'The management brief and the dashboard read the same data, so the figures you present are the figures on record.'))}</div>
    </section>

    <section id="rg-3" className="card pad rg-reason">
      <div><div className="rg-n display num">3</div><h3>{L('أرقامكم جميلة... لكنها لا تثبت شيئًا', 'Your numbers look good, but prove nothing')}</h3>
        <p className="rg-side">{L('المقيّم لا يتوقف عند الرقم. يقرؤه من خمس زوايا.', 'An assessor does not stop at the number. It is read from five angles.')}</p></div>
      <div><dl className="rg-angles">{ANGLES.map(([k, q], i) => <div key={i} className={i === 4 ? 'rg-key' : undefined}><dt>{x(k)}</dt><dd>{x(q)}</dd></div>)}</dl>
        <p className="rg-say">{L('والزاوية الأخيرة هي التي تحسم الدرجة.', 'The last angle is the one that decides the score.')}</p>
        {bridge("#/guide", L('افتح إرشادات الأدلة', 'Open the evidence guidelines'), L('إرشادات الأدلة تذكر أفضل دليل لكل نوع من معايير الرصد، ومنها القياسات والمقارنات.', 'The evidence guidelines name the best evidence for each type of monitoring criterion, including measurements and comparisons.'))}</div>
    </section>

    <section id="rg-4" className="card pad rg-reason">
      <div><div className="rg-n display num">4</div><h3>{L('إنجازكم حقيقي... لكن لا أحد عرف كيف يقوله', 'Your achievement is real, but no one knew how to say it')}</h3></div>
      <div><p className="rg-lead">{L('إجابة عامة بدل مثال، ورقم بلا سياق، وقصة غارقة في التفاصيل تنسى الأثر.', 'A general answer instead of an example, a number without context, a story lost in details that forgets the impact.')}</p>
        <p className="rg-say !mt-2">{L('المقيّم لا يستطيع أن يمنح درجة لما لم يُقل ولم يُثبت.', 'An assessor cannot score what was not said and not evidenced.')}</p>
        <p className="rg-lead !mb-0">{L('اروِ الإنجاز بتسلسل واضح:', 'Tell the story in a clear sequence:')}</p>
        <ol className="rg-seq">{STORY.map((s, i) => <li key={i}><span className="rg-step">{x(s)}</span>{i < 4 && <Icon name="arrowR" className="ico-mirror text-muted" />}</li>)}</ol>
        {bridge("#/standings", L('افتح الترتيب', 'Open the standings'), L('في الترتيب، إجابة «نعم» أو «جزئي» لا تكسب نقاطًا إلا بدليل مقبول.', 'In the standings, a Yes or Partial answer earns points only when its evidence is accepted.'))}</div>
    </section>

    <div id="rg-lens" className="rg-head"><h2 className="sec-title !m-0">{L('العدسات الثلاث', 'The three lenses')}</h2></div>
    <div className="grid gap-4 md:grid-cols-3">{LENSES.map(([a, b], i) => <section key={i} className="card pad rg-lens"><div className="rg-n display num">{i + 1}</div><p><b>{x(a)}{L('...', ',')}</b> {x(b)}</p></section>)}</div>
    <p className="rg-say text-center !mt-1">{L('التقييم يكشف. والكوتشنج يستخرج.', 'Assessment reveals. Coaching draws out.')} <em>{L('والتدريب يُظهر.', 'Training brings it forward.')}</em></p>

    <div id="rg-check" className="rg-head"><div><h2 className="sec-title !m-0">{L('فحص سريع قبل التقييم', 'Quick check before the assessment')}</h2>
      <p className="sec-hint !mb-0 no-print">{L('ضع علامة على ما أنجزته. العلامات تُحفظ على هذا الحاسوب فقط، ولا يراها أحد غيرك.', 'Tick what you have done. Ticks are saved on this computer only, and nobody else sees them.')}</p></div>
      {done.size > 0 && <button type="button" className="btn btn-sm no-print" onClick={() => { writeList(key, []); setDone(new Set()) }}><Icon name="refresh" />{L('مسح العلامات', 'Clear ticks')}</button>}</div>
    <div className="grid gap-4 md:grid-cols-2">
      <section className="card pad"><h3 className="card-title !mt-0 !mb-1">{L('للقادة', 'For leaders')} {tally('l', 3)}</h3><div className="rg-checks">{LEADERS.map((p, i) => check('l' + i, x(p)))}</div></section>
      <section className="card pad"><h3 className="card-title !mt-0 !mb-1">{L('للفرق', 'For teams')} {tally('t', 3)}</h3><div className="rg-checks">{TEAMS.map((p, i) => check('t' + i, x(p)))}</div></section>
    </div>

    <section className="rg-close">
      <h2>{L('الجائزة لا تصنع التميز والريادة...', 'Awards do not create excellence and leadership.')} <em>{L('لكنها تكشفه', 'They reveal it.')}</em></h2>
      <div className="rg-rule" />
      <div className="rg-kicker">{L('سؤال لكل قائد', 'A question for every leader')}</div>
      <p>{L('لو وصل فريق التقييم إلى مؤسستك صباح الغد دون موعد، واختار أي موظف عشوائيًا:', 'If an assessment team arrived tomorrow without notice and chose any employee at random,')}</p>
      <p className="rg-q display">{L('هل سيسمع القصة نفسها', 'would they hear the same story')} <em>{L('المكتوبة في ملفاتكم؟', 'written in your files?')}</em></p>
    </section>
    <p className="text-xs text-muted m-0 measure">{L('المصدر: «دليل الجاهزية للتقييم» (PDF من خمس صفحات). النص كما ورد في الدليل؛ تُرجمت أسئلة الزوايا الخمس إلى الإنجليزية وأسماء نقاط الخيط الذهبي إلى العربية لأن الدليل يذكرها بلغة واحدة. ملاحظات «في هذه الأداة» مضافة من الأداة وليست من الدليل.', 'Source: “Assessment Readiness Guide” (five-page PDF). The wording is the guide’s own; the five angle questions were translated into English and the golden thread labels into Arabic, because the guide gives them in one language. The “In this tool” notes are added by the tool and are not part of the guide.')}</p>
  </div>
}
