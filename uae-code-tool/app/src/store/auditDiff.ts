import type { AuditChange, AuditEntry, CodeAnswer, Config, ReviewsFile, Snapshot, WorkState } from '../types'
import { effective, listedPartners } from './scoring'

/* The change log as a flight recorder. Every save is compared with what was stored before it, and the entry keeps each
 * difference as "what, on what, from, to". The comparison is done here, in one place, so no screen can forget to
 * describe its change. Values are kept as ids (department, person, project) together with the name they had at that
 * moment, so an entry still reads correctly after something is renamed or deleted. Private notes and password values
 * are never recorded. */

export type ValueKind = 'dept' | 'depts' | 'user' | 'project' | 'state' | 'status' | 'impact' | 'bool' | 'role' | 'cycle' | 'rating' | 'text'
const cut = (s: unknown, n = 280) => { const x = s === null || s === undefined ? '' : String(s); return x.length > n ? x.slice(0, n) + '…' : x }
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
const keys = (...os: (object | undefined | null)[]) => [...new Set(os.flatMap(o => Object.keys(o || {})))]

type Names = { dept: (id?: string | null) => string; user: (id?: string | null) => string; project: (id?: string | null) => string }
const namesOf = (...cfgs: (Config | null | undefined)[]): Names => {
  const find = <T extends { id: string }>(pick: (c: Config) => T[], id: string | null | undefined, name: (x: T) => string) => { if (!id) return ''; for (const c of cfgs) { const x = c && pick(c).find(y => y.id === id); if (x) return name(x) } return '' }
  return { dept: id => find(c => c.departments || [], id, x => x.name_ar), user: id => find(c => c.users, id, x => x.name_ar), project: id => find(c => c.projects, id, x => x.name_ar) }
}
/** One change. `fl` / `tl` are the names the from / to values had when the change was made. */
const ch = (f: string, on: string | undefined, from: unknown, to: unknown, k: ValueKind = 'text', N?: Names): AuditChange => {
  const c: AuditChange = { f, k }; if (on) c.on = on
  const val = (v: unknown) => v === null || v === undefined || v === '' ? null : k === 'bool' ? (v ? '1' : '0') : cut(Array.isArray(v) ? v.join(',') : v)
  c.from = val(from); c.to = val(to)
  if (N && (k === 'dept' || k === 'user' || k === 'project')) { if (c.from) c.fl = N[k](c.from) || undefined; if (c.to) c.tl = N[k](c.to) || undefined }
  if (N && k === 'depts') { const l = (v: string | null | undefined) => v ? v.split(',').map(x => N.dept(x) || x).join('، ') : undefined; c.fl = l(c.from); c.tl = l(c.to) }
  return c
}

/* ---------- configuration: departments, distribution, people, projects, cycles, settings ---------- */
export function diffConfig(a: Config, b: Config): AuditChange[] {
  const out: AuditChange[] = []; const N = namesOf(b, a)
  const list = <T extends { id: string }>(prefix: string, sub: string, xs: T[] = [], ys: T[] = [], name: (x: T) => string, fields: [keyof T, string, ValueKind?][]) => {
    for (const y of ys) { const x = xs.find(q => q.id === y.id)
      if (!x) { out.push(ch(prefix + '.add', sub + y.id, null, name(y))); continue }
      for (const [k, f, kind] of fields) if (!same(x[k], y[k])) out.push(ch(prefix + '.' + f, sub + y.id, x[k], y[k], kind || 'text', N)) }
    for (const x of xs) if (!ys.some(q => q.id === x.id)) out.push(ch(prefix + '.remove', sub + x.id, name(x), null))
  }
  if (!same(a.entity, b.entity)) { if (a.entity?.name_ar !== b.entity?.name_ar) out.push(ch('entity.name', undefined, a.entity?.name_ar, b.entity?.name_ar)); if (a.entity?.name_en !== b.entity?.name_en) out.push(ch('entity.name', undefined, a.entity?.name_en, b.entity?.name_en)) }
  list('dept', 'd:', a.departments, b.departments, x => x.name_ar, [['name_ar', 'name'], ['name_en', 'nameEn'], ['active', 'active', 'bool'], ['mergedInto', 'merged', 'dept']])
  list('partner', 'n:', listedPartners(a), listedPartners(b), x => x.name_ar, [['name_ar', 'name'], ['name_en', 'nameEn'], ['deptId', 'dept', 'dept'], ['title', 'title'], ['email', 'email'], ['lead', 'lead', 'bool'], ['active', 'active', 'bool']])
  list('user', 'u:', a.users, b.users, x => x.name_ar, [['name_ar', 'name'], ['name_en', 'nameEn'], ['role', 'role', 'role'], ['active', 'active', 'bool'], ['email', 'email']])
  for (const y of b.users) { const x = a.users.find(q => q.id === y.id); if (!x) continue
    if (!same(x.pwd, y.pwd)) out.push(ch('user.password', 'u:' + y.id, x.pwd ? 'set' : null, y.pwd ? (x.pwd ? 'changed' : 'set') : null))   // never the value
    if ((x.photo || '') !== (y.photo || '')) out.push(ch('user.photo', 'u:' + y.id, x.photo ? 'set' : null, y.photo ? (x.photo ? 'changed' : 'set') : null)) }
  list('project', 'p:', a.projects, b.projects, x => x.name_ar, [['name_ar', 'name'], ['name_en', 'nameEn'], ['ownerId', 'owner', 'user'], ['active', 'active', 'bool']])
  list('cycle', 'y:', a.cycles, b.cycles, x => x.name, [['name', 'name'], ['name_en', 'nameEn'], ['start', 'start'], ['end', 'end'], ['due', 'due'], ['status', 'status'], ['prefillFrom', 'prefill', 'cycle'], ['test', 'test', 'bool'], ['startedAt', 'started'], ['intakeSince', 'fresh'], ['filesFrom', 'files']])
  if (a.currentCycleId !== b.currentCycleId) out.push(ch('currentCycle', undefined, a.currentCycleId, b.currentCycleId, 'cycle'))
  /* distribution of the codes */
  for (const code of keys(a.deptMapping, b.deptMapping)) { const x = a.deptMapping?.[code] || [], y = b.deptMapping?.[code] || []
    if ((x[0] || '') !== (y[0] || '')) out.push(ch('code.dept', 'c:' + code, x[0], y[0], 'dept', N))
    const sx = x.slice(1).sort(), sy = y.slice(1).sort(); if (!same(sx, sy)) out.push(ch('code.support', 'c:' + code, sx, sy, 'depts', N)) }
  for (const code of keys(a.deptLocked, b.deptLocked)) if (!!a.deptLocked?.[code] !== !!b.deptLocked?.[code] && (a.deptMapping?.[code]?.[0] || '') === (b.deptMapping?.[code]?.[0] || '')) out.push(ch('code.deptLocked', 'c:' + code, !!a.deptLocked?.[code], !!b.deptLocked?.[code], 'bool'))
  for (const code of keys(a.deptConfirm, b.deptConfirm)) if (!!a.deptConfirm?.[code] !== !!b.deptConfirm?.[code]) out.push(ch('code.deptConfirm', 'c:' + code, !!a.deptConfirm?.[code], !!b.deptConfirm?.[code], 'bool'))
  for (const code of keys(a.mapping, b.mapping)) { const x = a.mapping?.[code] || [], y = b.mapping?.[code] || []
    for (const p of y) if (!x.includes(p)) out.push(ch('code.project.add', 'c:' + code, null, p, 'project', N))
    for (const p of x) if (!y.includes(p)) out.push(ch('code.project.remove', 'c:' + code, p, null, 'project', N)) }
  for (const cy of keys(a.overrides, b.overrides)) for (const code of keys(a.overrides?.[cy], b.overrides?.[cy])) { const x = a.overrides?.[cy]?.[code], y = b.overrides?.[cy]?.[code]
    if ((x || '') !== (y || '')) { const c = ch('code.assignee', 'c:' + code, x, y, 'user', N); c.cy = cy; out.push(c) } }
  for (const code of keys(a.impactOverrides, b.impactOverrides)) if (a.impactOverrides?.[code] !== b.impactOverrides?.[code]) out.push(ch('code.impact', 'c:' + code, a.impactOverrides?.[code], b.impactOverrides?.[code], 'impact'))
  /* settings: every value, by its path */
  const flat = (o: unknown, p = ''): Record<string, unknown> => o && typeof o === 'object' && !Array.isArray(o) ? Object.assign({}, ...Object.entries(o).map(([k, v]) => flat(v, p ? p + '.' + k : k))) : { [p]: o }
  const sa = flat(a.settings), sb = flat(b.settings)
  for (const k of keys(sa, sb)) if (!same(sa[k], sb[k])) out.push(ch('setting', k, sa[k], sb[k], k === 'defaultAssigneeId' ? 'user' : typeof (sb[k] ?? sa[k]) === 'boolean' ? 'bool' : 'text', N))
  return out
}

/* ---------- one code's answer ---------- */
export function diffAnswer(codeId: string, a: CodeAnswer | null | undefined, b: CodeAnswer, before: WorkState, cfg: Config): AuditChange[] {
  const out: AuditChange[] = []; const N = namesOf(cfg); const on = 'c:' + codeId
  const after: WorkState = b.state
  if (before !== after) out.push(ch('answer.state', on, before, after, 'state'))
  for (const n of keys(a?.items, b.items).sort((x, y) => Number(x) - Number(y))) { const x = a?.items?.[n], y = b.items?.[n]; const r = on + '#' + n
    if ((x?.status ?? null) !== (y?.status ?? null)) out.push(ch('req.status', r, x?.status, y?.status, 'status'))
    if ((x?.justification || '') !== (y?.justification || '')) out.push(ch('req.justification', r, x?.justification, y?.justification))
    if ((x?.note || '') !== (y?.note || '')) out.push(ch('req.note', r, x?.note, y?.note))
    const ex = x?.evidence || [], ey = y?.evidence || []
    for (const e of ey) if (!ex.some(q => q.id === e.id || q.url === e.url)) out.push(ch('req.evidence.add', r, null, e.title ? `${e.title} — ${e.url}` : e.url))
    for (const e of ex) if (!ey.some(q => q.id === e.id || q.url === e.url)) out.push(ch('req.evidence.remove', r, e.title ? `${e.title} — ${e.url}` : e.url, null))
    for (const e of ey) { const o = ex.find(q => q.id === e.id); if (o && (o.strength || null) !== (e.strength || null)) out.push(ch('req.evidence.strength', r, o.strength, e.strength)) }
    for (const part of ['doc', 'exec', 'monitor'] as const) { const px = x?.evidenceParts?.[part] ?? null, py = y?.evidenceParts?.[part] ?? null; if (px !== py) out.push(ch('req.ev.' + part, r, px === null ? null : px, py === null ? null : py, 'bool')) }
    if ((x?.projectId || '') !== (y?.projectId || '')) out.push(ch('req.project', r, x?.projectId, y?.projectId, 'project', N))
    if ((x?.departmentId || '') !== (y?.departmentId || '')) out.push(ch('req.dept', r, x?.departmentId, y?.departmentId, 'dept', N))
    if ((x?.service || '') !== (y?.service || '')) out.push(ch('req.service', r, x?.service, y?.service))
    if (!!x?.clarify?.flag !== !!y?.clarify?.flag) out.push(ch('req.clarify', r, !!x?.clarify?.flag, !!y?.clarify?.flag, 'bool'))
    if ((x?.clarify?.question || '') !== (y?.clarify?.question || '') && (y?.clarify?.flag || x?.clarify?.flag)) out.push(ch('req.question', r, x?.clarify?.question, y?.clarify?.question)) }
  if (!!a?.deptConfirmed !== !!b.deptConfirmed) out.push(ch('code.deptConfirmed', on, !!a?.deptConfirmed, !!b.deptConfirmed, 'bool'))
  return out
}

/* ---------- reviews: approve / return / reopen, clarification replies, evidence verdicts and adjustments ---------- */
export function diffReviews(snap: Snapshot, b: ReviewsFile): AuditChange[] {
  const a = snap.reviews; const out: AuditChange[] = []
  for (const cy of keys(a.cycles, b.cycles)) for (const code of keys(a.cycles?.[cy], b.cycles?.[cy])) { const x = a.cycles?.[cy]?.[code], y = b.cycles?.[cy]?.[code]; const on = 'c:' + code
    const push = (c: AuditChange) => { c.cy = cy; out.push(c) }
    if (!x && y) { push(ch('review.state', on, effective(snap, cy, code).state, y.state, 'state')); if (y.comment) push(ch('review.comment', on, null, y.comment)); if (y.evidenceVerified) push(ch('review.verified', on, false, true, 'bool')) }
    else if (x && !y) push(ch('review.reopen', on, x.state, effective({ ...snap, reviews: b }, cy, code).state, 'state'))
    else if (x && y) { if (x.state !== y.state || x.submittedAt !== y.submittedAt || x.reviewedAt !== y.reviewedAt && x.state !== y.state) { if (x.state !== y.state) push(ch('review.state', on, x.state, y.state, 'state')) }
      if ((x.comment || '') !== (y.comment || '')) push(ch('review.comment', on, x.comment, y.comment)); if (!!x.evidenceVerified !== !!y.evidenceVerified) push(ch('review.verified', on, !!x.evidenceVerified, !!y.evidenceVerified, 'bool')) } }
  for (const cy of keys(a.clarifications, b.clarifications)) for (const code of keys(a.clarifications?.[cy], b.clarifications?.[cy])) for (const n of keys(a.clarifications?.[cy]?.[code], b.clarifications?.[cy]?.[code])) {
    const x = a.clarifications?.[cy]?.[code]?.[n]?.answer || '', y = b.clarifications?.[cy]?.[code]?.[n]?.answer || ''; if (x !== y) { const c = ch('clarify.reply', `c:${code}#${n}`, x, y); c.cy = cy; out.push(c) } }
  for (const cy of keys(a.evidenceRatings, b.evidenceRatings)) for (const code of keys(a.evidenceRatings?.[cy], b.evidenceRatings?.[cy])) for (const ev of keys(a.evidenceRatings?.[cy]?.[code], b.evidenceRatings?.[cy]?.[code])) {
    const x = a.evidenceRatings?.[cy]?.[code]?.[ev]?.rating, y = b.evidenceRatings?.[cy]?.[code]?.[ev]?.rating; if (x !== y) { const title = evTitle(snap, cy, code, ev); const c = ch('evidence.rating', 'c:' + code, x, y, 'rating'); c.cy = cy; if (title) c.note = title; out.push(c) } }
  for (const cy of keys(a.evidenceEdits, b.evidenceEdits)) for (const code of keys(a.evidenceEdits?.[cy], b.evidenceEdits?.[cy])) { const x = a.evidenceEdits?.[cy]?.[code], y = b.evidenceEdits?.[cy]?.[code]
    for (const n of keys(x?.items, y?.items)) { const l = (it?: { evidence: { title: string; url: string }[] }) => it ? it.evidence.map(e => e.title || e.url).join(' | ') : null
      if (!same(x?.items?.[n]?.evidence, y?.items?.[n]?.evidence)) { const c = ch('evidence.adminEdit', `c:${code}#${n}`, l(x?.items?.[n]) ?? evList(snap, cy, code, n), l(y?.items?.[n])); c.cy = cy; out.push(c) }
      for (const part of ['doc', 'exec', 'monitor'] as const) { const px = x?.items?.[n]?.evidenceParts?.[part] ?? null, py = y?.items?.[n]?.evidenceParts?.[part] ?? null; if (px !== py && y?.items?.[n]) { const c = ch('req.ev.' + part, `c:${code}#${n}`, px, py, 'bool'); c.cy = cy; out.push(c) } } } }
  return out
}
const evTitle = (snap: Snapshot, cy: string, code: string, evId: string) => { const a = effective(snap, cy, code).answer; for (const it of Object.values(a?.items || {})) { const e = it.evidence.find(x => x.id === evId); if (e) return e.title || e.url } return '' }
const evList = (snap: Snapshot, cy: string, code: string, n: string) => (effective(snap, cy, code).answer?.items?.[n]?.evidence || []).map(e => e.title || e.url).join(' | ') || null

/* ---------- reading an entry: labels and values in the reader's language ---------- */
const F: Record<string, [string, string]> = {
  'answer.state': ['حالة الكود', 'Code status'], 'req.status': ['إجابة المتطلب', 'Requirement answer'], 'req.justification': ['مبرر «لا ينطبق»', 'N/A justification'], 'req.note': ['ملاحظة المتطلب', 'Requirement note'],
  'req.evidence.add': ['إضافة دليل', 'Evidence added'], 'req.evidence.remove': ['حذف دليل', 'Evidence removed'], 'req.evidence.strength': ['نوع الدليل', 'Evidence type'],
  'req.ev.doc': ['سؤال الدليل: وثيقة منظِّمة', 'Evidence question: governing document'], 'req.ev.exec': ['سؤال الدليل: إثبات التنفيذ', 'Evidence question: proof of execution'], 'req.ev.monitor': ['سؤال الدليل: مراقبة الجودة', 'Evidence question: quality monitoring'],
  'req.project': ['مشروع المتطلب', 'Requirement project'], 'req.dept': ['إدارة المتطلب', 'Requirement department'], 'req.service': ['الخدمة', 'Service'], 'req.clarify': ['طلب توضيح', 'Clarification request'], 'req.question': ['سؤال التوضيح', 'Clarification question'],
  'code.deptConfirmed': ['تأكيد الإدارة المسؤولة', 'Department confirmed'], 'code.dept': ['الإدارة المسؤولة', 'Responsible department'], 'code.support': ['الإدارات المساندة', 'Supporting departments'], 'code.deptLocked': ['تثبيت الإدارة', 'Department locked'], 'code.deptConfirm': ['يتطلب تأكيد الإدارة', 'Needs department confirmation'],
  'code.project.add': ['ربط بمشروع', 'Linked to project'], 'code.project.remove': ['إلغاء ربط مشروع', 'Unlinked from project'], 'code.assignee': ['المُسند إليه', 'Assignee'], 'code.impact': ['مستوى الأثر', 'Impact level'],
  'review.state': ['قرار المراجعة', 'Review decision'], 'review.reopen': ['إعادة فتح', 'Reopened'], 'review.comment': ['تعليق المراجع', 'Reviewer comment'], 'review.verified': ['التحقق من الأدلة', 'Evidence verified'],
  'clarify.reply': ['رد على التوضيح', 'Clarification reply'], 'evidence.rating': ['تقييم الدليل', 'Evidence verdict'], 'evidence.adminEdit': ['تعديل المدير للأدلة', 'Administrator evidence adjustment'],
  'dept.add': ['إضافة إدارة', 'Department added'], 'dept.remove': ['حذف إدارة', 'Department deleted'], 'dept.name': ['اسم الإدارة', 'Department name'], 'dept.nameEn': ['اسم الإدارة (إنجليزي)', 'Department name (English)'], 'dept.active': ['تفعيل الإدارة', 'Department active'], 'dept.merged': ['دمج الإدارة في', 'Department merged into'],
  'partner.add': ['إضافة شريك', 'Partner added'], 'partner.remove': ['حذف شريك', 'Partner deleted'], 'partner.name': ['اسم الشريك', 'Partner name'], 'partner.nameEn': ['اسم الشريك (إنجليزي)', 'Partner name (English)'], 'partner.dept': ['إدارة الشريك', 'Partner\'s department'], 'partner.title': ['المسمى الوظيفي للشريك', 'Partner\'s job title'], 'partner.email': ['بريد الشريك', 'Partner\'s e-mail'], 'partner.lead': ['جهة الاتصال الرئيسية', 'Main contact'], 'partner.active': ['تفعيل الشريك', 'Partner active'],
  'user.add': ['إضافة مستخدم', 'User added'], 'user.remove': ['حذف مستخدم', 'User deleted'], 'user.name': ['اسم المستخدم', 'User name'], 'user.nameEn': ['اسم المستخدم (إنجليزي)', 'User name (English)'], 'user.role': ['دور المستخدم', 'User role'], 'user.active': ['تفعيل المستخدم', 'User active'], 'user.email': ['البريد', 'Email'], 'user.password': ['كلمة المرور', 'Password'], 'user.photo': ['الصورة', 'Photo'],
  'project.add': ['إضافة مشروع', 'Project added'], 'project.remove': ['حذف مشروع', 'Project deleted'], 'project.name': ['اسم المشروع', 'Project name'], 'project.nameEn': ['اسم المشروع (إنجليزي)', 'Project name (English)'], 'project.owner': ['مالك المشروع', 'Project owner'], 'project.active': ['تفعيل المشروع', 'Project active'],
  'cycle.add': ['إضافة دورة', 'Cycle added'], 'cycle.remove': ['حذف دورة', 'Cycle deleted'], 'cycle.name': ['اسم الدورة', 'Cycle name'], 'cycle.nameEn': ['اسم الدورة (إنجليزي)', 'Cycle name (English)'], 'cycle.start': ['بداية الدورة', 'Cycle start'], 'cycle.end': ['نهاية الدورة', 'Cycle end'], 'cycle.due': ['تاريخ الاستحقاق', 'Due date'], 'cycle.test': ['دورة تجريبية', 'Testing cycle'], 'cycle.started': ['بدء العمل في الدورة', 'Cycle started for the team'], 'cycle.fresh': ['قرارات ملفات منسقي الإدارات تُحسب من', 'Focal points\' file decisions count from'], 'cycle.files': ['ملفات الدورة تُحسب من', 'Files of the cycle count from'], 'cycle.status': ['حالة الدورة', 'Cycle status'], 'cycle.prefill': ['ترحيل من دورة', 'Carried from cycle'],
  'intake.decline': ['ملف من المنسقين لم يُقبل بعد مراجعته (لم يُنسخ)', 'Focal points\' file not accepted after review (not copied)'],
  'intake.copy': ['نسخ ملف من مجلد المنسقين إلى مجلد الفريق', 'File copied from the focal points\' folder to the team folder'], 'intake.same': ['ملف المنسقين موجود مسبقًا في مجلد الفريق (لم يُنسخ)', 'Focal points\' file already in the team folder (not copied)'],
  'folder.add': ['ملف جديد في المجلد', 'New file in the folder'], 'folder.late': ['ملف أُضيف بعد اعتماد الكود', 'File added after the code was approved'], 'folder.remove': ['ملف حُذف أو نُقل', 'File removed or moved'], 'folder.modify': ['ملف تغيّر (الحجم · تاريخ التعديل)', 'File changed (size · modified time)'], 'folder.more': ['تغييرات أخرى لم تُفصَّل', 'More changes not itemised'], 'folder.rename': ['إعادة تسمية ملف', 'File renamed'], 'folder.move': ['نقل ملف', 'File moved'], 'folder.back': ['ملف حُذف ثم أُعيد (الملف نفسه)', 'File removed, then put back (same file)'], 'folder.backNew': ['ملف حُذف ثم وُضع مكانه ملف مختلف بالاسم نفسه', 'File removed, then a different file put back under the same name'],
  currentCycle: ['الدورة الحالية', 'Current cycle'], 'entity.name': ['اسم الجهة', 'Entity name'], setting: ['إعداد', 'Setting'],
}
const SETTING: Record<string, [string, string]> = { 'scores.yes': ['درجة «نعم»', 'Score for Yes'], 'scores.partial': ['درجة «جزئي»', 'Score for Partial'], 'scores.no': ['درجة «لا»', 'Score for No'], 'points.high': ['نقاط الأثر العالي', 'High impact points'], 'points.medium': ['نقاط الأثر المتوسط', 'Medium impact points'], 'points.low': ['نقاط الأثر المنخفض', 'Low impact points'], 'points.none': ['نقاط الأثر غير المحدد', 'Unspecified impact points'],
  defaultAssigneeId: ['المُسند إليه الافتراضي', 'Default assignee'], requireEvidence: ['اشتراط الدليل مع «نعم» و«جزئي»', 'Evidence required with Yes and Partial'], evidenceRoot: ['مسار مجلد الأدلة', 'Evidence folder path'], weekend: ['أيام العطلة الأسبوعية', 'Weekly days off'], holidays: ['العطلات الرسمية', 'Public holidays'] }
const V: Record<string, Record<string, [string, string]>> = {
  state: { none: ['لم يبدأ', 'Not started'], draft: ['مسودة', 'Draft'], submitted: ['مُرسل للمراجعة', 'Submitted for review'], returned: ['مُعاد للتعديل', 'Returned'], approved: ['معتمد', 'Approved'] },
  status: { yes: ['نعم', 'Yes'], partial: ['جزئي', 'Partial'], no: ['لا', 'No'], na: ['لا ينطبق', 'Not applicable'] },
  impact: { high: ['عالي', 'High'], medium: ['متوسط', 'Medium'], low: ['منخفض', 'Low'] }, bool: { '1': ['نعم', 'Yes'], '0': ['لا', 'No'] },
  role: { admin: ['مدير', 'Administrator'], reviewer: ['مراجع', 'Reviewer'], evaluator: ['مقيّم', 'Evaluator'], viewer: ['مشاهد', 'Viewer'] }, rating: { strong: ['قوي', 'Strong'], weak: ['ضعيف', 'Weak'] },
  text: { set: ['تم التعيين', 'Set'], changed: ['تم التغيير', 'Changed'], conclusive: ['قاطع', 'Conclusive'], editable: ['قابل للتعديل', 'Editable'], open: ['مفتوحة', 'Open'], closed: ['مغلقة', 'Closed'], planning: ['تخطيط', 'Planning'], review: ['قيد المراجعة', 'In review'] },
}
export const auditField = (c: AuditChange, lang: 'ar' | 'en') => { const i = lang === 'ar' ? 0 : 1; if (c.f === 'folder.late') return F[c.f][i] + (c.note ? (lang === 'ar' ? ` (اعتُمد ${c.note})` : ` (approved ${c.note})`) : '')
  if (c.f === 'setting' && c.on && SETTING[c.on]) return SETTING[c.on][i]; return (F[c.f] || [c.f, c.f])[i] + (c.f === 'setting' && c.on ? ` (${c.on})` : '') }
/** The from / to value as text. `side`: which of the two. Empty values read as "—" (or as the natural default where there is one). */
export function auditValue(c: AuditChange, side: 'from' | 'to', lang: 'ar' | 'en', cfg: Config): string {
  const v = side === 'from' ? c.from : c.to; const kept = side === 'from' ? c.fl : c.tl; const i = lang === 'ar' ? 0 : 1; const k = c.k || 'text'
  if (v === null || v === undefined || v === '') return c.f === 'code.assignee' ? (lang === 'ar' ? 'تلقائي (مالك المشروع)' : 'Automatic (project owner)') : c.f === 'code.impact' ? (lang === 'ar' ? 'حسب الكود' : 'As in the Code') : k === 'status' ? (lang === 'ar' ? 'بلا إجابة' : 'No answer') : k === 'dept' ? (lang === 'ar' ? 'بدون إدارة' : 'No department') : '—'
  const N = namesOf(cfg); const en = <T extends { id: string; name_ar: string; name_en?: string }>(xs: T[] | undefined, id: string) => { const x = (xs || []).find(y => y.id === id); return x ? (lang === 'ar' ? x.name_ar : x.name_en || x.name_ar) : '' }
  /* in Arabic the name the thing had at that moment is shown, so a later rename does not rewrite history */
  if (lang === 'ar' && kept && (k === 'dept' || k === 'depts' || k === 'user' || k === 'project')) return kept
  if (k === 'dept') return en(cfg.departments, v) || kept || N.dept(v) || v
  if (k === 'depts') return v.split(',').map(x => en(cfg.departments, x) || x).join(lang === 'ar' ? '، ' : ', ') || kept || v
  if (k === 'user') return en(cfg.users, v) || kept || v
  if (k === 'project') return en(cfg.projects, v) || kept || v
  if (k === 'cycle') { const y = cfg.cycles.find(x => x.id === v); return y ? (lang === 'ar' ? y.name : y.name_en || y.name) : v }
  return V[k]?.[v]?.[i] ?? V.text[v]?.[i] ?? v
}
/** What a change is about: a code (with the requirement number when it has one), a person, a project, a department or a cycle. */
export function auditSubject(c: AuditChange, lang: 'ar' | 'en', cfg: Config): { code?: string; req?: string; text?: string } {
  const on = c.on || ''; if (on.startsWith('c:')) { const [code, req] = on.slice(2).split('#'); return { code, req } }
  const id = on.slice(2); const pickName = <T extends { id: string; name_ar: string; name_en?: string }>(xs: T[] | undefined) => { const x = (xs || []).find(y => y.id === id); return x ? (lang === 'ar' ? x.name_ar : x.name_en || x.name_ar) : '' }
  if (on.startsWith('u:')) return { text: pickName(cfg.users) || (c.f === 'user.add' ? '' : id) }; if (on.startsWith('p:')) return { text: pickName(cfg.projects) || (c.f === 'project.add' ? '' : id) }
  if (on.startsWith('n:')) return { text: pickName(listedPartners(cfg)) || (c.f === 'partner.add' ? '' : id) }
  if (on.startsWith('d:')) return { text: pickName(cfg.departments) || (c.f === 'dept.add' ? '' : id) }; if (on.startsWith('y:')) return { text: id }
  return {}
}
export type AuditGroup = 'folder' | 'answers' | 'review' | 'distribution' | 'departments' | 'users' | 'projects' | 'cycles' | 'settings' | 'other'
export const auditGroupOf = (e: AuditEntry): AuditGroup => { const f = e.changes?.[0]?.f || ''
  if (e.action === 'evidence-folder' || e.action === 'evidence-intake' || f.startsWith('folder.')) return 'folder'
  if (f.startsWith('answer.') || f.startsWith('req.') || f === 'code.deptConfirmed') return 'answers'; if (f.startsWith('review.') || f.startsWith('clarify.') || f.startsWith('evidence.')) return 'review'
  if (f.startsWith('code.')) return 'distribution'; if (f.startsWith('dept.') || f.startsWith('partner.')) return 'departments'; if (f.startsWith('user.')) return 'users'; if (f.startsWith('project.')) return 'projects'
  if (f.startsWith('cycle.') || f === 'currentCycle') return 'cycles'; if (f === 'setting' || f.startsWith('entity.')) return 'settings'
  return e.action === 'save' || e.action === 'submit' || e.action.startsWith('evidence-') ? 'answers' : e.action === 'review' ? 'review' : 'other' }
export const AUDIT_GROUP: Record<AuditGroup, [string, string]> = { folder: ['مجلد الأدلة', 'Evidence folder'], answers: ['الإجابات', 'Answers'], review: ['المراجعة', 'Review'], distribution: ['توزيع الأكواد', 'Code distribution'], departments: ['الإدارات', 'Departments'], users: ['المستخدمون', 'Users'], projects: ['المشاريع', 'Projects'], cycles: ['الدورات', 'Cycles'], settings: ['الإعدادات', 'Settings'], other: ['أخرى', 'Other'] }
/** The codes an entry touches (for filtering and for a code's own history). */
export const auditCodes = (e: AuditEntry): string[] => { const s = new Set<string>(); for (const c of e.changes || []) if (c.on?.startsWith('c:')) s.add(c.on.slice(2).split('#')[0])
  if (!e.changes?.length) { const m = /(\d+\.\d+\.\d+[a-z]?)/.exec(e.target || ''); if (m) s.add(m[1]) } return [...s] }
