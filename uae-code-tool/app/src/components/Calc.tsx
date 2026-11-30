import type { ReactNode } from 'react'
import { useApp } from '../store/state'
import { master } from '../store/scoring'
import { InfoTip } from './ui'

/* "How is this number calculated?" — one catalogue for the whole tool, so the same figure is explained the same way wherever
 * it appears. Every note has three parts: what the figure tells you, how it is worked out, and a small worked example with
 * round numbers. Where the page passes `now`, the live numbers behind the figure on screen are added as a fourth part.
 * The scores, weights and points quoted in the examples are read from the settings, so they stay true if those change. */
export type CalcKey =
  | 'overall' | 'assessed' | 'codeScore' | 'gaps' | 'fulfil' | 'fulfilAssessed' | 'pointsLost' | 'readiness' | 'approvedOf'
  | 'stDone' | 'stProgress' | 'stPending' | 'reqAnswers' | 'pctOfCodes' | 'daysLeft' | 'pace' | 'progress' | 'evQuestions'
  | 'points' | 'approvalRate' | 'share' | 'tiles' | 'heat' | 'trend' | 'byProject' | 'evCoverage' | 'evVerdict' | 'evFolders' | 'myProgress' | 'answerMix' | 'fulfilPct'

export function Calc({ k, now, className }: { k: CalcKey; now?: ReactNode; className?: string }) {
  const { lang, snap, t } = useApp(); const L = (ar: string, en: string) => lang === 'ar' ? ar : en
  const st = snap!.config.settings; const S = st.scores, W = st.weights, P = st.points || { high: 30, medium: 20, low: 10 }
  const N = master.codes.length
  /* numbers used by the worked examples, derived from the settings */
  const csEx = (S.yes + S.yes + S.partial) / 3                                   // code score example: yes, yes, partial, N/A
  const ovNum = 100 * W.high + 50 * W.medium, ovDen = W.high + W.medium + W.low   // overall example: A high 100 approved, B medium 50 approved, C low not approved
  const fEarn = P.high + P.high / 2, fPos = P.high * 3                            // fulfilment example: one high-impact code, yes / partial / no
  type Note = { title: string; what: string; how: string; ex: ReactNode }
  const notes: Record<CalcKey, Note> = {
    overall: { title: t('overallCompliance'),
      what: L(`مدى امتثال الهيئة للكود كله (${N} كودًا)، وليس فقط لما أُنجز حتى الآن.`, `How compliant the entity is with the whole Code (${N} codes), not only with what has been done so far.`),
      how: L('مجموع (نتيجة الكود × وزن أثره) ÷ مجموع أوزان كل الأكواد. الكود المعتمد يدخل بنتيجته، وغير المعتمد يدخل بصفر.', 'Sum of (code score × its impact weight) ÷ the sum of the weights of all codes. An approved code counts with its score; a code not yet approved counts as zero.'),
      ex: <>{L(`ثلاثة أكواد: «أ» أثره عالٍ (وزن ${W.high}) معتمد ونتيجته 100%، «ب» أثره متوسط (وزن ${W.medium}) معتمد ونتيجته 50%، «ج» أثره منخفض (وزن ${W.low}) لم يُعتمد بعد فيُحسب 0.`, `Three codes: A is high impact (weight ${W.high}), approved, scoring 100%; B is medium (weight ${W.medium}), approved, scoring 50%; C is low (weight ${W.low}), not approved yet, so it counts as 0.`)}
        <bdi dir="ltr" className="calc">(100×{W.high} + 50×{W.medium} + 0×{W.low}) ÷ ({W.high}+{W.medium}+{W.low}) = {ovNum} ÷ {ovDen} = {Math.round(ovNum / ovDen)}%</bdi></> },
    assessed: { title: t('evaluatedScore'),
      what: L('مستوى الامتثال في الأكواد التي تم تقييمها فقط، دون احتساب ما لم يُقيَّم بعد.', 'The compliance level of the codes that have been assessed, leaving out what is not assessed yet.'),
      how: L('نفس معادلة الامتثال الكلي، لكن على الأكواد المقيّمة فقط (المكتملة الإجابة، أو المعتمدة فقط حسب المفتاح أعلى الصفحة).', 'The same formula as overall compliance, but over the assessed codes only (fully answered, or approved only, following the switch at the top of the page).'),
      ex: <>{L(`نفس المثال دون الكود «ج» لأنه لم يُقيَّم:`, `The same example without code C, because it is not assessed:`)}
        <bdi dir="ltr" className="calc">(100×{W.high} + 50×{W.medium}) ÷ ({W.high}+{W.medium}) = {ovNum} ÷ {W.high + W.medium} = {Math.round(ovNum / (W.high + W.medium))}%</bdi>
        {L(`لذلك يكون هذا الرقم دائمًا أعلى من الامتثال الكلي أو مساويًا له.`, `So this figure is always equal to or higher than overall compliance.`)}</> },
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
      how: L('المعتمد = الأكواد المعتمدة / أكواد البطاقة. النسبة الملوّنة = نتيجة الامتثال المرجّحة بالأثر على الأكواد المكتملة الإجابة فقط.', 'Approved = approved codes / the card\'s codes. The coloured percentage = the impact-weighted compliance score over fully answered codes only.'),
      ex: <>{L(`محور فيه 54 كودًا، اعتُمد منها 12، فيُكتب «12/54» ويمتلئ الشريط بنسبة:`, `A pillar has 54 codes and 12 are approved, so it reads "12/54" and the bar fills to:`)}<bdi dir="ltr" className="calc">12 ÷ 54 = 22%</bdi>{L('وإذا كانت نتيجة أكواده المكتملة 80% فتظهر «80%» بجانبه.', 'And if its completed codes score 80%, "80%" is shown beside it.')}</> },
    heat: { title: L('خريطة المحاور الفرعية', 'Sub-pillar heat map'),
      what: L('نتيجة الامتثال لكل محور فرعي. اللون يبيّن المستوى بنظرة واحدة.', 'The compliance score of each sub-pillar. The colour shows the level at a glance.'),
      how: L('لكل محور فرعي: نتيجة ما تم تقييمه من أكواده (مرجّحة بالأثر). أخضر 80% فأكثر، أصفر 50–79%، أحمر أقل من 50%، ورمادي لم يُقيَّم بعد.', 'For each sub-pillar: the score of its assessed codes (impact-weighted). Green 80%+, amber 50–79%, red below 50%, grey not assessed yet.'),
      ex: <>{L(`محور فرعي فيه كودان مقيّمان: عالي الأثر (وزن ${W.high}) نتيجته 100%، ومنخفض (وزن ${W.low}) نتيجته 0%.`, `A sub-pillar has two assessed codes: high impact (weight ${W.high}) scoring 100% and low (weight ${W.low}) scoring 0%.`)}<bdi dir="ltr" className="calc">(100×{W.high} + 0×{W.low}) ÷ ({W.high}+{W.low}) = {Math.round(100 * W.high / (W.high + W.low))}%</bdi></> },
    trend: { title: L('الاتجاه عبر الدورات', 'Trend across cycles'),
      what: L('كيف تغيّرت الجاهزية والامتثال من دورة إلى أخرى.', 'How readiness and compliance changed from one cycle to the next.'),
      how: L('لكل دورة مغلقة وللدورة الحالية: الجاهزية = المعتمد ÷ كل الأكواد، والامتثال = نتيجة الأكواد المعتمدة مرجّحة بالأثر.', 'For each closed cycle and the current one: readiness = approved ÷ all codes, and compliance = the impact-weighted score of approved codes.'),
      ex: <>{L(`الدورة الأولى: اعتُمد 111 من ${N}. الدورة الثانية: اعتُمد 200.`, `First cycle: 111 of ${N} approved. Second cycle: 200 approved.`)}<bdi dir="ltr" className="calc">{Math.round(111 / N * 100)}% → {Math.round(200 / N * 100)}%</bdi></> },
    byProject: { title: L('النتيجة حسب المشروع', 'Score by project'),
      what: L('نتيجة الامتثال للأكواد المرتبطة بكل مشروع.', 'The compliance score of the codes linked to each project.'),
      how: L('نتيجة ما تم تقييمه من أكواد المشروع، مرجّحة بالأثر. الكود المرتبط بأكثر من مشروع يُحسب في كل واحد منها.', 'The score of the project\'s assessed codes, impact-weighted. A code linked to several projects counts in each.'),
      ex: <>{L(`مشروع له كودان مقيّمان: عالي الأثر نتيجته 100% ومتوسط نتيجته 50%.`, `A project has two assessed codes: high impact scoring 100% and medium scoring 50%.`)}<bdi dir="ltr" className="calc">(100×{W.high} + 50×{W.medium}) ÷ ({W.high}+{W.medium}) = {Math.round(ovNum / (W.high + W.medium))}%</bdi></> },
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
  return <InfoTip title={n.title} className={className}>
    <p className="what">{n.what}</p>
    <div className="row"><b>{L('طريقة الحساب', 'How it is calculated')}</b><span>{n.how}</span></div>
    <div className="ex"><b>{L('مثال', 'Example')}</b><span>{n.ex}</span></div>
    {now && <div className="now"><b>{L('الرقم الحالي', 'The current figure')}</b><bdi dir="ltr" className="num">{now}</bdi></div>}
  </InfoTip>
}
