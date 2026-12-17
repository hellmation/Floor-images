import { useMemo, useState } from 'react'
import { useApp } from '../store/state'
import { evidenceSupported } from '../store/evidenceFolder'
import { DEPT_ROOT, codeFolderName, createDeptFolders, deptFolderPlan, psScript, zipOfFolders } from '../store/deptFolders'
import { Modal, useToast, errMsg } from './ui'
import { Icon } from './icons'

/** "Department folders": makes the evidence folders by responsible department from the distribution as it stands now. */
export function DeptFolders() {
  const { t, lang, snap, cycleId } = useApp(); const toast = useToast(); const L = (ar: string, en: string) => lang === 'ar' ? ar : en
  const [open, setOpen] = useState(false); const [top, setTop] = useState(DEPT_ROOT); const [prefix, setPrefix] = useState(false); const [busy, setBusy] = useState(false); const [script, setScript] = useState(false)
  const plan = useMemo(() => open ? deptFolderPlan(snap!, cycleId!) : [], [open, snap, cycleId])
  const total = plan.reduce((a, d) => a + d.codes.length, 0); const none = plan.find(d => !d.id)
  const ps = useMemo(() => script ? psScript(top, plan, prefix) : '', [script, top, plan, prefix])
  const direct = async () => {
    setBusy(true)
    try { const parent = await (window as unknown as { showDirectoryPicker: (o: object) => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker({ mode: 'readwrite', id: 'uae-code-dept-folders' })
      const r = await createDeptFolders(parent, top, plan, prefix)
      toast(`${L('تم إنشاء', 'Created')} ${r.created} ${L('مجلدًا', 'folders')}${r.existing ? ` · ${L('موجود من قبل', 'already there')} ${r.existing}` : ''} · ${parent.name}`, 'ok')
    } catch (e) { if ((e as DOMException)?.name !== 'AbortError') toast(errMsg(e, t), 'bad') } finally { setBusy(false) }
  }
  const zip = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(zipOfFolders(top, plan, prefix)); a.download = 'UAE-Code-Department-Folders.zip'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) }
  const copy = async () => { try { await navigator.clipboard.writeText(ps); toast(L('تم نسخ السكربت', 'Script copied'), 'ok') } catch { const el = document.getElementById('dept-ps') as HTMLTextAreaElement | null; el?.select(); toast(L('حدّدتُ النص، اضغط Ctrl+C لنسخه', 'The text is selected; press Ctrl+C to copy it'), 'ok') } }
  return <>
    <button className="btn btn-sm" onClick={() => setOpen(true)} title={L('مجلد رئيسي، بداخله مجلد لكل إدارة مسؤولة، وبداخله مجلد لكل كود', 'One main folder, a folder per responsible department inside it, and a folder per code inside each')}><Icon name="users" />{L('مجلدات الإدارات', 'Department folders')}</button>
    <Modal open={open} onClose={() => setOpen(false)} title={L('مجلدات الأدلة حسب الإدارة المسؤولة', 'Evidence folders by responsible department')}
      footer={<><button className="btn" onClick={() => setOpen(false)}>{t('cancel')}</button>
        <button className="btn" onClick={() => setScript(s => !s)}><Icon name="copy" />{L('سكربت PowerShell', 'PowerShell script')}</button>
        <button className="btn" disabled={!total} onClick={zip}><Icon name="download" />{L('تنزيل ZIP', 'Download ZIP')}</button>
        {evidenceSupported() && <button className="btn btn-primary" disabled={busy || !total} onClick={direct}><Icon name="folder" />{L('إنشاء المجلدات في مجلد أختاره', 'Create the folders in a folder I choose')}</button>}</>}>
      <div className="space-y-4 dept-fold">
        <p className="text-sm text-muted m-0">{L('تُبنى المجلدات من توزيع الأكواد على الإدارات كما هو محفوظ في الأداة الآن. المجلدات الموجودة لا تُغيَّر ولا تُحذف.', 'The folders are built from the distribution of codes to departments as it is saved in the tool now. Existing folders are not changed or removed.')}</p>
        <label className="block"><span className="label">{L('اسم المجلد الرئيسي', 'Main folder name')}</span><input className="input" value={top} onChange={e => setTop(e.target.value)} /></label>
        <label className="flex items-center gap-2 text-sm cursor-pointer"><input type="checkbox" checked={prefix} onChange={e => setPrefix(e.target.checked)} />{L('إضافة كلمة Code قبل رقم الكود', 'Put the word Code before the code number')} <span className="text-muted num" dir="ltr">({codeFolderName('2.1.1', prefix)})</span></label>
        <div className="overflow-x-auto"><table className="tbl dept-fold-tbl"><thead><tr><th>{L('مجلد الإدارة', 'Department folder')}</th><th className="num">{L('مجلدات الأكواد', 'Code folders')}</th><th>{L('من / إلى', 'From / to')}</th></tr></thead>
          <tbody>{plan.map(d => <tr key={d.id || '_'} className={d.id ? '' : 'text-warn-ink'}><td className="font-semibold">{d.name}</td><td className="num">{d.codes.length}</td><td className="num text-muted text-xs" dir="ltr">{d.codes[0]} … {d.codes[d.codes.length - 1]}</td></tr>)}</tbody>
          <tfoot><tr><td>{plan.length} {L('مجلد إدارة', 'department folders')}</td><td className="num">{total}</td><td /></tr></tfoot></table></div>
        {none && <p className="text-sm text-warn-ink m-0 flex items-start gap-2"><Icon name="alert" className="shrink-0 mt-0.5" />{L(`يوجد ${none.codes.length} كودًا بلا إدارة مسؤولة. ستوضع في مجلد «${none.name}». حدّد إدارتها من «تصفح الكود» ثم أعد الإنشاء.`, `${none.codes.length} codes have no responsible department. They go into the folder "${none.name}". Set their department in Browse, then create again.`)}</p>}
        {script && <div><div className="label flex items-center gap-2">{L('الصق هذا في نافذة PowerShell مفتوحة داخل المجلد المطلوب', 'Paste this into a PowerShell window opened in the target folder')}<button className="btn btn-ghost btn-xs ms-auto" onClick={copy}><Icon name="copy" />{L('نسخ', 'Copy')}</button></div>
          <textarea id="dept-ps" className="textarea font-mono text-xs" dir="ltr" rows={7} readOnly value={ps} onFocus={e => e.currentTarget.select()} /></div>}
      </div>
    </Modal>
  </>
}
