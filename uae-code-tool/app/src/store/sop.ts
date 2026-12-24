import data from '../data/sop.json'
import type { Pair } from './criteriaTypes'

/** The project SOP (v1.0, draft): "Manage UAE Code Self-Assessment and Gap-Driven Service Enhancement".
 *  sop.json holds the text of the document, English as written and Arabic translated for this tool. This file adds who does each
 *  activity, how long it takes and the one-word names used on the process map. Reading only: nothing here changes an answer or a score. */
export interface SopStep { n: number; title: Pair; items: Pair[]; notes: { q: Pair; a: Pair[] }[] }
interface SopData { steps: SopStep[]; subs: [string, string, string, string][]; pillars: [string, Pair][]; defs: Pair[][]; scoring: Pair[][]; answers: Pair[][]; inputs: Pair[][]; outputs: Pair[][]; records: Pair[][]; register: Pair[][]
  whatif: [Pair, Pair][]; targets: [Pair, string][]; pack: Pair[]; lean: Pair[]; open: Pair[]; docs: [string, Pair][]; systems: Pair[]; raci: [Pair, Pair][] }
export const SOP = data as unknown as SopData
export const SOP_VERSION = '1.0'

/** The lanes of the process map, in the order of the document. */
export type Role = 'lead' | 'eval' | 'dept' | 'results' | 'mgmt' | 'dev'
export const ROLES: { key: Role; name: Pair; short: Pair }[] = [
  { key: 'lead', name: ['قائد برنامج كود الإمارات', 'UAE Code Programme Lead'], short: ['قائد البرنامج', 'Programme Lead'] },
  { key: 'eval', name: ['المقيّمون (مالكو المشاريع)', 'Evaluators (project owners)'], short: ['المقيّمون', 'Evaluators'] },
  { key: 'dept', name: ['منسقو الإدارات', 'Department focal points'], short: ['منسقو الإدارات', 'Focal points'] },
  { key: 'results', name: ['قائد النتائج ومراجعة الإدارة', 'Results & Management Review Lead'], short: ['قائد النتائج', 'Results Lead'] },
  { key: 'mgmt', name: ['الإدارة (المدير)', 'Management (Director)'], short: ['الإدارة', 'Management'] },
  { key: 'dev', name: ['فريق التطوير / مكتب إدارة المشاريع', 'Development Team / PMO'], short: ['فريق التطوير', 'Development'] },
]

/** who leads, who takes part, the one-word name, the active time and the limit or wait (the document's timeframes table) */
export const FLOW: { n: number; role: Role; with?: Role; short: Pair; time: Pair; wait?: Pair; link?: Pair }[] = [
  { n: 2, role: 'lead', short: ['خطّط', 'Plan'], time: ['يوم واحد', '1 day'] },
  { n: 3, role: 'lead', short: ['وزّع', 'Distribute'], time: ['يومان', '2 days'], wait: ['تسمية المنسقين: 5 أيام عمل', 'Focal points named: 5 working days'] },
  { n: 4, role: 'eval', short: ['اطلب', 'Request'], time: ['الأسبوعان 1–2', 'Weeks 1–2'] },
  { n: 5, role: 'dept', short: ['قدّم', 'Provide'], time: ['حسب الإدارة', 'Per department'], wait: ['الحد: 5 أيام عمل', 'Limit: 5 working days'] },
  { n: 6, role: 'eval', short: ['قيّم', 'Assess'], time: ['الأسابيع 2–4', 'Weeks 2–4'] },
  { n: 7, role: 'lead', short: ['وضّح', 'Clarify'], time: ['15 دقيقة أسبوعيًا', '15 minutes a week'] },
  { n: 8, role: 'eval', short: ['أرسل', 'Submit'], time: ['مستمر', 'Continuous'], wait: ['قبل تاريخ استحقاق الدورة', 'By the cycle due date'] },
  { n: 9, role: 'lead', short: ['راجع', 'Review'], time: ['أسبوع واحد', '1 week'], wait: ['الحد: 3 أيام عمل لكل كود', 'Limit: 3 working days per code'], link: ['الرصد الحكومي والمتسوق السري', 'Government Monitoring & Mystery Shopping'] },
  { n: 10, role: 'lead', short: ['أغلق', 'Close'], time: ['يوم واحد', '1 day'], link: ['برنامج استبيانات المتعاملين (صوت المتعامل)', 'Customer Survey Programme (Voice of Customer)'] },
  { n: 11, role: 'lead', with: 'eval', short: ['حلّل', 'Analyse'], time: ['أسبوع واحد', '1 week'] },
  { n: 12, role: 'results', with: 'lead', short: ['أوصِ', 'Propose'], time: ['أسبوع واحد', '1 week'], wait: ['تحقق الإدارات: 5 أيام عمل', 'Department validation: 5 working days'] },
  { n: 13, role: 'results', short: ['اعرض', 'Present'], time: ['يومان', '2 days'], wait: ['خلال أسبوعين من الإغلاق', 'Within 2 weeks of close'], link: ['محفظة مشاريع التطوير (مكتب إدارة المشاريع)', 'Development Projects Portfolio (PMO)'] },
  { n: 14, role: 'mgmt', short: ['قرّر', 'Decide'], time: ['اجتماع', 'Meeting'], wait: ['الحد: 10 أيام عمل', 'Limit: 10 working days'] },
  { n: 15, role: 'dev', short: ['نفّذ', 'Deliver'], time: ['حسب خارطة الطريق', 'Per roadmap'], wait: ['حسب خطة المشروع', 'Per project plan'] },
  { n: 16, role: 'lead', short: ['تابع', 'Track'], time: ['شهريًا، ثم الدورة التالية', 'Monthly, then the next cycle'] },
]
export const stepOf = new Map(SOP.steps.map(s => [s.n, s]))
/** 2.0 to 10.0 assess; 11.0 to 16.0 turn the gaps into change */
export const FIRST_ENHANCE = 11

/** The journeys a gap is read through. `up`: a stage the weighting rule moves up one priority level. */
export const TRACK_A: { name: Pair; up?: boolean }[] = [
  { name: ['التوعية والمعلومات', 'Awareness and information'] }, { name: ['التسجيل والهوية', 'Registration and identity'], up: true }, { name: ['تقديم الطلب أو الإقرار', 'Submitting a request or return'] },
  { name: ['الدفع والإيصال', 'Payment and receipt'], up: true }, { name: ['المتابعة والإشعارات', 'Tracking and notifications'], up: true }, { name: ['الدعم والشكوى', 'Support and complaint'], up: true }, { name: ['الاعتراض والإغلاق', 'Objection and closure'] }]
export const TRACK_B: { name: Pair; up?: boolean }[] = [
  { name: ['استلام الطلب', 'Request intake'] }, { name: ['التحقق والمعالجة', 'Verification and processing'] }, { name: ['التنسيق بين الإدارات والأنظمة', 'Coordination across departments and systems'] },
  { name: ['القرار والإشعار', 'Decision and notification'] }, { name: ['الدعم والتصعيد', 'Support and escalation'] }, { name: ['القياس والتعلّم', 'Measurement and learning'] }]
export const EMPLOYEE: Pair[] = [['التهيئة', 'Onboarding'], ['المعرفة والتدريب', 'Knowledge and training'], ['الأدوات والصلاحيات', 'Tools and permissions'], ['التقييم والتقدير', 'Appraisal and recognition']]
export const CAUSES: Pair[] = [['السياسة أو الإجراء', 'Policy or procedure'], ['النظام أو التطبيق', 'System or application'], ['البيانات والتكامل', 'Data and integration'], ['الأفراد والمهارات والثقافة', 'People, skills and culture'], ['الموارد والطاقة الاستيعابية', 'Resources and capacity'], ['الاعتماد على جهة خارجية', 'External dependency']]
/** B5: rows are points lost (high, medium, low), columns are effort (small, medium, large). level 4 means "defer and review". */
export const MATRIX: { level: 1 | 2 | 3 | 4; how?: Pair }[][] = [
  [{ level: 1, how: ['هذا الربع', 'this quarter'] }, { level: 1, how: ['بوصفها مشروعًا', 'as a project'] }, { level: 2, how: ['الخطة السنوية', 'annual plan'] }],
  [{ level: 1, how: ['مكسب سريع', 'quick win'] }, { level: 2 }, { level: 3 }],
  [{ level: 2, how: ['عندما تسمح الطاقة', 'when capacity allows'] }, { level: 3 }, { level: 4 }]]
export const ITEM_FIELDS: Pair[] = [['الرقم والعنوان', 'ID and title'], ['الأكواد والمتطلبات المرتبطة', 'Linked codes and requirements'], ['المسار والمرحلة والقناة', 'Track, stage and channel'], ['الإجابات الحالية والنقاط المفقودة', 'Current answers and points lost'], ['المشروع المستضيف', 'Host project'], ['الإدارة المسؤولة والمساندة', 'Responsible and supporting departments'], ['النطاق', 'Scope'], ['الجهد والتاريخ المستهدف', 'Effort and target date'], ['مقياس النجاح', 'Success measure']]
