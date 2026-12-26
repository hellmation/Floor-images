import { useEffect, useMemo, useState } from 'react'
import { useApp } from '../store/state'
import { Modal, errMsg, fmtDay, useToast } from './ui'
import { Icon } from './icons'
import type { Cycle } from '../types'
import { cycleBefore, cycleToStart, cycleUse, currentCycle, missingPeople, startCycle, type FilesChoice } from '../store/cycles'

const nameOf = (c: Cycle | null | undefined, lang: string) => c ? (lang === 'ar' ? c.name : c.name_en || c.name) : ''
const STORY = ['intro', 'sop', 'guide']

/** One line above every page when the cycle needs a word: the person was just moved to a new one, is looking at another
 *  one than the team works in, or (administrator) a new cycle still has to be started for the team. */
export function CycleBar({ page }: { page: string }) {
  const { lang, snap, isAdmin, cycleId, setCycleId, movedTo, clearMoved } = useApp(); const L = (ar: string, en: string) => lang === 'ar' ? ar : en
  const cfg = snap!.config; const cur = currentCycle(cfg); const seen = cfg.cycles.find(c => c.id === cycleId); const [start, setStart] = useState<string | null>(null)
  const todo = isAdmin ? cycleToStart(cfg) : null; const other = !!cur && !!seen && seen.id !== cur.id
  if (STORY.includes(page) || !cur || !seen) return null
  const go = (id: string) => { if (window.__leaveGuard && !window.__leaveGuard()) return; setCycleId(id) }
  const dialog = start && <StartCycle id={start} onClose={() => setStart(null)} />
  if (todo) return <><aside className="cyb cyb-todo no-print" id="cycle-bar" role="status"><Icon name="calendar" /><p>{todo.id === cur.id
      ? <><b>{L(`«${nameOf(todo, lang)}» هي الدورة الحالية، لكن إعدادها لم يكتمل.`, `“${nameOf(todo, lang)}” is the current cycle, but its setup is not finished.`)}</b> {L(`لم يُنقل إليها توزيع ${missingPeople(cfg, cycleBefore(cfg, todo.id)?.id || null, todo.id)} كودًا أُسندت يدويًا في الدورة السابقة.`, `${missingPeople(cfg, cycleBefore(cfg, todo.id)?.id || null, todo.id)} codes you assigned by hand in the previous cycle were not carried over.`)}</>
      : <><b>{L(`الفريق ما زال يعمل في «${nameOf(cur, lang)}».`, `Your team still works in “${nameOf(cur, lang)}”.`)}</b> {L(`ابدأ «${nameOf(todo, lang)}» لينتقل إليها الجميع.`, `Start “${nameOf(todo, lang)}” to move everyone to it.`)}</>}</p>
    <span className="cyb-act">{other && todo.id !== seen.id && <button type="button" className="btn btn-sm" onClick={() => go(cur.id)}>{L('الدورة الحالية', 'Current cycle')}</button>}<button type="button" className="btn btn-primary btn-sm" id="cycle-start" onClick={() => setStart(todo.id)}>{todo.id === cur.id ? L('إكمال الإعداد', 'Finish setup') : L('بدء الدورة', 'Start this cycle')}</button></span></aside>{dialog}</>
  if (other) return <aside className="cyb cyb-other no-print" id="cycle-bar" role="status"><Icon name="clock" /><p><b>{L(`أنت تعرض «${nameOf(seen, lang)}»${seen.test ? ' (تجريبية)' : ''}، وليست الدورة الحالية.`, `You are viewing “${nameOf(seen, lang)}”${seen.test ? ' (testing)' : ''}, not the current cycle.`)}</b> {L(`كل الأرقام في هذه الصفحة تخصها. الفريق يعمل في «${nameOf(cur, lang)}».`, `Every number on this page belongs to it. The team works in “${nameOf(cur, lang)}”.`)}</p>
    <span className="cyb-act"><button type="button" className="btn btn-primary btn-sm" onClick={() => go(cur.id)}>{L('الانتقال إلى الدورة الحالية', 'Go to the current cycle')}</button></span></aside>
  if (movedTo === seen.id) return <aside className="cyb no-print" id="cycle-bar" role="status"><Icon name="calendar" /><p><b>{L(`انتقلت إلى الدورة الحالية: «${nameOf(seen, lang)}».`, `You are now in the current cycle: “${nameOf(seen, lang)}”.`)}</b> {L(`الاستحقاق ${fmtDay(seen.due, lang)}. إجاباتك في الدورات السابقة محفوظة.`, `Due ${fmtDay(seen.due, lang)}. Your answers in earlier cycles are kept.`)}</p><span className="cyb-act"><button type="button" className="btn btn-sm" onClick={clearMoved}>{L('حسنًا', 'OK')}</button></span></aside>
  return null
}

/** Starts a cycle for the whole team: one question for each thing that does not follow by itself. */
export function StartCycle({ id, onClose }: { id: string; onClose: () => void }) {
  const { lang, t, snap, saveConfig, setCycleId, intake, loadIntake } = useApp(); const toast = useToast(); const L = (ar: string, en: string) => lang === 'ar' ? ar : en
  const cfg = snap!.config; const c = cfg.cycles.find(x => x.id === id)!; const [from, setFrom] = useState<string | null>(() => cycleBefore(cfg, id)?.id || null); const src = cfg.cycles.find(x => x.id === from)
  const [test, setTest] = useState(!!src?.test); const [people, setPeople] = useState(!c.startedAt); const [carry, setCarry] = useState(!!c.prefillFrom && !src?.test); const [files, setFiles] = useState<FilesChoice>(c.filesFrom ? 'new' : c.intakeSince ? 'again' : src?.test && !c.startedAt ? 'new' : 'keep'); const again = cfg.currentCycleId === id && !!c.startedAt; const [busy, setBusy] = useState(false)
  useEffect(() => { void loadIntake(60000) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const n = missingPeople(cfg, from, id); const was = useMemo(() => from ? cycleUse(snap!, from) : null, [snap, from]); const here = useMemo(() => cycleUse(snap!, id), [snap, id])
  const decided = intake ? Object.values(intake.intake.codes).reduce((s, l) => s + l.length, 0) : 0
  const go = async () => { if (busy) return; setBusy(true)
    try { await saveConfig(startCycle(cfg, id, { from, people, carry, files, test }, new Date().toISOString()), `start ${id}`); setCycleId(id); onClose(); toast(again ? t('saved') : L(`بدأت «${nameOf(c, 'ar')}». ينتقل إليها كل شخص عند فتح الأداة أو خلال دقيقتين.`, `“${nameOf(c, 'en')}” has started. Everyone moves to it when they open the tool, or within two minutes.`), 'ok') }
    catch (e) { toast(errMsg(e, t), 'bad'); setBusy(false) } }
  const pickTest = (v: boolean) => { setTest(v); if (v) { setCarry(false); setFiles('new') } }
  return <Modal open onClose={onClose} title={again ? L(`إعداد «${nameOf(c, lang)}»`, `Set up “${nameOf(c, lang)}”`) : L(`بدء «${nameOf(c, lang)}» للفريق`, `Start “${nameOf(c, lang)}” for the team`)} footer={<><button type="button" className="btn" onClick={onClose}>{t('cancel')}</button><button type="button" className="btn btn-primary" id="cycle-go" disabled={busy} onClick={() => { void go() }}>{again ? t('save') : L('بدء الدورة', 'Start the cycle')}</button></>}>
    <div className="cys">
      <p className="cys-lead">{L('تصبح الدورة الحالية للجميع، وتُفتح للإجابة، وتعرضها كل الصفحات: لوحة المتابعة، أعمالي، المراجعة، الأرشيف، والمنافسة.', 'It becomes the current cycle for everyone, opens for answers, and every page shows it: Dashboard, My work, Review, the archives and Standings.')}{here.codes > 0 && <> {L(`الإجابات الموجودة فيها (${here.codes} كودًا) تبقى كما هي.`, `The answers already in it (${here.codes} codes) stay as they are.`)}</>}</p>
      {src && <>
        {cfg.cycles.length > 2 && <label className="cys-from"><span className="label">{L('الدورة السابقة', 'Previous cycle')}</span><select className="select" value={from || ''} onChange={e => { setFrom(e.target.value); setTest(false) }}>{cfg.cycles.filter(x => x.id !== id).map(x => <option key={x.id} value={x.id}>{nameOf(x, lang)}</option>)}</select></label>}
        <label className="cys-q"><input type="checkbox" name="test" checked={test} onChange={e => pickTest(e.target.checked)} /><span><b>{L(`«${nameOf(src, lang)}» كانت للتجربة فقط`, `“${nameOf(src, lang)}” was only for testing`)}</b><small>{L(`تُغلق، ولا تدخل في الاتجاه ولا في المقارنات. لا يُحذف منها شيء: فيها إجابات ${was!.codes} كودًا (عدد المقيّمين: ${was!.people})، ويمكنك إعادة فتحها.`, `It is closed and left out of the trend and comparisons. Nothing is deleted: it holds answers to ${was!.codes} codes from ${was!.people} ${was!.people === 1 ? 'person' : 'people'}, and you can reopen it.`)}</small></span></label>
        <label className="cys-q"><input type="checkbox" name="people" checked={people} onChange={e => setPeople(e.target.checked)} /><span><b>{L('إبقاء المقيّم نفسه لكل كود', 'Keep the same evaluator for each code')}</b><small>{n ? L(`يُنسخ توزيع ${n} كودًا أُسندت يدويًا. من دونه تعود هذه الأكواد إلى مسؤول المشروع.`, `Copies the ${n} assignments made by hand. Without this, those codes go back to the project owner.`) : L('لا توجد إسنادات يدوية تحتاج إلى نسخ.', 'There are no assignments made by hand left to copy.')}</small></span></label>
        <fieldset className="cys-set"><legend>{L('إجابات المقيّمين', 'Evaluators’ answers')}</legend>
          <label className="cys-q"><input type="radio" name="carry" checked={!carry} onChange={() => setCarry(false)} /><span><b>{L('البدء بإجابات فارغة', 'Start with empty answers')}</b></span></label>
          <label className="cys-q"><input type="radio" name="carry" checked={carry} onChange={() => setCarry(true)} /><span><b>{L('إظهار إجابات الدورة السابقة للتحقق منها', 'Show the previous answers for checking')}</b><small>{L('تظهر داخل كل كود، ولا تُحسب حتى يحفظها المقيّم ويقدّمها من جديد.', 'They appear inside each code and count only after the evaluator saves and submits them again.')}</small></span></label></fieldset>
        <fieldset className="cys-set"><legend>{L('ملفات الأدلة الموجودة في المجلدات', 'Evidence files already in the folders')}</legend>
          <label className="cys-q"><input type="radio" name="files" checked={files === 'new'} onChange={() => setFiles('new')} /><span><b>{L('البدء بأرشيف فارغ', 'Start with empty archives')}</b><small>{L('يعرض الأرشيفان ما يُضاف من بدء الدورة فقط. الملفات السابقة تبقى في مكانها وتظهر مع دورتها.', 'Both archives list only what is added from the start of this cycle. Earlier files stay where they are and show with their own cycle.')}</small></span></label>
          <label className="cys-q"><input type="radio" name="files" checked={files === 'again'} onChange={() => setFiles('again')} /><span><b>{L('عرض كل الملفات ومراجعتها من جديد', 'List every file and review it again')}</b><small>{decided ? L(`القرارات المسجلة حتى الآن (${decided}) لا تُحسب في هذه الدورة. الملفات نفسها لا تتغير.`, `Decisions recorded so far (${decided}) do not count in this cycle. The files themselves are not touched.`) : L('الملفات نفسها لا تتغير.', 'The files themselves are not touched.')}</small></span></label>
          <label className="cys-q"><input type="radio" name="files" checked={files === 'keep'} onChange={() => setFiles('keep')} /><span><b>{L('عرض كل الملفات وإبقاء المقبول مقبولًا', 'List every file and keep accepted ones accepted')}</b><small>{L('ينتظر المراجعة الملفات الجديدة فقط.', 'Only new files wait for review.')}</small></span></label></fieldset>
      </>}
    </div>
  </Modal>
}
