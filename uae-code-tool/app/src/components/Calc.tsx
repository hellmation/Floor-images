import type { ReactNode } from 'react'
import { useApp } from '../store/state'
import { master, effective, effectiveImpact, codeScore, codePoints, competitionScore, isComplete, fulfilRows, rollup } from '../store/scoring'
import type { Code, Impact } from '../types'
import { InfoTip } from './ui'

/* "How is this number calculated?" — one catalogue for the whole tool, so the same figure is explained the same way wherever
 * it appears. Every note says what the figure tells you and how it is worked out, and then shows the working of the very
 * figure on screen: the real counts from the data and the arithmetic that gives the result. The working is built from the
 * codes the figure covers (`codes`: the whole Code, one department, one pillar, one evaluator, one code) only when the note
 * is opened. A page can pass its own working as `live` for figures only it knows (pace, evidence folders…). A made-up
 * example is shown only where no live working exists. */
export type CalcKey =
  | 'overall' | 'assessed' | 'codeScore' | 'gaps' | 'fulfil' | 'fulfilAssessed' | 'pointsLost' | 'readiness' | 'approvedOf'
  | 'stDone' | 'stProgress' | 'stPending' | 'reqAnswers' | 'pctOfCodes' | 'daysLeft' | 'pace' | 'progress' | 'evQuestions'
  | 'deptScore' | 'points' | 'approvalRate' | 'share' | 'tiles' | 'heat' | 'trend' | 'byProject' | 'evCoverage' | 'evVerdict' | 'evFolders' | 'myProgress' | 'answerMix' | 'fulfilPct'

export function Calc({ k, codes, approvedOnly = false, live, now, className, scope, children }: { k: CalcKey; /** the codes the figure covers; the whole Code when omitted */ codes?: Code[]; /** the page's "approved only" switch */ approvedOnly?: boolean;
  /** the page's own working, for figures only it can work out */ live?: ReactNode | (() => ReactNode); now?: ReactNode; className?: string; /** names what `codes` are, shown beside the working's title */ scope?: ReactNode; /** when given, the figure itself opens the note */ children?: ReactNode }) {
  const { lang, snap, t, cycleId } = useApp(); const L = (ar: string, en: string) => lang === 'ar' ? ar : en
  const st = snap!.config.settings; const S = st.scores, P = st.points || { high: 30, medium: 20, low: 10, none: 20 }
  const N = master.codes.length
  /* numbers used by the worked examples, derived from the settings */
  const csEx = (S.yes + S.yes + S.partial) / 3                                   // code score example: yes, yes, partial, N/A
  const ovNum = P.high + P.medium / 2, ovDen = P.high + P.medium + P.low        // overall example: A high 100% approved, B medium 50% approved, C low not approved
  const fEarn = P.high + P.high / 2, fPos = P.high * 3                            // fulfilment example: one high-impact code, yes / partial / no
  type Note = { title: string; what: string; how: string; ex: ReactNode }
  const notes: Record<CalcKey, Note> = {
    overall: { title: t('overallCompliance'),
      what: L(`مدى امتثال الهيئة للكود كله (${N} كودًا)، محسوبًا بالنقاط، وليس فقط لما أُنجز حتى الآن.`, `How compliant the entity is with the whole Code (${N} codes), counted in points, not only with what has been done so far.`),
      how: L(`عاملان: (1) نقاط الكود حسب أثره: عالي ${P.high}، متوسط ${P.medium}، منخفض ${P.low}. (2) نتيجة الكود من إجاباته: نعم ${S.yes}%، جزئي ${S.partial}%، لا ${S.no}%. الكود يكسب نتيجته × نقاطه بعد اعتماده، وغير المعتمد يكسب صفرًا. الامتثال الكلي = مجموع النقاط المحققة ÷ مجموع نقاط كل الأكواد.`, `Two factors: (1) the code's points by impact: High ${P.high}, Medium ${P.medium}, Low ${P.low}. (2) the code's score from its answers: Yes ${S.yes}%, Partial ${S.partial}%, No ${S.no}%. A code earns its score × its points once approved; a code not yet approved earns zero. Overall compliance = points earned ÷ the points of all codes.`),
      ex: <>{L(`ثلاثة أكواد: «أ» عالي الأثر (${P.high} نقطة) معتمد ونتيجته 100%، «ب» متوسط (${P.medium} نقطة) معتمد ونتيجته 50%، «ج» منخفض (${P.low} نقاط) لم يُعتمد بعد.`, `Three codes: A is high impact (${P.high} points), approved, scoring 100%; B is medium (${P.medium} points), approved, scoring 50%; C is low (${P.low} points), not approved yet.`)}
        <bdi dir="ltr" className="calc">(100%×{P.high} + 50%×{P.medium} + 0×{P.low}) ÷ ({P.high}+{P.medium}+{P.low}) = {ovNum} ÷ {ovDen} = {Math.round(ovNum / ovDen * 100)}%</bdi></> },
    assessed: { title: t('evaluatedScore'),
      what: L('مستوى الامتثال في الأكواد التي تم تقييمها فقط، دون احتساب ما لم يُقيَّم بعد.', 'The compliance level of the codes that have been assessed, leaving out what is not assessed yet.'),
      how: L(`نفس طريقة الامتثال الكلي بالنقاط (عالي ${P.high}، متوسط ${P.medium}، منخفض ${P.low})، لكن على الأكواد المقيّمة فقط: النقاط المحققة ÷ نقاط الأكواد المقيّمة.`, `The same points method as overall compliance (High ${P.high}, Medium ${P.medium}, Low ${P.low}), but over the assessed codes only: points earned ÷ the points of the assessed codes.`),
      ex: <>{L(`كودان مقيّمان: عالي الأثر (${P.high} نقطة) نتيجته 100%، ومتوسط (${P.medium} نقطة) نتيجته 50%.`, `Two assessed codes: high impact (${P.high} points) scoring 100% and medium (${P.medium} points) scoring 50%.`)}
        <bdi dir="ltr" className="calc">(100%×{P.high} + 50%×{P.medium}) ÷ ({P.high}+{P.medium}) = {ovNum} ÷ {P.high + P.medium} = {Math.round(ovNum / (P.high + P.medium) * 100)}%</bdi></> },
    codeScore: { title: L('نتيجة الكود', 'Code score'),
      what: L('مدى استيفاء الكود الواحد، من 0% إلى 100%.', 'How far a single code is met, from 0% to 100%.'),
      how: L(`متوسط درجات متطلباته: نعم = ${S.yes}، جزئي = ${S.partial}، لا = ${S.no}. المتطلب «لا ينطبق» يُستبعد من المتوسط.`, `The average of its requirement scores: Yes = ${S.yes}, Partial = ${S.partial}, No = ${S.no}. A "Not applicable" requirement is left out of the average.`),
      ex: <>{L('كود فيه 4 متطلبات أُجيب عنها: نعم، نعم، جزئي، لا ينطبق. يبقى 3 متطلبات في الحساب:', 'A code with 4 requirements answered Yes, Yes, Partial, Not applicable. Three requirements stay in the calculation:')}
        <bdi dir="ltr" className="calc">({S.yes} + {S.yes} + {S.partial}) ÷ 3 = {Math.round(csEx)}%</bdi></> },
    gaps: { title: t('gaps'),
      what: L('عدد الأكواد المقيّمة التي لم تصل نتيجتها إلى 100%، أي فيها متطلب «جزئي» أو «لا».', 'How many assessed codes score below 100%, meaning they have a Partial or No requirement.'),
      how: L('نعدّ كل كود مقيّم نتيجته أقل من 100%.', 'Count every assessed code whose score is below 100%.'),
      ex: <>{L(`10 أكواد مقيّمة: 7 نتيجتها 100% و3 نتيجتها ${Math.round(csEx)}% أو أقل. إذن عدد الفجوات:`, `10 assessed codes: 7 score 100% and 3 score ${Math.round(csEx)}% or less. So the number of gaps is:`)}<bdi dir="ltr" className="calc">10 − 7 = 3</bdi></> },
    fulfil: { title: t('overallFulfilment'),
      what: L('كم نقطة كسبتها الهيئة من كل النقاط الممكنة في الكود. يعطي المتطلبات عالية الأثر وزنًا أكبر.', 'How many points the entity has earned out of all the points the Code offers. High-impact requirements weigh more.'),
      how: L(`النقاط المحققة ÷ النقاط الممكنة. كل متطلب يساوي نقاط أثر كوده (عالي ${P.high}، متوسط ${P.medium}، منخفض ${P.low}). نعم = كل النقاط، جزئي = نصفها، لا = صفر، ولا ينطبق يُستبعد. تُحتسب الأكواد المعتمدة فقط.`, `Points earned ÷ points possible. Each requirement is worth its code's impact points (High ${P.high}, Medium ${P.medium}, Low ${P.low}). Yes = all, Partial = half, No = none, Not applicable is left out. Only approved codes earn points.`),
      ex: <>{L(`كود معتمد أثره عالٍ فيه 3 متطلبات (كل متطلب ${P.high} نقطة): نعم، جزئي، لا.`, `An approved high-impact code with 3 requirements (${P.high} points each): Yes, Partial, No.`)}
        <bdi dir="ltr" className="calc">({P.high} + {P.high / 2} + 0) ÷ ({P.high}×3) = {fEarn} ÷ {fPos} = {Math.round(fEarn / fPos * 100)}%</bdi></> },
    fulfilAssessed: { title: t('fulfilAssessed'),
      what: L('نسبة النقاط المحققة في المتطلبات التي أُجيب عنها فقط.', 'The share of points earned on the requirements that have been answered.'),
      how: L('النقاط المحققة ÷ نقاط المتطلبات المُجابة (غير المُجاب و«لا ينطبق» خارج الحساب).', 'Points earned ÷ the points of answered requirements (unanswered and Not applicable are left out).'),
      ex: <>{L(`أُجيب عن متطلبين من كود أثره عالٍ: نعم وجزئي، والثالث لم يُجب عنه.`, `Two requirements of a high-impact code are answered Yes and Partial; the third is unanswered.`)}
        <bdi dir="ltr" className="calc">({P.high} + {P.high / 2}) ÷ ({P.high}×2) = {fEarn} ÷ {P.high * 2} = {Math.round(fEarn / (P.high * 2) * 100)}%</bdi></> },
    pointsLost: { title: t('pointsLostShort'),
      what: L('النقاط التي ضاعت بسبب إجابات «جزئي» أو «لا». تبيّن أين يمكن رفع النتيجة.', 'The points lost to Partial or No answers. It shows where the result can be raised.'),
      how: L('لكل متطلب «لا» تُفقد كل نقاطه، ولكل متطلب «جزئي» يُفقد نصفها. نجمع المفقود.', 'A No requirement loses all its points, a Partial one loses half. Add up what was lost.'),
      ex: <>{L(`كود أثره عالٍ (${P.high} نقطة للمتطلب): متطلب «لا» ومتطلب «جزئي».`, `A high-impact code (${P.high} points per requirement): one No and one Partial.`)}
        <bdi dir="ltr" className="calc">{P.high} + {P.high / 2} = {P.high * 1.5}</bdi></> },
    readiness: { title: t('readiness'),
      what: L('نسبة الأكواد التي اعتمدها المراجع من كل الأكواد.', 'The share of all codes that the reviewer has approved.'),
      how: L('الأكواد المعتمدة ÷ كل الأكواد.', 'Approved codes ÷ all codes.'),
      ex: <>{L(`اعتُمد 111 كودًا من ${N}.`, `111 of ${N} codes are approved.`)}<bdi dir="ltr" className="calc">111 ÷ {N} = {Math.round(111 / N * 100)}%</bdi></> },
    approvedOf: { title: t('approved'),
      what: L('عدد الأكواد المعتمدة من أكواد هذا الصف أو هذه البطاقة.', 'How many of the codes in this row or card are approved.'),
      how: L('الأكواد المعتمدة / كل أكواد الصف. الشريط الأخضر يمثل النسبة نفسها.', 'Approved codes / all codes of the row. The green bar shows the same share.'),
      ex: <>{L('إدارة عليها 20 كودًا، اعتُمد منها 5.', 'A department has 20 codes and 5 are approved.')}<bdi dir="ltr" className="calc">5/20 = 25%</bdi></> },
    stDone: { title: t('stDone'),
      what: L('الأكواد التي انتهى العمل عليها واعتمدها المراجع.', 'Codes that are finished and approved by the reviewer.'),
      how: L(`نعدّ الأكواد المعتمدة. الرقم الصغير عدد متطلباتها، والشريط نصيبها من ${N} كودًا.`, `Count the approved codes. The small number is their requirements, and the bar is their share of the ${N} codes.`),
      ex: <>{L(`اعتُمد 111 كودًا.`, `111 codes are approved.`)}<bdi dir="ltr" className="calc">111 ÷ {N} = {Math.round(111 / N * 100)}%</bdi></> },
    stProgress: { title: t('stInProgress'),
      what: L('الأكواد التي بدأ العمل عليها ولم تُعتمد بعد.', 'Codes that have been started but are not approved yet.'),
      how: L('مسودة + مُرسل للمراجعة + مُعاد للتعديل.', 'Draft + submitted for review + returned for changes.'),
      ex: <>{L('68 مسودة، 74 مُرسلًا، 34 مُعادًا.', '68 drafts, 74 submitted, 34 returned.')}<bdi dir="ltr" className="calc">68 + 74 + 34 = 176</bdi></> },
    stPending: { title: t('stNotStarted'),
      what: L('الأكواد التي لم تُحفظ لها أي إجابة حتى الآن.', 'Codes with no saved answer so far.'),
      how: L('كل الأكواد − المنجز − قيد التنفيذ.', 'All codes − done − in progress.'),
      ex: <><bdi dir="ltr" className="calc">{N} − 111 − 176 = {N - 287}</bdi></> },
    reqAnswers: { title: t('reqAnswers'),
      what: L('كم متطلبًا أُجيب عنه من كل متطلبات الكود، وكيف توزعت الإجابات.', 'How many of the Code\'s requirements are answered, and how the answers split.'),
      how: L('المتطلبات المُجابة (نعم + جزئي + لا + لا ينطبق) ÷ كل المتطلبات. الشريط الملوّن يوزّعها.', 'Answered requirements (Yes + Partial + No + Not applicable) ÷ all requirements. The coloured bar splits them.'),
      ex: <>{L('346 نعم، 118 جزئي، 79 لا، 42 لا ينطبق، من 786 متطلبًا.', '346 Yes, 118 Partial, 79 No, 42 Not applicable, out of 786 requirements.')}<bdi dir="ltr" className="calc">346 + 118 + 79 + 42 = 585 → 585 ÷ 786 = 74%</bdi></> },
    answerMix: { title: t('answerMix'),
      what: L('توزيع إجابات المتطلبات: كم «نعم» وكم «جزئي» وكم «لا» وكم لم يُجب عنه.', 'How requirement answers split: how many Yes, Partial, No and unanswered.'),
      how: L('نعدّ المتطلبات في كل إجابة. في وضع النسبة: عدد الإجابة ÷ كل متطلبات الصف.', 'Count the requirements under each answer. In percentage mode: the answer\'s count ÷ all requirements of the row.'),
      ex: <>{L('صف فيه 50 متطلبًا، منها 30 «نعم».', 'A row has 50 requirements and 30 are Yes.')}<bdi dir="ltr" className="calc">30 ÷ 50 = 60%</bdi></> },
    pctOfCodes: { title: L('النسبة من الأكواد', 'Share of the codes'),
      what: L('نصيب هذه الحالة من كل الأكواد.', 'This status\'s share of all the codes.'),
      how: L('عدد الأكواد في هذه الحالة ÷ كل الأكواد.', 'Codes in this status ÷ all codes.'),
      ex: <>{L(`74 كودًا بانتظار المراجعة من ${N}.`, `74 of ${N} codes are awaiting review.`)}<bdi dir="ltr" className="calc">74 ÷ {N} = {Math.round(74 / N * 100)}%</bdi></> },
    daysLeft: { title: L('الأيام المتبقية', 'Days left'),
      what: L('كم يومًا بقي حتى تاريخ الاستحقاق. الحلقة تبيّن كم انقضى من مدة الدورة.', 'How many days remain until the due date. The ring shows how much of the cycle has passed.'),
      how: L('الأيام المتبقية = تاريخ الاستحقاق − اليوم. الحلقة = الأيام المنقضية ÷ مدة الدورة كلها.', 'Days left = due date − today. Ring = days passed ÷ the whole length of the cycle.'),
      ex: <>{L('دورة من 1 نوفمبر إلى 15 ديسمبر (44 يومًا)، واليوم 30 نوفمبر.', 'A cycle from 1 November to 15 December (44 days), and today is 30 November.')}{L(' المتبقي 15 يومًا، والمنقضي 29 يومًا من 44:', ' 15 days are left, and 29 of the 44 days have passed:')}<bdi dir="ltr" className="calc">29 ÷ 44 = 66%</bdi></> },
    pace: { title: L('معدل الإنجاز المطلوب', 'Required pace'),
      what: L('كم كودًا يجب اعتماده في كل يوم عمل للانتهاء قبل الاستحقاق، مقارنة بما أُنجز فعلًا في آخر 7 أيام.', 'How many codes must be approved each working day to finish by the due date, compared with what was actually done in the last 7 days.'),
      how: L('المطلوب يوميًا = الأكواد غير المعتمدة ÷ أيام العمل المتبقية (دون العطلة الأسبوعية والعطلات الرسمية). «على المسار» إذا كان متوسط آخر 7 أيام (المُرسل والمعتمد ÷ 5 أيام عمل) يساوي 90% من المطلوب أو أكثر، «معرّض للخطر» بين 50% و90%، و«متأخر» أقل من 50%.', 'Needed per day = codes not yet approved ÷ working days left (weekends and public holidays excluded). "On track" when the last-7-days average (submitted and approved ÷ 5 working days) is 90% of the need or more, "At risk" between 50% and 90%, "Behind" below 50%.'),
      ex: <>{L('بقي 260 كودًا و13 يوم عمل، وأُرسل في آخر 7 أيام 60 كودًا.', '260 codes remain with 13 working days left, and 60 codes were submitted in the last 7 days.')}<bdi dir="ltr" className="calc">260 ÷ 13 = 20 · 60 ÷ 5 = 12 · 12 ÷ 20 = 60%</bdi>{L('النتيجة: معرّض للخطر.', 'Result: at risk.')}</> },
    progress: { title: t('progress'),
      what: L('كم أنجز المقيّم من الأكواد المسندة إليه (ما أرسله للمراجعة وما اعتُمد).', 'How much of the evaluator\'s assigned codes are done (submitted for review or approved).'),
      how: L('(المُرسل + المعتمد) ÷ الأكواد المسندة إليه.', '(Submitted + approved) ÷ the codes assigned to them.'),
      ex: <>{L('مقيّم عليه 50 كودًا: أرسل 10 واعتُمد له 15.', 'An evaluator has 50 codes: 10 submitted and 15 approved.')}<bdi dir="ltr" className="calc">(10 + 15) ÷ 50 = 50%</bdi></> },
    evQuestions: { title: t('evQTab'),
      what: L('عدد أكواد المقيّم التي ما زالت فيها أسئلة الدليل الثلاثة (وثيقة منظِّمة، إثبات التنفيذ، مراقبة الجودة) دون إجابة.', 'How many of the evaluator\'s codes still have the three evidence questions (governing document, proof of execution, quality monitoring) unanswered.'),
      how: L('نعدّ كل كود بدأ العمل عليه وفيه سؤال دليل واحد على الأقل لم يُجب عنه.', 'Count every started code that has at least one evidence question unanswered.'),
      ex: <>{L('مقيّم بدأ 30 كودًا، و26 منها مكتملة أسئلة الدليل. إذن الرقم الظاهر:', 'An evaluator has started 30 codes and 26 of them have all evidence questions answered. So the figure shown is:')}<bdi dir="ltr" className="calc">30 − 26 = 4</bdi></> },
    deptScore: { title: L('نتيجة الإدارة', 'Department score'),
      what: L('مدى امتثال الإدارة لأكوادها هي، بالأدلة المقبولة فقط. لذلك تُقارن إدارة عليها 190 كودًا بإدارة عليها 20 على أساس واحد: الدرجة الكاملة 100% للجميع.', 'How far the department complies with its own codes, counting accepted evidence only. So a department with 190 codes and one with 20 are compared on the same basis: full marks are 100% for both.'),
      how: L(`النقاط المحققة ÷ نقاط أكواد الإدارة كلها (عالي ${P.high}، متوسط ${P.medium}، منخفض ${P.low}). الكود يكسب نتيجته × نقاطه بعد اعتماده. الإجابة «نعم» أو «جزئي» بلا دليل مقبول تكسب صفرًا، والكود غير المعتمد يكسب صفرًا. الدليل المقبول: مرفق بالمتطلب ولم يقيّمه المراجع «ضعيف».`, `Points earned ÷ the points of all the department's codes (High ${P.high}, Medium ${P.medium}, Low ${P.low}). A code earns its score × its points once approved. A Yes or Partial without accepted evidence earns zero, and so does a code not yet approved. Accepted evidence is attached to the requirement and was not rated Weak by the reviewer.`),
      ex: <>{L(`إدارة عليها كودان عاليا الأثر: الأول معتمد بنتيجة 100% بأدلة مقبولة، والثاني غير معتمد.`, `A department has two high-impact codes: one approved at 100% with accepted evidence, one not approved.`)}<bdi dir="ltr" className="calc">{P.high} ÷ ({P.high}×2) = 50%</bdi></> },
    points: { title: t('points'),
      what: L('نقاط المقيّم في الترتيب. تجمع بين سرعة الاعتماد وجودة النتيجة.', 'The evaluator\'s points in the standings. They combine how much is approved with how good the result is.'),
      how: L('نصف نسبة الاعتماد + نصف نسبة الامتثال على الأكواد المكتملة الإجابة.', 'Half the approval rate + half the compliance on fully answered codes.'),
      ex: <>{L('مقيّم عليه 50 كودًا، اعتُمد منها 40 (80%)، ونتيجة امتثاله 70%.', 'An evaluator has 50 codes, 40 approved (80%), with a compliance score of 70%.')}<bdi dir="ltr" className="calc">0.5×80 + 0.5×70 = 75</bdi></> },
    approvalRate: { title: L('نسبة الاعتماد', 'Approval rate'),
      what: L('نسبة أكواد هذا الصف التي اعتمدها المراجع.', 'The share of this row\'s codes that the reviewer approved.'),
      how: L('الأكواد المعتمدة ÷ كل أكواد الصف.', 'Approved codes ÷ all codes of the row.'),
      ex: <>{L('صف فيه 50 كودًا، اعتُمد منها 40.', 'A row has 50 codes and 40 are approved.')}<bdi dir="ltr" className="calc">40 ÷ 50 = 80%</bdi></> },
    fulfilPct: { title: t('fulfilment'),
      what: L('نسبة النقاط المحققة من النقاط الممكنة لهذا الصف.', 'The share of this row\'s possible points that were earned.'),
      how: L(`النقاط المحققة ÷ النقاط الممكنة. كل متطلب يساوي نقاط أثر كوده (عالي ${P.high}، متوسط ${P.medium}، منخفض ${P.low}). نعم = كل النقاط، جزئي = نصفها، لا وغير المُجاب = صفر، ولا ينطبق يُستبعد.`, `Points earned ÷ points possible. Each requirement is worth its code's impact points (High ${P.high}, Medium ${P.medium}, Low ${P.low}). Yes = all, Partial = half, No and unanswered = none, Not applicable is left out.`),
      ex: <>{L(`صف فيه 4 متطلبات من أكواد عالية الأثر: نعم، جزئي، لا، وواحد لم يُجب عنه.`, `A row has 4 requirements of high-impact codes: Yes, Partial, No, and one unanswered.`)}
        <bdi dir="ltr" className="calc">({P.high} + {P.high / 2} + 0 + 0) ÷ ({P.high}×4) = {fEarn} ÷ {P.high * 4} = {Math.round(fEarn / (P.high * 4) * 100)}%</bdi></> },
    share: { title: L('النسبة من الكود', 'Share of the Code'),
      what: L('كم تمثل أكواد هذه الإدارة من الكود كله.', 'How much of the whole Code this department\'s codes represent.'),
      how: L(`أكواد الإدارة ÷ ${N} كودًا. إذا كانت أقل من 1% تُكتب «<1%».`, `The department's codes ÷ ${N} codes. Below 1% it is written "<1%".`),
      ex: <>{L(`إدارة عليها 74 كودًا.`, `A department has 74 codes.`)}<bdi dir="ltr" className="calc">74 ÷ {N} = {Math.round(74 / N * 100)}%</bdi></> },
    tiles: { title: L('أرقام البطاقات', 'The numbers on the cards'),
      what: L('كل بطاقة تعرض ثلاثة أرقام لأكوادها: المعتمد من الإجمالي، شريط نسبة الاعتماد، ونتيجة الامتثال لما تم تقييمه.', 'Each card shows three numbers for its codes: approved out of the total, a bar of the approval share, and the compliance score of what was assessed.'),
      how: L('المعتمد = الأكواد المعتمدة / أكواد البطاقة. النسبة الملوّنة = نتيجة الامتثال المحسوبة بنقاط الأثر على الأكواد المكتملة الإجابة فقط.', 'Approved = approved codes / the card\'s codes. The coloured percentage = the compliance score in impact points over fully answered codes only.'),
      ex: <>{L(`محور فيه 54 كودًا، اعتُمد منها 12، فيُكتب «12/54» ويمتلئ الشريط بنسبة:`, `A pillar has 54 codes and 12 are approved, so it reads "12/54" and the bar fills to:`)}<bdi dir="ltr" className="calc">12 ÷ 54 = 22%</bdi>{L('وإذا كانت نتيجة أكواده المكتملة 80% فتظهر «80%» بجانبه.', 'And if its completed codes score 80%, "80%" is shown beside it.')}</> },
    heat: { title: L('خريطة المحاور الفرعية', 'Sub-pillar heat map'),
      what: L('نتيجة الامتثال لكل محور فرعي. اللون يبيّن المستوى بنظرة واحدة.', 'The compliance score of each sub-pillar. The colour shows the level at a glance.'),
      how: L('لكل محور فرعي: النقاط المحققة ÷ نقاط أكواده المقيّمة. أخضر 80% فأكثر، أصفر 50–79%، أحمر أقل من 50%، ورمادي لم يُقيَّم بعد. مرّر المؤشر على أي خلية لترى حسابها هي.', 'For each sub-pillar: points earned ÷ the points of its assessed codes. Green 80%+, amber 50–79%, red below 50%, grey not assessed yet. Hover any cell to see its own working.'),
      ex: <>{L(`محور فرعي فيه كودان مقيّمان: عالي الأثر (${P.high} نقطة) نتيجته 100%، ومنخفض (${P.low} نقاط) نتيجته 0%.`, `A sub-pillar has two assessed codes: high impact (${P.high} points) scoring 100% and low (${P.low} points) scoring 0%.`)}<bdi dir="ltr" className="calc">(100%×{P.high} + 0×{P.low}) ÷ ({P.high}+{P.low}) = {Math.round(100 * P.high / (P.high + P.low))}%</bdi></> },
    trend: { title: L('الاتجاه عبر الدورات', 'Trend across cycles'),
      what: L('كيف تغيّرت الجاهزية والامتثال من دورة إلى أخرى.', 'How readiness and compliance changed from one cycle to the next.'),
      how: L('لكل دورة مغلقة (عدا التجريبية) وللدورة الحالية: الجاهزية = المعتمد ÷ كل الأكواد، والامتثال = النقاط المحققة ÷ نقاط الأكواد المعتمدة. مرّر المؤشر على أي نقطة في الرسم لترى حسابها.', 'For each closed cycle (testing cycles left out) and the current one: readiness = approved ÷ all codes, and compliance = points earned ÷ the points of the approved codes. Hover any point on the chart to see its working.'),
      ex: <>{L(`الدورة الأولى: اعتُمد 111 من ${N}. الدورة الثانية: اعتُمد 200.`, `First cycle: 111 of ${N} approved. Second cycle: 200 approved.`)}<bdi dir="ltr" className="calc">{Math.round(111 / N * 100)}% → {Math.round(200 / N * 100)}%</bdi></> },
    byProject: { title: L('النتيجة حسب المشروع', 'Score by project'),
      what: L('نتيجة الامتثال للأكواد المرتبطة بكل مشروع.', 'The compliance score of the codes linked to each project.'),
      how: L('نتيجة ما تم تقييمه من أكواد المشروع، محسوبة بنقاط الأثر. الكود المرتبط بأكثر من مشروع يُحسب في كل واحد منها.', 'The score of the project\'s assessed codes, in impact points. A code linked to several projects counts in each.'),
      ex: <>{L(`مشروع له كودان مقيّمان: عالي الأثر نتيجته 100% ومتوسط نتيجته 50%.`, `A project has two assessed codes: high impact scoring 100% and medium scoring 50%.`)}<bdi dir="ltr" className="calc">(100%×{P.high} + 50%×{P.medium}) ÷ ({P.high}+{P.medium}) = {Math.round(ovNum / (P.high + P.medium) * 100)}%</bdi></> },
    evCoverage: { title: t('evidenceCoverage'),
      what: L('نسبة المتطلبات المُجابة التي أُرفق لها دليل.', 'The share of answered requirements that have evidence attached.'),
      how: L('المتطلبات المُجابة التي لها دليل ÷ كل المتطلبات المُجابة («لا ينطبق» خارج الحساب).', 'Answered requirements with evidence ÷ all answered requirements (Not applicable is left out).'),
      ex: <>{L('أُجيب عن 500 متطلب، ولـ 350 منها دليل.', '500 requirements are answered and 350 of them have evidence.')}<bdi dir="ltr" className="calc">350 ÷ 500 = 70%</bdi></> },
    evVerdict: { title: t('reviewerVerdict'),
      what: L('حكم المراجع على الأدلة: كم دليلًا قوي وكم دليلًا ضعيف.', 'The reviewer\'s verdict on the evidence: how many are strong and how many weak.'),
      how: L('نعدّ المتطلبات التي قيّم المراجع دليلها «قوي»، ثم «ضعيف». «غير مقيّم» = لها دليل ولم يُحكم عليه بعد.', 'Count the requirements whose evidence the reviewer rated Strong, then Weak. "Unrated" = has evidence that is not judged yet.'),
      ex: <>{L('350 متطلبًا لها دليل: 200 قوي، 30 ضعيف.', '350 requirements have evidence: 200 strong, 30 weak.')}{L(' يظهر «200 / 30»، وغير المقيّم:', ' It reads "200 / 30", and the unrated are:')}<bdi dir="ltr" className="calc">350 − (200 + 30) = 120</bdi></> },
    evFolders: { title: L('أرقام مجلدات الأدلة', 'Evidence folder numbers'),
      what: L('حالة مجلد كل كود في المجلد المشترك: فيه أدلة، فارغ، أو غير موجود.', 'The state of each code\'s folder in the shared folder: has evidence, empty, or missing.'),
      how: L(`«فيها أدلة» = مجلدات فيها ملف واحد على الأقل. «فارغة» = المجلد موجود بلا ملفات. «بلا مجلد» = لا مجلد يحمل رقم الكود. مجموع الثلاثة = ${N}. النسبة = العدد ÷ ${N}.`, `"With evidence" = folders holding at least one file. "Empty" = the folder exists with no file. "No folder" = no folder carries the code number. The three add up to ${N}. Percentage = count ÷ ${N}.`),
      ex: <>{L('من 371 كودًا: 224 مجلدًا فيها ملفات، 59 مجلدًا فارغًا، و88 كودًا بلا مجلد.', 'Of 371 codes: 224 folders hold files, 59 folders are empty, and 88 codes have no folder.')}<bdi dir="ltr" className="calc">224 + 59 + 88 = 371 · 224 ÷ 371 = 60%</bdi></> },
    myProgress: { title: t('progress'),
      what: L('كم أنجزتَ من الأكواد المسندة إليك.', 'How much of your assigned codes you have done.'),
      how: L('(ما أرسلته للمراجعة + ما اعتُمد) ÷ كل أكوادك.', '(What you submitted for review + what is approved) ÷ all your codes.'),
      ex: <>{L('عليك 40 كودًا: أرسلت 8 واعتُمد 12.', 'You have 40 codes: 8 submitted and 12 approved.')}<bdi dir="ltr" className="calc">(8 + 12) ÷ 40 = 50%</bdi></> },
  }
  const n = notes[k]
  /* ---------- the working of the figure on screen ---------- */
  const cy = cycleId!, cfg = snap!.config, cs = codes || master.codes
  const num = (x: number) => (Math.round(x * 10) / 10).toLocaleString('en')
  const pct = (a: number, b: number) => b ? (a / b * 100 > 0 && a / b * 100 < 1 ? (a / b * 100).toFixed(1) : String(Math.round(a / b * 100))) + '%' : '—'
  const IMP: [Impact | 'none', string][] = [['high', t('high')], ['medium', t('medium')], ['low', t('low')], ['none', L('غير محدد', 'Unspecified')]]
  const Eq = ({ children: c, res }: { children: ReactNode; res?: boolean }) => <bdi dir="ltr" className={`calc ${res ? 'res' : ''}`}>{c}</bdi>
  const none = (msg: string) => <ul><li>{msg}</li></ul>
  const facts = () => cs.map(c => { const e = effective(snap!, cy, c.id); const imp = effectiveImpact(c, cfg) as Impact | 'none'; return { c, e, imp, w: codePoints(cfg, imp), s: codeScore(e.answer, c, cfg) } })
  const states = () => { const m = { approved: 0, submitted: 0, returned: 0, draft: 0, none: 0 }; for (const c of cs) m[effective(snap!, cy, c.id).state]++; return m }
  /* compliance in points: every code is worth its impact points and earns score × points. Shown per impact level, with one real code as the pattern.
     `zeroRest`: codes outside `take` earn zero but still count in the possible points (overall); otherwise they are left out (assessed). */
  const weighted = (take: (f: ReturnType<typeof facts>[number]) => boolean, zeroRest: boolean, F = facts()) => {
    const rowsI = IMP.map(([imp, label]) => { const g = F.filter(f => f.imp === imp); const inn = g.filter(f => take(f) && f.s !== null); const base = zeroRest ? g.filter(f => !take(f) || f.s !== null) : inn; const pts = codePoints(cfg, imp)
      return { label, pts, n: base.length, k: inn.length, earned: inn.reduce((a, f) => a + (f.s as number) / 100 * pts, 0), possible: base.length * pts } }).filter(r => r.n > 0 || r.k > 0)
    const top = rowsI.reduce((a, r) => a + r.earned, 0), bot = rowsI.reduce((a, r) => a + r.possible, 0)
    if (!bot) return none(L('لا توجد أكواد تدخل في هذا الحساب بعد.', 'No codes enter this calculation yet.'))
    const inAll = F.filter(f => take(f) && f.s !== null); const one = inAll.find(f => (f.s as number) > 0 && (f.s as number) < 100) || inAll[0]
    return <><table><thead><tr><th>{t('impact')}</th><th>{L('نقاط الكود', 'Points per code')}</th><th>{zeroRest ? L('كل الأكواد', 'All codes') : L('أكواد مقيّمة', 'Assessed')}</th>{zeroRest && <th>{t('approved')}</th>}<th>{L('النقاط المحققة', 'Points earned')}</th><th>{L('النقاط الممكنة', 'Points possible')}</th></tr></thead>
      <tbody>{rowsI.map(r => <tr key={r.label}><td>{r.label}</td><td className="num">{r.pts}</td><td className="num">{r.n}</td>{zeroRest && <td className="num">{r.k}</td>}<td className="num">{num(r.earned)}</td><td className="num">{num(r.possible)}</td></tr>)}</tbody></table>
      {one && <><ul><li>{L('كل كود يكسب نتيجته × نقاطه. مثلًا الكود', 'Each code earns its score × its points. For instance code')} <b className="num">{one.c.id}</b> ({IMP.find(x => x[0] === one.imp)![1]}{L('، نتيجته', ', scoring')} <span className="num">{num(one.s as number)}%</span>):</li></ul><Eq>{num(one.s as number)}% × {one.w} = {num((one.s as number) / 100 * one.w)}</Eq></>}
      <ul><li>{L('مجموع النقاط المحققة:', 'Total points earned:')}</li></ul><Eq>{rowsI.map(r => num(r.earned)).join(' + ')} = {num(top)}</Eq>
      <ul><li>{zeroRest ? L('مجموع نقاط كل الأكواد (العدد × النقاط):', 'Total points of all codes (count × points):') : L('مجموع نقاط الأكواد المقيّمة (العدد × النقاط):', 'Total points of the assessed codes (count × points):')}</li></ul><Eq>{rowsI.map(r => `${r.n}×${r.pts}`).join(' + ')} = {num(bot)}</Eq>
      <Eq res>{num(top)} ÷ {num(bot)} = {pct(top, bot)}</Eq></> }
  /* points: Σ earned ÷ Σ possible, shown per points value of a requirement */
  const points = (ao: boolean, answeredOnly: boolean) => { const R = fulfilRows(snap!, cy, ao, cs).filter(r => r.counted && (!answeredOnly || r.status))
    const vals = [...new Set(R.map(r => r.pts))].sort((a, b) => b - a); const g = vals.map(v => { const x = R.filter(r => r.pts === v); const y = x.filter(r => r.status === 'yes').length, pa = x.filter(r => r.status === 'partial').length; return { v, n: x.length, y, pa, z: x.length - y - pa } })
    const earned = g.reduce((a, r) => a + r.y * r.v + r.pa * r.v / 2, 0), possible = g.reduce((a, r) => a + r.n * r.v, 0)
    if (!possible) return none(L('لا توجد متطلبات تدخل في هذا الحساب بعد.', 'No requirements enter this calculation yet.'))
    return <><table><thead><tr><th>{L('نقاط المتطلب', 'Points each')}</th><th>{L('المتطلبات', 'Requirements')}</th><th>{t('yes')}</th><th>{t('partial')}</th><th>{answeredOnly ? t('no') : L('لا / لم يُجب', 'No / unanswered')}</th></tr></thead>
      <tbody>{g.map(r => <tr key={r.v}><td className="num">{r.v}</td><td className="num">{r.n}</td><td className="num">{r.y}</td><td className="num">{r.pa}</td><td className="num">{r.z}</td></tr>)}</tbody></table>
      <ul><li>{L('النقاط المحققة (نعم × النقاط + جزئي × نصفها):', 'Points earned (Yes × points + Partial × half):')}</li></ul><Eq>{g.map(r => `${r.y}×${r.v} + ${r.pa}×${r.v / 2}`).join(' + ')} = {num(earned)}</Eq>
      <ul><li>{L('النقاط الممكنة (المتطلبات × النقاط):', 'Points possible (requirements × points):')}</li></ul><Eq>{g.map(r => `${r.n}×${r.v}`).join(' + ')} = {num(possible)}</Eq>
      <Eq res>{num(earned)} ÷ {num(possible)} = {pct(earned, possible)}</Eq></> }
  const ratio = (a: number, b: number, la: string, lb: string) => <><ul><li>{la}: <b className="num">{a.toLocaleString('en')}</b></li><li>{lb}: <b className="num">{b.toLocaleString('en')}</b></li></ul><Eq res>{a.toLocaleString('en')} ÷ {b.toLocaleString('en')} = {pct(a, b)}</Eq></>
  const built: Partial<Record<CalcKey, () => ReactNode>> = {
    overall: () => weighted(f => f.e.state === 'approved', true),
    deptScore: () => { const C = new Map(cs.map(c => [c.id, competitionScore(snap!, cy, c)])); const un = [...C.values()].reduce((a, x) => a + x.unbacked, 0)
      return <>{weighted(f => f.e.state === 'approved', true, facts().map(f => ({ ...f, s: C.get(f.c.id)!.score })))}{un > 0 && <ul><li>{L('إجابات «نعم» أو «جزئي» لم تكسب نقاطًا لعدم وجود دليل مقبول:', 'Yes or Partial answers that earned nothing for want of accepted evidence:')} <b className="num">{un}</b></li></ul>}</> },
    assessed: () => weighted(f => approvedOnly ? f.e.state === 'approved' : isComplete(f.e.answer, f.c), false),
    heat: () => weighted(f => approvedOnly ? f.e.state === 'approved' : isComplete(f.e.answer, f.c), false), byProject: undefined,
    gaps: () => { const F = facts().filter(f => (approvedOnly ? f.e.state === 'approved' : isComplete(f.e.answer, f.c)) && f.s !== null); const full = F.filter(f => (f.s as number) >= 100).length
      return <><ul><li>{L('أكواد مقيّمة', 'Assessed codes')}: <b className="num">{F.length}</b></li><li>{L('منها نتيجتها 100%', 'Of them scoring 100%')}: <b className="num">{full}</b></li></ul><Eq res>{F.length} − {full} = {F.length - full}</Eq></> },
    codeScore: () => { const f = facts()[0]; if (!f || !f.e.answer) return none(L('لم يُجب عن هذا الكود بعد.', 'This code is not answered yet.'))
      const st = f.c.requirements.map(r => f.e.answer!.items[String(r.n)]?.status ?? null); const y = st.filter(x => x === 'yes').length, pa = st.filter(x => x === 'partial').length, no = st.filter(x => x === 'no').length, na = st.filter(x => x === 'na').length, un = st.filter(x => !x).length
      if (!(y + pa + no)) return none(L('لا توجد متطلبات مُجابة بنعم أو جزئي أو لا.', 'No requirement is answered Yes, Partial or No.'))
      return <><ul><li>{t('yes')} <b className="num">{y}</b> · {t('partial')} <b className="num">{pa}</b> · {t('no')} <b className="num">{no}</b>{na > 0 && <> · {t('na')} <b className="num">{na}</b> ({L('مستبعد', 'left out')})</>}{un > 0 && <> · {L('لم يُجب', 'unanswered')} <b className="num">{un}</b> ({L('مستبعد', 'left out')})</>}</li></ul>
        <Eq res>({y}×{S.yes} + {pa}×{S.partial} + {no}×{S.no}) ÷ {y + pa + no} = {pct(y * S.yes + pa * S.partial + no * S.no, (y + pa + no) * 100)}</Eq></> },
    fulfil: () => points(true, false), fulfilPct: () => points(approvedOnly, false), fulfilAssessed: () => points(approvedOnly, true),
    pointsLost: () => { const R = fulfilRows(snap!, cy, approvedOnly, cs).filter(r => r.status === 'no' || r.status === 'partial'); const vals = [...new Set(R.map(r => r.pts))].sort((a, b) => b - a)
      const g = vals.map(v => ({ v, no: R.filter(r => r.pts === v && r.status === 'no').length, pa: R.filter(r => r.pts === v && r.status === 'partial').length })); const lost = g.reduce((a, r) => a + r.no * r.v + r.pa * r.v / 2, 0)
      if (!g.length) return none(L('لا توجد إجابات «لا» أو «جزئي».', 'There are no No or Partial answers.'))
      return <><table><thead><tr><th>{L('نقاط المتطلب', 'Points each')}</th><th>{t('no')}</th><th>{t('partial')}</th></tr></thead><tbody>{g.map(r => <tr key={r.v}><td className="num">{r.v}</td><td className="num">{r.no}</td><td className="num">{r.pa}</td></tr>)}</tbody></table>
        <ul><li>{L('لا × كل النقاط + جزئي × نصفها:', 'No × all the points + Partial × half:')}</li></ul><Eq res>{g.map(r => `${r.no}×${r.v} + ${r.pa}×${r.v / 2}`).join(' + ')} = {num(lost)}</Eq></> },
    readiness: () => { const m = states(); return ratio(m.approved, cs.length, L('أكواد معتمدة', 'Approved codes'), L('كل الأكواد', 'All codes')) },
    approvedOf: () => { const m = states(); return ratio(m.approved, cs.length, L('أكواد معتمدة', 'Approved codes'), L('أكواد هذا الصف', 'Codes of this row')) },
    approvalRate: () => { const m = states(); return ratio(m.approved, cs.length, L('أكواد معتمدة', 'Approved codes'), L('أكواد هذا الصف', 'Codes of this row')) },
    stDone: () => { const m = states(); return ratio(m.approved, cs.length, L('أكواد معتمدة', 'Approved codes'), L('كل الأكواد', 'All codes')) },
    stProgress: () => { const m = states(); return <><ul><li>{t('draft')} <b className="num">{m.draft}</b> · {t('submitted')} <b className="num">{m.submitted}</b> · {t('returned')} <b className="num">{m.returned}</b></li></ul><Eq res>{m.draft} + {m.submitted} + {m.returned} = {m.draft + m.submitted + m.returned}</Eq></> },
    stPending: () => { const m = states(); const pr = m.draft + m.submitted + m.returned; return <><ul><li>{L('كل الأكواد', 'All codes')} <b className="num">{cs.length}</b> · {t('stDone')} <b className="num">{m.approved}</b> · {t('stInProgress')} <b className="num">{pr}</b></li></ul><Eq res>{cs.length} − {m.approved} − {pr} = {m.none}</Eq></> },
    reqAnswers: () => { const R = fulfilRows(snap!, cy, approvedOnly, cs); const c = (x: string | null) => R.filter(r => r.status === x).length; const y = c('yes'), pa = c('partial'), no = c('no'), na = c('na'); const ans = y + pa + no + na
      return <><ul><li>{t('yes')} <b className="num">{y}</b> · {t('partial')} <b className="num">{pa}</b> · {t('no')} <b className="num">{no}</b> · {t('na')} <b className="num">{na}</b></li><li>{L('كل المتطلبات', 'All requirements')}: <b className="num">{R.length}</b></li></ul><Eq>{y} + {pa} + {no} + {na} = {ans}</Eq><Eq res>{ans} ÷ {R.length} = {pct(ans, R.length)}</Eq></> },
    answerMix: () => { const R = fulfilRows(snap!, cy, approvedOnly, cs); const c = (x: string | null) => R.filter(r => r.status === x).length; const y = c('yes')
      return <><ul><li>{t('yes')} <b className="num">{y}</b> · {t('partial')} <b className="num">{c('partial')}</b> · {t('no')} <b className="num">{c('no')}</b> · {t('na')} <b className="num">{c('na')}</b> · {L('لم يُجب', 'unanswered')} <b className="num">{c(null)}</b></li><li>{L('مثلًا نسبة «نعم» من كل المتطلبات:', 'For example the share of Yes among all requirements:')}</li></ul><Eq res>{y} ÷ {R.length} = {pct(y, R.length)}</Eq></> },
    progress: () => { const m = states(); return <><ul><li>{t('submitted')} <b className="num">{m.submitted}</b> · {t('approved')} <b className="num">{m.approved}</b> · {L('الأكواد المسندة', 'Assigned codes')} <b className="num">{cs.length}</b></li></ul><Eq res>({m.submitted} + {m.approved}) ÷ {cs.length} = {pct(m.submitted + m.approved, cs.length)}</Eq></> },
    myProgress: () => { const m = states(); return <><ul><li>{t('submitted')} <b className="num">{m.submitted}</b> · {t('approved')} <b className="num">{m.approved}</b> · {L('أكوادك', 'Your codes')} <b className="num">{cs.length}</b></li></ul><Eq res>({m.submitted} + {m.approved}) ÷ {cs.length} = {pct(m.submitted + m.approved, cs.length)}</Eq></> },
    points: () => { const r = rollup(snap!, cy, cs, false); const a = r.total ? r.approved / r.total * 100 : 0; const sc = r.score ?? 0
      return <><ul><li>{L('نسبة الاعتماد', 'Approval rate')}: <bdi dir="ltr" className="num">{r.approved} ÷ {r.total} = {num(a)}%</bdi></li><li>{L('الامتثال على الأكواد المكتملة', 'Compliance on completed codes')} ({r.scored}): <b className="num">{num(sc)}%</b></li></ul><Eq res>0.5×{num(a)} + 0.5×{num(sc)} = {Math.round(0.5 * a + 0.5 * sc)}</Eq></> },
    share: () => ratio(cs.length, N, L('أكواد هذه الإدارة', 'This department\'s codes'), L('كل أكواد الكود', 'All codes of the Code')),
    daysLeft: () => { const c = cfg.cycles.find(x => x.id === cy); if (!c) return none('—'); const D = 86400000, now0 = Date.now(); const left = Math.ceil((new Date(c.due).getTime() - now0) / D); const total = Math.max(1, (new Date(c.due).getTime() - new Date(c.start).getTime()) / D); const passed = Math.max(0, (now0 - new Date(c.start).getTime()) / D)
      const d = (iso: string) => new Date(iso).toLocaleDateString(lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
      return <><ul><li>{L('بداية الدورة', 'Cycle start')}: <b className="num">{d(c.start)}</b> · {L('الاستحقاق', 'Due')}: <b className="num">{d(c.due)}</b></li><li>{L('اليوم', 'Today')}: <b className="num">{d(new Date().toISOString())}</b> → {L('المتبقي', 'left')} <b className="num">{left}</b> {L('يومًا', 'days')}</li></ul><Eq res>{Math.floor(passed)} ÷ {Math.round(total)} = {pct(Math.min(passed, total), total)}</Eq></> },
  }
  const working = live ?? (now !== undefined ? () => <Eq res>{now}</Eq> : built[k])
  const body = () => <>
    <p className="what">{n.what}</p>
    <div className="row"><b>{L('طريقة الحساب', 'How it is calculated')}</b><span>{n.how}</span></div>
    {working ? <div className="live"><b>{L('حساب الرقم الظاهر الآن', 'The working of the figure on screen now')}{scope ? <span className="scope"> · {scope}</span> : codes && !live && codes.length !== N && <span className="scope"> · {codes.length === 1 ? `${L('الكود', 'Code')} ${codes[0].id}` : `${codes.length} ${L('كودًا يغطيها هذا الرقم', 'codes covered by this figure')}`}</span>}</b>{typeof working === 'function' ? working() : working}</div>
      : <div className="ex"><b>{L('مثال', 'Example')}</b><span>{n.ex}</span></div>}
  </>
  return <InfoTip title={n.title} className={className} label={children}>{body}</InfoTip>
}
