import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { useApp } from '../store/state'
import { master, codeById, subById, pillarById } from '../store/scoring'
import { Icon } from '../components/icons'
import coast from '../assets/intro/coast.webp'
import dunes from '../assets/intro/dunes.webp'
import islands from '../assets/intro/islands.webp'
import palm from '../assets/intro/palm.webp'

/* Introducing the Code: workshop material for a guidance session, told as one scroll.
 * Wording of the Code's structure, scoring, evidence, roles and purpose follows the awareness session already in use.
 * The workshop plan, the activities and the quiz are suggestions written for this tool, not text from the UAE Code.
 * Pictures: Copernicus Sentinel-2 satellite images (open licence, credited at the end of the page).
 * Every number is counted from the Code's data in the tool, so it cannot drift from the rest of the tool. */
type Pair = readonly [string, string]
const SCENES = ['hero', 'what', 'numbers', 'pillars', 'anatomy', 'quote', 'scoring', 'evidence', 'roles', 'asks', 'cycle', 'workshop', 'quiz', 'close'] as const
type Scene = typeof SCENES[number]
const TITLES: Record<Scene, Pair> = {
  hero: ['البداية', 'Opening'], what: ['ما هو الكود؟', 'What is the Code?'], numbers: ['الكود بالأرقام', 'The Code in numbers'], pillars: ['المحاور الثمانية', 'The eight pillars'],
  anatomy: ['من المحور إلى المتطلب', 'From pillar to requirement'], quote: ['أهمية الامتثال', 'Why it matters'], scoring: ['مستوى الأثر والنقاط', 'Impact and points'], evidence: ['الدليل ثلاثة أجزاء', 'Evidence has three parts'],
  roles: ['الأدوار', 'Roles'], asks: ['خمسة أشياء نطلبها', 'Five things we ask'], cycle: ['الغاية', 'The purpose'], workshop: ['ورشة العمل', 'Workshop'], quiz: ['اختبر فهمك', 'Check your understanding'], close: ['الخطوات القادمة', 'Next steps'],
}

const sum = (a: number[]) => a.reduce((s, n) => s + n, 0)
const TOTAL = { pillars: master.pillars.length, subs: master.subpillars.length, codes: master.codes.length, reqs: sum(master.codes.map(c => c.requirements.length)), crit: sum(master.codes.map(c => c.criteria.length)) }
const PILLARS = master.pillars.map(p => { const codes = master.codes.filter(c => c.pillar === p.id)
  return { ...p, subs: master.subpillars.filter(s => s.pillar === p.id).length, codes: codes.length, reqs: sum(codes.map(c => c.requirements.length)) } })
const MAX_REQS = Math.max(...PILLARS.map(p => p.reqs))
const BY_IMPACT = { high: master.codes.filter(c => c.impact === 'high').length, medium: master.codes.filter(c => c.impact === 'medium').length, low: master.codes.filter(c => c.impact === 'low').length }
const EX = codeById.get('1.6.2') ?? master.codes[0]; const EX_SUB = subById.get(EX.sub)!; const EX_PILLAR = pillarById.get(EX.pillar)!

const PROMISES: [Pair, Pair][] = [
  [['جودة الخدمة', 'Service quality'], ['معايير وطنية واضحة لما يجب أن تكون عليه الخدمة.', 'Clear national standards for what a service must be.']],
  [['تبسيط الإجراءات', 'Simpler procedures'], ['إلغاء ما لا يلزم من خطوات ومتطلبات ومستندات.', 'Removing steps, requirements and documents that are not needed.']],
  [['تجربة المتعامل', 'Customer experience'], ['رحلة متسقة عبر كل القنوات، رقمية وغير رقمية.', 'A consistent journey across every channel, digital or not.']],
]
const WHY: [Pair, Pair][] = [
  [['معيار اتحادي معتمد', 'An adopted federal standard'], ['الكود مرجعية معتمدة لكل الجهات الاتحادية، ونحن منها.', 'The Code is the adopted reference for all federal entities, including ours.']],
  [['المتعامل يلمس النتيجة', 'The customer feels the result'], ['كل متطلب يتحول إلى تجربة أبسط وأسرع وأوضح لدافع الضريبة.', 'Every requirement becomes a simpler, faster, clearer experience for the taxpayer.']],
  [['نعرف موقعنا بالأرقام', 'We know where we stand, in numbers'], ['التقييم الذاتي يعطينا نتيجة لكل محور ولكل إدارة.', 'Self-assessment gives us a score for every pillar and every department.']],
  [['الفجوة تصبح خطة', 'A gap becomes a plan'], ['ما لا نستوفيه اليوم يدخل خطط التحسين ومشاريع التطوير.', 'What we do not meet today feeds improvement plans and development projects.']],
]
const IMPACTS = [['high', ['أثر عالٍ', 'High impact'], 30], ['medium', ['أثر متوسط', 'Medium impact'], 20], ['low', ['أثر منخفض', 'Low impact'], 10]] as const
const ANSWERS = [['yes', ['نعم', 'Yes'], ['كامل النقاط', 'all the points'], 1], ['partial', ['جزئي', 'Partial'], ['نصف النقاط', 'half the points'], .5], ['no', ['لا', 'No'], ['لا نقاط', 'no points'], 0], ['na', ['لا ينطبق', 'Not applicable'], ['خارج الحساب', 'left out of the score'], null]] as const
const PARTS: [Pair, Pair][] = [
  [['وثيقة منظِّمة', 'A governing document'], ['سياسة، إجراء عمل، قانون، دليل، عملية أو إجراء يوضح كيف يُنفَّذ المطلوب.', 'A policy, SOP, law, guide, process or procedure that says how it is done.']],
  [['إثبات التنفيذ الفعلي', 'Proof of execution'], ['سجلات، تقارير نظام، لقطات شاشة مؤرخة، محاضر.', 'Records, system reports, dated screenshots, minutes.']],
  [['مراقبة جودة التنفيذ', 'Quality monitoring'], ['مؤشرات، تقارير متابعة، نتائج تدقيق أو استطلاع.', 'Indicators, follow-up reports, audit or survey results.']],
]
const ROLES: [Pair, Pair, Pair][] = [
  [['فريق تطوير الخدمات', 'Service Development Team'], ['المقيّم', 'Evaluator'], ['يجيب عن متطلبات أكواده ويربط مجلد الأدلة.', 'Answers the requirements of their codes and links the evidence folder.']],
  [['في كل إدارة', 'In every department'], ['منسّق الإدارة', 'Focal point'], ['يوفّر أدلة إدارته ويوضّح الواقع الفعلي.', 'Supplies the department’s evidence and explains what actually happens.']],
  [['فريق المشروع', 'Project team'], ['المراجع', 'Reviewer'], ['يتحقق من الإجابة والدليل، فيعتمد أو يعيد.', 'Checks answer and evidence, then approves or returns.']],
  [['فريق تطوير الخدمات', 'Service Development Team'], ['مدير المشروع', 'Project manager'], ['يوزّع ويتابع ويعرض النتائج.', 'Distributes, follows up and presents the results.']],
  [['القيادة', 'Leadership'], ['الإدارة', 'Management'], ['تعتمد الخطة وتزيل العوائق وتراجع النتائج.', 'Endorses the plan, removes obstacles and reviews the results.']],
]
const ASKS: [Pair, Pair][] = [
  [['اعرف أكواد إدارتك', 'Know your department’s codes'], ['راجع قائمة الأكواد المسندة إلى إدارتك.', 'Go through the list of codes assigned to your department.']],
  [['وفّر الدليل بأجزائه الثلاثة', 'Provide all three parts of the evidence'], ['في مجلد الكود على المجلد المشترك.', 'In the code’s folder on the shared drive.']],
  [['قل الواقع كما هو', 'Say it as it is'], ['«لا» و«جزئي» إجابتان مفيدتان: الفجوة المعلنة تُعالج.', '“No” and “Partial” are useful answers: a declared gap gets fixed.']],
  [['ردّ على طلبات التوضيح في وقتها', 'Answer clarification requests on time'], ['تأخر الرد يوقف اعتماد الكود.', 'A late reply holds up the code’s approval.']],
  [['بادر', 'Take the first step'], ['بلّغ عن أي تغيير أو دليل جديد دون انتظار السؤال.', 'Report any change or new evidence without waiting to be asked.']],
]
const CYCLE: Pair[] = [['تقييم ذاتي', 'Self-assessment'], ['فجوة موثّقة', 'Documented gap'], ['توصية وخطة تحسين', 'Recommendation and plan'], ['مشروع تطوير', 'Development project'], ['إعادة القياس', 'Measure again']]
/* suggested plan for a one-hour session: minutes, what to cover, which scenes */
const AGENDA: [number, Pair, Pair][] = [
  [5, ['الافتتاح', 'Opening'], ['لماذا نحن هنا، وما هو الكود', 'Why we are here, and what the Code is']],
  [10, ['البنية', 'Structure'], ['الأرقام، المحاور الثمانية، من المحور إلى المتطلب', 'The numbers, the eight pillars, from pillar to requirement']],
  [10, ['النقاط والدليل', 'Points and evidence'], ['مستوى الأثر، الإجابات، أجزاء الدليل الثلاثة', 'Impact level, answers, the three parts of evidence']],
  [20, ['نشاط عملي', 'Hands-on activity'], ['الأنشطة الثلاثة أدناه، في مجموعات صغيرة', 'The three activities below, in small groups']],
  [10, ['اختبار ونقاش', 'Quiz and discussion'], ['خمسة أسئلة، ثم أسئلة الحضور', 'Five questions, then questions from the room']],
  [5, ['الخطوات القادمة', 'Next steps'], ['من يفعل ماذا، ومتى', 'Who does what, and by when']],
]
const ACTIVITIES: [Pair, Pair][] = [
  [['اقرأوا كودًا واحدًا معًا', 'Read one code together'], ['افتحوا كودًا من أكواد إدارتكم. ما الذي يطلبه كل متطلب؟ وكيف سيتحقق المقيّم منه؟', 'Open one of your department’s codes. What does each requirement ask for? How will the assessor check it?']],
  [['رتّبوا الدليل', 'Sort the evidence'], ['للكود نفسه: سمّوا وثيقة منظِّمة واحدة، وإثباتًا واحدًا للتنفيذ، ومؤشرًا واحدًا لمراقبة الجودة.', 'For the same code: name one governing document, one proof of execution and one quality-monitoring measure.']],
  [['اكتبوا الفجوة', 'Write the gap'], ['اختاروا متطلبًا إجابته «جزئي». اكتبوا في جملة واحدة ما ينقص، ومن يملك معالجته.', 'Pick a requirement you would answer “Partial”. Write in one sentence what is missing and who owns the fix.']],
]
const TALK: Pair[] = [
  ['أي محور هو الأقرب إلى عمل إدارتكم اليومي؟', 'Which pillar is closest to your department’s daily work?'],
  ['أين نتوقع أكبر الفجوات، ولماذا؟', 'Where do we expect the biggest gaps, and why?'],
  ['أي دليل موجود فعلًا لكنه غير محفوظ في مكانه؟', 'Which evidence already exists but is not saved where it should be?'],
]
const QUIZ: { q: Pair; options: Pair[]; right: number; why: Pair }[] = [
  { q: ['كم عدد محاور الكود؟', 'How many pillars does the Code have?'], options: [['ستة', 'Six'], ['ثمانية', 'Eight'], ['عشرة', 'Ten']], right: 1, why: ['ثمانية محاور تضم 60 محورًا فرعيًا و371 كودًا.', 'Eight pillars, holding 60 sub-pillars and 371 codes.'] },
  { q: ['ما الوحدة التي نجيب عنها ونقدّم لها الدليل؟', 'Which unit do we answer and provide evidence for?'], options: [['المحور', 'The pillar'], ['الكود', 'The code'], ['المتطلب', 'The requirement']], right: 2, why: ['المتطلب هو ما يُفحص فعليًا: نعم، جزئي، لا، أو لا ينطبق.', 'The requirement is what is actually checked: Yes, Partial, No or Not applicable.'] },
  { q: ['متطلب أثره عالٍ وإجابته «جزئي». كم نقطة يحصد؟', 'A high-impact requirement is answered “Partial”. How many points does it earn?'], options: [['30', '30'], ['15', '15'], ['0', '0']], right: 1, why: ['الأثر العالي 30 نقطة، و«جزئي» تحصد نصفها.', 'High impact is worth 30 points, and “Partial” earns half of them.'] },
  { q: ['أيٌّ مما يلي ليس دليلًا؟', 'Which of these is not evidence?'], options: [['تقرير نظام مؤرخ', 'A dated system report'], ['خطة لتنفيذه في الربع القادم', 'A plan to do it next quarter'], ['إجراء عمل معتمد', 'An approved procedure']], right: 1, why: ['الخطط والنوايا والتأكيد الشفهي ليست دليلًا.', 'Plans, intentions and verbal confirmation are not evidence.'] },
  { q: ['ماذا تعني الإجابة «لا»؟', 'What does a “No” answer mean?'], options: [['إخفاق يجب إخفاؤه', 'A failure to hide'], ['فجوة موثّقة تدخل خطة التحسين', 'A documented gap that feeds the improvement plan'], ['يُستبعد الكود من الحساب', 'The code is left out of the score']], right: 1, why: ['الفجوة المعلنة تُعالج: تصبح توصية ثم مشروع تطوير، ثم نقيس من جديد.', 'A declared gap gets fixed: it becomes a recommendation, then a project, and then we measure again.'] },
]
const clamp = (n: number) => Math.max(0, Math.min(1, n))
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const SPEEDS = [0.5, 1, 1.5, 2]

export default function Intro() {
  const { lang } = useApp(); const L = (ar: string, en: string) => lang === 'ar' ? ar : en; const x = (p: Pair) => p[lang === 'ar' ? 0 : 1]
  const name = (o: { name_ar: string; name_en: string }) => lang === 'ar' ? o.name_ar : o.name_en
  const root = useRef<HTMLDivElement>(null); const pin = useRef<HTMLElement>(null); const ctl = useRef<HTMLDivElement>(null); const bar = useRef<HTMLElement>(null)
  const [present, setPresent] = useState(false); const [cur, setCur] = useState(0); const [pi, setPi] = useState(0)
  const [playing, setPlaying] = useState(false); const [speed, setSpeed] = useState(1); const [quiet, setQuiet] = useState(false)
  const [k, setK] = useState(() => reduced() ? 1 : 0); const [counted, setCounted] = useState(false)
  const [imp, setImp] = useState<'high' | 'medium' | 'low'>('high'); const [ans, setAns] = useState<'yes' | 'partial' | 'no' | 'na'>('partial')
  const [picked, setPicked] = useState<Record<number, number>>({})
  const fsOn = useRef(false)
  const live = useRef({ cur: 0, pi: 0, present: false }); useEffect(() => { live.current = { cur, pi, present } }, [cur, pi, present])

  /* the page runs edge to edge: the shell's page padding steps aside while it is open */
  useEffect(() => { const h = document.documentElement; h.classList.add('intro-on'); return () => { h.classList.remove('intro-on', 'intro-presenting'); h.style.overflow = '' } }, [])

  const scenes = useCallback(() => [...(root.current?.querySelectorAll<HTMLElement>('[data-scene]') ?? [])], [])
  const goScene = useCallback((i: number, smooth = true) => { const list = scenes(); const n = Math.max(0, Math.min(list.length - 1, i)); const el = list[n]; if (!el) return
    if (live.current.present) root.current!.scrollTo({ top: el.offsetTop, behavior: smooth && !reduced() ? 'smooth' : 'auto' })
    else el.scrollIntoView({ behavior: smooth && !reduced() ? 'smooth' : 'auto', block: 'start' }) }, [scenes])

  /* one scroll reader: how far each scene has travelled (--p), which scene is in view, and which pillar the pinned scene shows */
  useEffect(() => { const el = root.current!; const still = reduced(); let raf = 0
    const run = () => { raf = 0; const vh = window.innerHeight; const top = present ? 0 : parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--topbar')) || 0
      scenes().forEach((s, i) => { const r = s.getBoundingClientRect(); if (r.bottom < -vh || r.top > vh * 2) return
        if (!still) s.style.setProperty('--p', clamp((vh - r.top) / (vh + r.height)).toFixed(4))
        if (r.top < vh * .78 && r.bottom > vh * .15) { s.classList.add('is-in'); if (s.dataset.scene === 'numbers') setCounted(true) }
        if (r.top <= vh / 2 && r.bottom > vh / 2) setCur(i) })
      if (bar.current) { const full = present ? el.scrollHeight - el.clientHeight : el.offsetHeight - vh + top; const done = present ? el.scrollTop : top - el.getBoundingClientRect().top; bar.current.style.transform = `scaleX(${clamp(full > 0 ? done / full : 0).toFixed(4)})` }
      const p = pin.current; if (p && !present) { const r = p.getBoundingClientRect(); const total = r.height - (vh - top); if (total > 40 && r.top < vh && r.bottom > 0) setPi(Math.min(PILLARS.length - 1, Math.floor(clamp((top - r.top) / total) * PILLARS.length))) } }
    const on = () => { if (!raf) raf = requestAnimationFrame(run) }
    const target: HTMLElement | Window = present ? el : window
    target.addEventListener('scroll', on, { passive: true }); window.addEventListener('resize', on); run()
    return () => { target.removeEventListener('scroll', on); window.removeEventListener('resize', on); cancelAnimationFrame(raf) } }, [present, scenes])

  /* the numbers count up once, the first time they are seen; printing shows the final figures */
  useEffect(() => { if (!counted || reduced()) return; let raf = 0; const t0 = performance.now(); const dur = 1500
    const tick = (t: number) => { const q = Math.min(1, (t - t0) / dur); setK(1 - Math.pow(1 - q, 3)); if (q < 1) raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf) }, [counted])
  useEffect(() => { const f = () => { setK(1); root.current?.querySelectorAll('[data-scene]').forEach(s => s.classList.add('is-in')) }; window.addEventListener('beforeprint', f); return () => window.removeEventListener('beforeprint', f) }, [])

  /* presenter: one scene per screen. Next walks through the eight pillars before it leaves their scene. */
  const step = useCallback((d: 1 | -1) => { const { cur: c, pi: p } = live.current
    if (SCENES[c] === 'pillars') { const n = p + d; if (n >= 0 && n < PILLARS.length) { setPi(n); return } }
    if (c + d < 0 || c + d >= SCENES.length) { setPlaying(false); return }
    goScene(c + d) }, [goScene])
  const enter = () => { setPresent(true); setPlaying(false); root.current?.requestFullscreen?.().catch(() => { /* full screen is optional: the overlay works without it */ }) }
  const leave = useCallback(() => { setPresent(false); setPlaying(false); if (document.fullscreenElement) document.exitFullscreen?.().catch(() => { /* already left */ }) }, [])
  const stop = () => { setPlaying(false); setPi(0); root.current?.querySelectorAll('.is-in').forEach(s => s.classList.remove('is-in')); goScene(0, false) }
  /* while presenting, a scene that is taller than the screen is scaled down until it fits above the control bar */
  useEffect(() => { const el = root.current!; const wraps = [...el.querySelectorAll<HTMLElement>('.in-scene > .in-wrap')]
    const clear = () => wraps.forEach(w => w.style.removeProperty('zoom')); if (!present) { clear(); return }
    const fit = () => { clear(); const vh = el.clientHeight
      wraps.forEach(w => { const cs = getComputedStyle(w.parentElement!); const room = vh - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom); let z = 1
        for (let n = 0; n < 4; n++) { const h = w.getBoundingClientRect().height; if (h <= room + 1) break; z = Math.max(.5, z * room / h * .99); w.style.setProperty('zoom', z.toFixed(3)) } })
      const at = scenes()[live.current.cur]; if (at) el.scrollTo({ top: at.offsetTop, behavior: 'auto' }) }
    fit(); window.addEventListener('resize', fit); return () => { window.removeEventListener('resize', fit); clear() } }, [present, lang, scenes])
  useEffect(() => { const h = document.documentElement; h.classList.toggle('intro-presenting', present); h.style.overflow = present ? 'hidden' : ''
    const at = live.current.cur; const el = scenes()[at]; if (!el) return
    /* leaving full screen puts the window back where it was before, so the place is set again once that has happened */
    const place = () => { if (present) { root.current!.scrollTo({ top: el.offsetTop, behavior: 'auto' }); root.current!.focus({ preventScroll: true }) } else if (at > 0) el.scrollIntoView({ behavior: 'auto', block: 'start' }) }
    const id = requestAnimationFrame(place); const later = present ? 0 : window.setTimeout(place, 450); if (!present) document.addEventListener('fullscreenchange', place, { once: true })
    return () => { cancelAnimationFrame(id); clearTimeout(later); document.removeEventListener('fullscreenchange', place) } }, [present, scenes])
  useEffect(() => { if (!present) return
    const key = (e: KeyboardEvent) => { const el = e.target as HTMLElement; const field = /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName); const button = el.tagName === 'BUTTON' || el.tagName === 'A'
      if (e.key === 'Escape') { e.preventDefault(); leave(); return } if (field || e.ctrlKey || e.metaKey || e.altKey) return
      const rtl = document.documentElement.dir === 'rtl'
      if (e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !button) || e.key === (rtl ? 'ArrowLeft' : 'ArrowRight')) { e.preventDefault(); step(1) }
      else if (e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === (rtl ? 'ArrowRight' : 'ArrowLeft')) { e.preventDefault(); step(-1) }
      else if (e.key === 'Home') { e.preventDefault(); setPi(0); goScene(0) } else if (e.key === 'End') { e.preventDefault(); goScene(SCENES.length - 1) } }
    const fs = () => { if (!document.fullscreenElement && live.current.present && fsOn.current) leave(); fsOn.current = !!document.fullscreenElement }
    window.addEventListener('keydown', key); document.addEventListener('fullscreenchange', fs)
    return () => { window.removeEventListener('keydown', key); document.removeEventListener('fullscreenchange', fs) } }, [present, step, goScene, leave])
  /* play: hold each scene (each pillar, in their scene), then move on; the speed chips shorten or stretch the hold and the reveals */
  useEffect(() => { if (!present || !playing) return; const hold = (SCENES[cur] === 'pillars' ? 5000 : 9000) / speed
    const id = setTimeout(() => { if (cur >= SCENES.length - 1 && SCENES[cur] !== 'pillars') setPlaying(false); else step(1) }, hold); return () => clearTimeout(id) }, [present, playing, cur, pi, speed, step])
  /* the control bar steps back after four quiet seconds and returns on any movement */
  useEffect(() => { if (!present) return; let id = 0
    const wake = () => { setQuiet(false); clearTimeout(id); id = window.setTimeout(() => { if (!ctl.current?.contains(document.activeElement)) setQuiet(true) }, 4000) }
    const evs = ['mousemove', 'touchstart', 'keydown', 'focusin'] as const; evs.forEach(e => window.addEventListener(e, wake, { passive: true })); wake()
    return () => { clearTimeout(id); evs.forEach(e => window.removeEventListener(e, wake)) } }, [present])

  const pickPillar = (i: number) => { setPi(i); const p = pin.current; if (!p || present) return
    const top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--topbar')) || 0; const total = p.offsetHeight - (window.innerHeight - top)
    if (total > 40) window.scrollTo({ top: window.scrollY + p.getBoundingClientRect().top - top + total * (i + .5) / PILLARS.length, behavior: 'auto' }) }

  const d = (i: number) => ({ '--i': i }) as CSSProperties
  /* big titles arrive one word at a time */
  const words = (text: string) => text.split(' ').map((w, i) => <span key={i}><span className="in-w" style={{ '--w': i } as CSSProperties}>{w}</span>{' '}</span>)
  const num = (n: number) => Math.round(n * k).toLocaleString('en-US')
  const P = PILLARS[pi]; const max = IMPACTS.find(i => i[0] === imp)![2]; const factor = ANSWERS.find(a => a[0] === ans)![3]; const earned = factor === null ? null : max * factor
  const score = QUIZ.filter((q, i) => picked[i] === q.right).length; const answered = Object.keys(picked).length
  const credit = (ar: string, en: string) => <p className="in-credit" aria-hidden="true">{L(ar, en)}</p>
  const head = (id: Scene, eyebrow: string, title: string) => <><p className="in-eyebrow in-rv">{eyebrow}</p><h2 id={'in-h-' + id} className="in-h2 in-rv" style={d(1)}>{title}</h2></>

  return <div ref={root} tabIndex={-1} className={`intro${present ? ' in-present' : ''}`} style={{ '--in-spd': speed } as CSSProperties} aria-label={present ? L('وضع العرض', 'Presenter view') : undefined} role={present ? 'region' : undefined}>
    {/* 1 · opening */}
    <section data-scene="hero" className="in-scene in-photo in-hero" aria-labelledby="in-h-hero">
      <div className="in-bg" aria-hidden="true"><img src={coast} alt="" decoding="async" /></div>
      <div className="in-wrap in-hero-t">
        <p className="in-eyebrow in-rv"><Icon name="sparkle" />{L('جلسة تعريفية · مادة ورشة العمل', 'Guidance session · Workshop material')}</p>
        <h1 id="in-h-hero" className="in-h1">{words(L('كود الإمارات للخدمات الحكومية', 'The UAE Code for Government Services'))}</h1>
        <p className="in-lead in-rv" style={d(2)}>{L('من المعيار إلى الممارسة: كيف نمتثل معًا', 'From standard to practice: how we comply together')}</p>
        {!present && <div className="in-actions in-rv no-print" style={d(3)}>
          <button type="button" className="in-btn in-btn-gold" onClick={enter}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>{L('ابدأ الجلسة', 'Start the session')}</button>
          <button type="button" className="in-btn" onClick={() => window.print()}><Icon name="print" />{L('طباعة المادة', 'Print the handout')}</button>
        </div>}
        <p className="in-hint in-rv no-print" style={d(4)} aria-hidden="true"><span className="in-mouse" />{present ? L('استخدم الأسهم أو المسافة للتنقل', 'Use the arrow keys or the space bar to move') : L('مرّر للأسفل', 'Scroll')}</p>
      </div>
      {credit('ساحل دبي من الفضاء · 8 نوفمبر 2026', 'The Dubai coast from space · 8 November 2026')}
    </section>

    {/* 2 · what the Code is */}
    <section data-scene="what" className="in-scene" aria-labelledby="in-h-what"><div className="in-wrap">
      {head('what', L('ما هو الكود؟', 'What is the Code?'), L('مرجعية اتحادية واحدة لجودة الخدمات', 'One federal reference for service quality'))}
      <p className="in-lead in-rv" style={d(2)}>{L('وثيقة «كود الإمارات للخدمات الحكومية وتصفير البيروقراطية» صادرة عن وزارة شؤون مجلس الوزراء، واعتمدها مجلس الوزراء لتوحيد معايير تقديم الخدمات في الجهات الاتحادية.', 'The “UAE Code for Government Services and Zero Bureaucracy” is issued by the Ministry of Cabinet Affairs and was adopted by the Cabinet to unify how federal entities deliver services.')}</p>
      <div className="in-g3 in-gap">{PROMISES.map(([h, b], i) => <div key={i} className="in-card in-rv" style={d(3 + i)}><span className="in-no num" aria-hidden="true">0{i + 1}</span><h3>{x(h)}</h3><p>{x(b)}</p></div>)}</div>
      <p className="in-note in-rv" style={d(6)}><Icon name="book" />{L('عمليًا: الكود دليل تشغيل يصف كيف تدير الجهة خدماتها.', 'In practice: the Code is an operating manual for how an entity runs its services.')}</p>
    </div></section>

    {/* 3 · the numbers */}
    <section data-scene="numbers" className="in-scene in-photo in-numbers" aria-labelledby="in-h-numbers">
      <div className="in-bg" aria-hidden="true"><img src={dunes} alt="" loading="lazy" decoding="async" /></div>
      <div className="in-wrap">
        <p className="in-eyebrow in-rv">{L('الكود بالأرقام', 'The Code in numbers')}</p>
        <h2 id="in-h-numbers" className="sr-only">{L('الكود بالأرقام', 'The Code in numbers')}</h2>
        <dl className="in-nums">{([[TOTAL.pillars, L('محاور', 'pillars')], [TOTAL.subs, L('محورًا فرعيًا', 'sub-pillars')], [TOTAL.codes, L('كودًا', 'codes')], [TOTAL.reqs, L('متطلبًا', 'requirements')], [TOTAL.crit, L('معيار رصد', 'monitoring criteria')]] as [number, string][]).map(([n, label], i) =>
          <div key={label} className="in-num in-rv" style={d(i)}><dd className="num" aria-label={String(n)}>{num(n)}</dd><dt>{label}</dt></div>)}</dl>
        <p className="in-lead in-rv" style={d(6)}>{L('كل متطلب يحتاج إجابة، وكل «نعم» تحتاج دليلًا.', 'Every requirement needs an answer, and every “Yes” needs evidence.')}</p>
      </div>
      {credit('الكثبان الحمراء وسفوح جبال الحجر شرق دبي', 'The red dunes and the Hajar foothills, east of Dubai')}
    </section>

    {/* 4 · the eight pillars: pinned while the scroll walks through them */}
    <section ref={pin} data-scene="pillars" className="in-scene in-pin" aria-labelledby="in-h-pillars"><div className="in-stage">
      <div className="in-stage-h">{head('pillars', L('بنية الكود', 'How the Code is built'), L('ثمانية محاور، منظومة واحدة', 'Eight pillars, one system'))}</div>
      <div className="in-plist in-rv" style={d(2)} role="group" aria-label={L('المحاور', 'Pillars')}>{PILLARS.map((p, i) =>
        <button key={p.id} type="button" className={i === pi ? 'on' : ''} aria-pressed={i === pi} onClick={() => pickPillar(i)}><span className="in-pn num">{p.id}</span><span className="in-pt">{name(p)}</span><span className="in-pc num">{p.codes}</span></button>)}</div>
      <div className="in-ppanel-w in-rv" style={d(3)} aria-live="polite">
        <div key={P.id} className="in-ppanel">
          <span className="in-pbig num" aria-hidden="true">{P.id}</span>
          <p className="in-ptag">{L('المحور', 'Pillar')} <span className="num">{P.id}</span> {L('من', 'of')} <span className="num">{PILLARS.length}</span></p>
          <h3>{name(P)}</h3>
          <p className="in-pdesc">{lang === 'ar' ? P.desc_ar : P.desc_en}</p>
          <dl className="in-pstats"><div><dd className="num">{P.subs}</dd><dt>{L('محاور فرعية', 'sub-pillars')}</dt></div><div><dd className="num">{P.codes}</dd><dt>{L('كودًا', 'codes')}</dt></div><div><dd className="num">{P.reqs}</dd><dt>{L('متطلبًا', 'requirements')}</dt></div></dl>
          <div className="in-pbar" aria-hidden="true"><i style={{ width: `${Math.round(P.reqs / MAX_REQS * 100)}%` }} /></div>
          <a className="in-link no-print" href={`#/browse?p=${P.id}`}>{L('افتح أكواد هذا المحور', 'Open this pillar’s codes')}<Icon name="arrowR" className="ico-mirror" /></a>
        </div>
        <div className="in-pticks" aria-hidden="true">{PILLARS.map((p, i) => <i key={p.id} className={i <= pi ? 'on' : ''} />)}</div>
      </div>
    </div></section>

    {/* 5 · from pillar to requirement, with a real code */}
    <section data-scene="anatomy" className="in-scene in-alt" aria-labelledby="in-h-anatomy"><div className="in-wrap">
      {head('anatomy', L('تعريفات', 'Definitions'), L('لغة الكود: من المحور إلى المتطلب', 'From pillar to requirement'))}
      <div className="in-anat">
        <ol className="in-levels">{([[TOTAL.pillars, ['المحور', 'Pillar'], ['مجال رئيسي من مجالات تقديم الخدمة.', 'A main area of service delivery.']], [TOTAL.subs, ['المحور الفرعي', 'Sub-pillar'], ['موضوع محدد داخل المحور.', 'A specific topic within a pillar.']], [TOTAL.codes, ['الكود', 'Code'], ['التزام محدد يجب أن تحققه الجهة.', 'A specific commitment the entity must meet.']], [TOTAL.reqs, ['المتطلب', 'Requirement'], ['ما يُفحص فعليًا. نجيب عنه: نعم، جزئي، لا، أو لا ينطبق.', 'What is actually checked. We answer: Yes, Partial, No, or Not applicable.']]] as [number, Pair, Pair][]).map(([n, h, b], i) =>
          <li key={i} className={`in-rv${i === 3 ? ' key' : ''}`} style={d(2 + i)}><span className="in-lv num">{n}</span><div><h3>{x(h)}</h3><p>{x(b)}</p></div></li>)}</ol>
        <div className="in-nest in-rv" style={d(3)} aria-label={L('مثال من الكود', 'An example from the Code')} role="group">
          <p className="in-nl"><b>{L('المحور', 'Pillar')} <span className="num">{EX_PILLAR.id}</span></b>{name(EX_PILLAR)}</p>
          <div className="in-nest in-rv" style={d(4)}><p className="in-nl"><b>{L('المحور الفرعي', 'Sub-pillar')} <span className="num">{EX_SUB.id}</span></b>{name(EX_SUB)}</p>
            <div className="in-nest in-rv" style={d(5)}><p className="in-nl"><b>{L('الكود', 'Code')} <span className="num">{EX.id}</span></b>{lang === 'ar' ? EX.desc_ar : EX.desc_en}</p>
              <div className="in-nest req in-rv" style={d(6)}><p className="in-nl"><b>{L('المتطلب', 'Requirement')} <span className="num">1</span></b>{lang === 'ar' ? EX.requirements[0].text_ar : EX.requirements[0].text_en}</p>
                {EX.criteria[0] && <p className="in-crit"><Icon name="eye" /><span><b>{L('معيار الرصد', 'Monitoring criterion')}: </b>{lang === 'ar' ? EX.criteria[0].text_ar : EX.criteria[0].text_en}</span></p>}
                <p className="in-unit"><Icon name="target" />{L('هذه هي الوحدة التي نجيب عنها ونقدّم لها الدليل.', 'This is the unit we answer and provide evidence for.')}</p></div></div></div>
          <a className="in-link no-print" href={`#/code/${EX.id}`}>{L('افتح هذا الكود في الأداة', 'Open this code in the tool')}<Icon name="arrowR" className="ico-mirror" /></a>
        </div>
      </div>
    </div></section>

    {/* 6 · why it matters */}
    <section data-scene="quote" className="in-scene in-photo in-quote" aria-labelledby="in-h-quote">
      <div className="in-bg" aria-hidden="true"><img src={islands} alt="" loading="lazy" decoding="async" /></div>
      <div className="in-wrap">
        <p className="in-eyebrow in-rv">{L('أهمية الامتثال', 'Why it matters')}</p>
        <h2 id="in-h-quote" className="in-h1">{words(L('الامتثال يُقاس بالدليل، لا بالانطباع', 'Compliance is measured by evidence, not by impression'))}</h2>
        <div className="in-g4 in-gap">{WHY.map(([h, b], i) => <div key={i} className="in-card in-glass in-rv" style={d(2 + i)}><span className="in-no num" aria-hidden="true">0{i + 1}</span><h3>{x(h)}</h3><p>{x(b)}</p></div>)}</div>
      </div>
      {credit('جزيرة أبوظبي وأشجار القرم من الفضاء', 'Abu Dhabi island and its mangroves from space')}
    </section>

    {/* 7 · impact and points, to try by hand */}
    <section data-scene="scoring" className="in-scene" aria-labelledby="in-h-scoring"><div className="in-wrap">
      {head('scoring', L('مستوى الأثر', 'Impact level'), L('ليست كل الأكواد بالوزن نفسه', 'Not all codes weigh the same'))}
      <div className="in-score">
        <div className="in-rv" style={d(2)}>
          <p className="in-q">{L('1 · اختر مستوى أثر الكود', '1 · Choose the code’s impact level')}</p>
          <div className="in-seg" role="group" aria-label={L('مستوى الأثر', 'Impact level')}>{IMPACTS.map(([id, label, pts]) => <button key={id} type="button" aria-pressed={imp === id} className={imp === id ? 'on' : ''} onClick={() => setImp(id)}><b>{x(label)}</b><small><span className="num">{pts}</span> {L('نقطة لكل متطلب', 'points per requirement')} · <span className="num">{BY_IMPACT[id]}</span> {L('كودًا', 'codes')}</small></button>)}</div>
          <p className="in-q">{L('2 · اختر الإجابة عن المتطلب', '2 · Choose the answer to the requirement')}</p>
          <div className="in-seg four" role="group" aria-label={L('الإجابة', 'Answer')}>{ANSWERS.map(([id, label, hint]) => <button key={id} type="button" aria-pressed={ans === id} className={`a-${id}${ans === id ? ' on' : ''}`} onClick={() => setAns(id)}><b>{x(label)}</b><small>{x(hint)}</small></button>)}</div>
        </div>
        <div className={`in-result a-${ans} in-rv`} style={d(3)} aria-live="polite">
          <p className="in-q">{L('النتيجة', 'The result')}</p>
          {earned === null ? <p key="na" className="in-big in-pop">{L('خارج الحساب', 'Left out')}</p> : <p key={`${imp}-${ans}`} className="in-big in-pop"><span className="num">{earned}</span><small> {L('من', 'of')} <span className="num">{max}</span> {L('نقطة', 'points')}</small></p>}
          <div className="in-meter" aria-hidden="true"><i style={{ width: `${earned === null ? 0 : earned / max * 100}%` }} /></div>
          <p className="in-rs">{earned === null ? L('المتطلب الذي لا ينطبق لا يدخل في النقاط المحققة ولا في النقاط الممكنة.', 'A requirement that does not apply counts in neither the points earned nor the points possible.') : L(`${x(IMPACTS.find(i => i[0] === imp)![1])}: ${max} نقطة × ${Math.round(factor! * 100)}% = ${earned}`, `${x(IMPACTS.find(i => i[0] === imp)![1])}: ${max} points × ${Math.round(factor! * 100)}% = ${earned}`)}</p>
          <p className="in-formula">{L('نسبة الامتثال = النقاط المحققة ÷ النقاط الممكنة', 'Compliance = points earned ÷ points possible')}</p>
        </div>
      </div>
    </div></section>

    {/* 8 · evidence */}
    <section data-scene="evidence" className="in-scene in-alt" aria-labelledby="in-h-evidence"><div className="in-wrap">
      {head('evidence', L('الدليل', 'Evidence'), L('الدليل ثلاثة أجزاء', 'Evidence has three parts'))}
      <div className="in-g3 in-gap">{PARTS.map(([h, b], i) => <div key={i} className="in-card in-part in-rv" style={d(2 + i)}><span className="in-badge num" aria-hidden="true">{i + 1}</span><h3>{x(h)}</h3><p>{x(b)}</p></div>)}</div>
      <div className="in-g2 in-gap">
        <p className="in-note in-rv" style={d(5)}><Icon name="folder" />{L('الأدلة تُحفظ في مجلد الكود على المجلد المشترك، ويوضع الرابط فقط في الأداة.', 'Evidence is saved in the code’s folder on the shared drive; only the link goes into the tool.')}</p>
        <p className="in-note bad in-rv" style={d(6)}><Icon name="x" />{L('الخطط والنوايا والتأكيد الشفهي ليست دليلًا.', 'Plans, intentions and verbal confirmation are not evidence.')}</p>
      </div>
      <a className="in-link in-rv no-print" style={d(7)} href="#/guide">{L('افتح إرشادات الأدلة', 'Open the evidence guidelines')}<Icon name="arrowR" className="ico-mirror" /></a>
    </div></section>

    {/* 9 · roles */}
    <section data-scene="roles" className="in-scene" aria-labelledby="in-h-roles"><div className="in-wrap">
      {head('roles', L('الأدوار', 'Roles'), L('لكل دور مهمة واحدة واضحة', 'Each role has one clear job'))}
      <div className="in-g5 in-gap">{ROLES.map(([g, r, j], i) => <div key={i} className="in-card in-role in-rv" style={d(2 + i)}><span className="in-ricon" aria-hidden="true"><Icon name={(['edit', 'users', 'checkCircle', 'flag', 'shield'] as const)[i]} /></span><small>{x(g)}</small><h3>{x(r)}</h3><p>{x(j)}</p></div>)}</div>
    </div></section>

    {/* 10 · five things we ask of focal points */}
    <section data-scene="asks" className="in-scene in-alt" aria-labelledby="in-h-asks"><div className="in-wrap">
      {head('asks', L('إلى منسقي الإدارات', 'To the focal points'), L('خمسة أشياء نطلبها منك', 'Five things we ask of you'))}
      <ol className="in-asks">{ASKS.map(([h, b], i) => <li key={i} className="in-rv" style={d(2 + i)}><span className="in-askn num" aria-hidden="true">{i + 1}</span><div><h3>{x(h)}</h3><p>{x(b)}</p></div></li>)}</ol>
    </div></section>

    {/* 11 · the purpose: a loop, not a finish line */}
    <section data-scene="cycle" className="in-scene" aria-labelledby="in-h-cycle"><div className="in-wrap in-cyc">
      <div>{head('cycle', L('الغاية', 'The purpose'), L('هدفان: نعرف نتيجتنا، ونحوّل الفجوات إلى تطوير', 'Two aims: know our score, and turn gaps into improvement'))}
        <p className="in-lead in-rv" style={d(2)}>{L('التقييم ليس غاية بذاته: نتائجه تغذي خطط التحسين ومشاريع فريق التطوير، ثم نقيس من جديد في الدورة التالية.', 'The assessment is not the goal: its results feed improvement plans and the development team’s projects, and we measure again in the next cycle.')}</p></div>
      <div className="in-ring in-rv" style={d(3)}>
        <svg viewBox="0 0 400 400" aria-hidden="true" focusable="false"><circle cx="200" cy="200" r="150" className="in-ring-t" /><circle cx="200" cy="200" r="150" className="in-ring-g" pathLength={100} /><g className="in-orbit"><circle cx="200" cy="50" r="7" /></g></svg>
        <ol>{CYCLE.map((c, i) => { const a = (i / CYCLE.length) * Math.PI * 2 - Math.PI / 2; return <li key={i} style={{ left: `${50 + Math.cos(a) * 37.5}%`, top: `${50 + Math.sin(a) * 37.5}%`, animationDelay: `${(i / CYCLE.length) * 16}s` }}><span className="num" aria-hidden="true">{i + 1}</span>{x(c)}</li> })}</ol>
        <p className="in-ring-c" aria-hidden="true">{L('قِس. حسّن. كرّر.', 'Measure. Improve. Repeat.')}</p>
      </div>
    </div></section>

    {/* 12 · running it as a workshop */}
    <section data-scene="workshop" className="in-scene in-alt" aria-labelledby="in-h-workshop"><div className="in-wrap">
      {head('workshop', L('ورشة العمل', 'Workshop'), L('حوّل الجلسة إلى ورشة', 'Turn the session into a workshop'))}
      <div className="in-ws">
        <div className="in-card in-rv" style={d(2)}><h3>{L('خطة مقترحة لساعة واحدة', 'A suggested one-hour plan')}</h3>
          <ol className="in-agenda">{AGENDA.map(([m, h, b], i) => <li key={i}><span className="in-min"><b className="num">{m}</b> {L('د', 'min')}</span><div><b>{x(h)}</b><p>{x(b)}</p></div></li>)}</ol></div>
        <div className="in-acts">{ACTIVITIES.map(([h, b], i) => <div key={i} className="in-card in-rv" style={d(3 + i)}><span className="in-no num" aria-hidden="true">{L('نشاط', 'Activity')} {i + 1}</span><h3>{x(h)}</h3><p>{x(b)}</p></div>)}
          <div className="in-card in-talk in-rv" style={d(6)}><h3><Icon name="question" />{L('أسئلة للنقاش', 'Questions for discussion')}</h3><ul>{TALK.map((q, i) => <li key={i}>{x(q)}</li>)}</ul></div></div>
      </div>
      <p className="in-fine in-rv" style={d(7)}>{L('خطة الورشة والأنشطة والاختبار مقترحات أُعدّت لهذه الأداة، وليست من نص كود الإمارات.', 'The workshop plan, the activities and the quiz are suggestions written for this tool; they are not text from the UAE Code.')}</p>
    </div></section>

    {/* 13 · a short quiz */}
    <section data-scene="quiz" className="in-scene" aria-labelledby="in-h-quiz"><div className="in-wrap">
      {head('quiz', L('اختبار قصير', 'A short quiz'), L('اختبر فهمك', 'Check your understanding'))}
      <div className="in-quiz">{QUIZ.map((q, i) => { const got = picked[i]; const done = got !== undefined
        return <fieldset key={i} className={`in-card in-qz in-rv${done ? (got === q.right ? ' ok' : ' no') : ''}`} style={d(2 + i)}><legend><span className="num">{i + 1}</span> {x(q.q)}</legend>
          <div className="in-opts">{q.options.map((o, j) => <button key={j} type="button" aria-pressed={got === j} disabled={done} className={done ? (j === q.right ? 'right' : j === got ? 'wrong' : '') : ''} onClick={() => setPicked(p => ({ ...p, [i]: j }))}>{done && j === q.right && <Icon name="check" />}{done && j === got && j !== q.right && <Icon name="x" />}{x(o)}</button>)}</div>
          <p className="in-why" role="status">{done ? <><b>{got === q.right ? L('صحيح.', 'Correct.') : L('ليس تمامًا.', 'Not quite.')}</b> {x(q.why)}</> : ''}</p></fieldset> })}
        <div className="in-card in-tally in-rv" style={d(7)} role="status"><p className="in-big"><span className="num">{score}</span><small> {L('من', 'of')} <span className="num">{QUIZ.length}</span></small></p>
          <p>{answered < QUIZ.length ? L(`أجبت عن ${answered} من ${QUIZ.length}.`, `${answered} of ${QUIZ.length} answered.`) : score === QUIZ.length ? L('إجابات كاملة. أنت جاهز.', 'A full score. You are ready.') : L('راجع المشاهد السابقة ثم حاول من جديد.', 'Look back at the earlier scenes, then try again.')}</p>
          <button type="button" className="in-btn in-btn-line no-print" onClick={() => setPicked({})} disabled={!answered}><Icon name="refresh" />{L('ابدأ من جديد', 'Start again')}</button></div>
      </div>
    </div></section>

    {/* 14 · next steps */}
    <section data-scene="close" className="in-scene in-photo in-close" aria-labelledby="in-h-close">
      <div className="in-bg" aria-hidden="true"><img src={palm} alt="" loading="lazy" decoding="async" /></div>
      <div className="in-wrap">
        <p className="in-eyebrow in-rv">{L('الخطوات القادمة', 'Next steps')}</p>
        <h2 id="in-h-close" className="in-h1">{words(L('خيط واحد، وأيدٍ كثيرة', 'One thread, many hands'))}</h2>
        <ol className="in-next">{([['استلم قائمة أكواد إدارتك.', 'Receive your department’s list of codes.'], ['ارفع الأدلة إلى مجلد كل كود على المجلد المشترك.', 'Upload the evidence to each code’s folder on the shared drive.'], ['متابعة أسبوعية حتى موعد إغلاق الدورة.', 'Weekly follow-up until the cycle’s due date.']] as Pair[]).map((s, i) => <li key={i} className="in-rv" style={d(2 + i)}><span className="num" aria-hidden="true">{i + 1}</span>{x(s)}</li>)}</ol>
        <div className="in-actions in-rv no-print" style={d(5)}>
          <a className="in-btn in-btn-gold" href="#/browse"><Icon name="book" />{L('تصفّح الكود', 'Browse the code')}</a>
          <a className="in-btn" href="#/guide"><Icon name="info" />{L('إرشادات الأدلة', 'Evidence guidelines')}</a>
          <a className="in-btn" href="#/ready"><Icon name="compass" />{L('دليل الجاهزية للتقييم', 'Assessment readiness guide')}</a>
        </div>
        <p className="in-src in-rv" style={d(6)}>{L('صور الأقمار الصناعية: تحتوي على بيانات «كوبرنيكوس سنتينل-2» معدّلة (2026)، التُقطت في 8 نوفمبر 2026. الصور للقصّ وتحسين التباين فقط.', 'Satellite images: contain modified Copernicus Sentinel-2 data (2026), acquired on 8 November 2026. Cropped and lightly colour-graded only.')}</p>
      </div>
      {credit('نخلة جميرا، دبي', 'Palm Jumeirah, Dubai')}
    </section>

    <div className="in-progress no-print" aria-hidden="true"><i ref={bar} /></div>
    {/* chapter dots while reading; the control bar while presenting */}
    {!present && <nav className="in-dots no-print" aria-label={L('مشاهد الصفحة', 'Scenes of this page')}>{SCENES.map((s, i) => <button key={s} type="button" aria-label={x(TITLES[s])} title={x(TITLES[s])} aria-current={i === cur ? 'true' : undefined} onClick={() => goScene(i)} />)}</nav>}
    {present && <div ref={ctl} className={`in-ctl no-print${quiet ? ' quiet' : ''}`} role="toolbar" aria-label={L('التحكم في العرض', 'Presentation controls')}>
      <div className="in-ctl-bar" aria-hidden="true"><i style={{ width: `${(cur + (SCENES[cur] === 'pillars' ? pi / PILLARS.length : 0)) / (SCENES.length - 1) * 100}%` }} /></div>
      <p className="in-ctl-l" aria-live="polite"><span className="num">{cur + 1} / {SCENES.length}</span><b>{x(TITLES[SCENES[cur]])}</b></p>
      <div className="in-ctl-b">
        <button type="button" onClick={() => step(-1)} aria-label={L('السابق', 'Previous')} title={L('السابق', 'Previous')}><svg viewBox="0 0 24 24" className="ico-mirror" aria-hidden="true"><path d="M6 5h2v14H6zm12 0v14L9 12z" fill="currentColor" /></svg></button>
        <button type="button" onClick={stop} aria-label={L('إيقاف والعودة إلى البداية', 'Stop and return to the start')} title={L('إيقاف', 'Stop')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10v10H7z" fill="currentColor" /></svg></button>
        <button type="button" className="main" onClick={() => setPlaying(p => !p)} aria-pressed={playing} aria-label={playing ? L('إيقاف مؤقت', 'Pause') : L('تشغيل تلقائي', 'Play automatically')} title={playing ? L('إيقاف مؤقت', 'Pause') : L('تشغيل', 'Play')}><svg viewBox="0 0 24 24" aria-hidden="true">{playing ? <path d="M7 5h4v14H7zm6 0h4v14h-4z" fill="currentColor" /> : <path d="M8 5v14l11-7z" fill="currentColor" />}</svg></button>
        <button type="button" onClick={() => step(1)} aria-label={L('التالي', 'Next')} title={L('التالي', 'Next')}><svg viewBox="0 0 24 24" className="ico-mirror" aria-hidden="true"><path d="M16 5h2v14h-2zM6 5l9 7-9 7z" fill="currentColor" /></svg></button>
        <div className="in-ctl-s" role="group" aria-label={L('السرعة', 'Speed')}>{SPEEDS.map(s => <button key={s} type="button" aria-pressed={speed === s} className={speed === s ? 'on' : ''} onClick={() => setSpeed(s)}><span className="num">{s}×</span></button>)}</div>
        <button type="button" onClick={leave} aria-label={L('إنهاء العرض', 'Leave the presentation')} title={L('إنهاء العرض (Esc)', 'Leave (Esc)')}><Icon name="x" /></button>
      </div>
    </div>}
  </div>
}
