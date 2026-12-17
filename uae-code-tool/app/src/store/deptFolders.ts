import type { Snapshot } from '../types'
import { master, departmentOf, deptName, sortIds } from './scoring'
import { safeName } from './evidenceFolder'

/* Evidence folders by responsible department: one main folder, inside it a folder per department (Arabic name), and inside
 * each a folder per code named with the code number. The plan is read from the distribution as it stands in the data now,
 * so it follows every change made in the tool. It can be made three ways: straight into a folder the person picks,
 * as a ZIP download, or as a PowerShell script to paste (for browsers that allow neither). */
export interface DeptFolder { id: string; name: string; codes: string[] }
export const DEPT_ROOT = 'كود الإمارات - أدلة الإدارات'
export const NO_DEPT = 'بدون إدارة مسؤولة - تحتاج تحديد'

export function deptFolderPlan(snap: Snapshot, cycleId: string): DeptFolder[] {
  const by = new Map<string, string[]>()
  for (const c of master.codes) { const k = departmentOf(snap, cycleId, c.id) || ''; const a = by.get(k); if (a) a.push(c.id); else by.set(k, [c.id]) }
  return [...by.entries()].map(([id, codes]) => ({ id, name: id ? safeName(deptName(snap.config, id, 'ar') || id) : NO_DEPT, codes: codes.sort(sortIds) }))
    .sort((a, b) => (a.id ? 0 : 1) - (b.id ? 0 : 1) || b.codes.length - a.codes.length || a.name.localeCompare(b.name, 'ar'))
}
export const codeFolderName = (codeId: string, prefix: boolean) => prefix ? `Code ${codeId}` : codeId
const paths = (top: string, plan: DeptFolder[], prefix: boolean) => { const out = [top + '/']; for (const d of plan) { out.push(`${top}/${d.name}/`); for (const c of d.codes) out.push(`${top}/${d.name}/${codeFolderName(c, prefix)}/`) } return out }

/** A ZIP that holds only the (empty) folders. Stored, UTF-8 names; opens in the Windows file explorer. */
export function zipOfFolders(top: string, plan: DeptFolder[], prefix: boolean): Blob {
  const enc = new TextEncoder(); const names = paths(safeName(top) || DEPT_ROOT, plan, prefix).map(p => enc.encode(p))
  const d = new Date(); const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
  const local: Uint8Array[] = [], central: Uint8Array[] = []; let off = 0
  for (const n of names) {
    const l = new Uint8Array(30 + n.length), lv = new DataView(l.buffer)
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true); lv.setUint16(10, time, true); lv.setUint16(12, date, true); lv.setUint16(26, n.length, true); l.set(n, 30)
    const c = new Uint8Array(46 + n.length), cv = new DataView(c.buffer)
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true); cv.setUint16(12, time, true); cv.setUint16(14, date, true); cv.setUint16(28, n.length, true); cv.setUint32(38, 0x10, true); cv.setUint32(42, off, true); c.set(n, 46)
    local.push(l); central.push(c); off += l.length
  }
  const cdSize = central.reduce((a, x) => a + x.length, 0); const end = new Uint8Array(22), ev = new DataView(end.buffer)
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, names.length, true); ev.setUint16(10, names.length, true); ev.setUint32(12, cdSize, true); ev.setUint32(16, off, true)
  return new Blob([...local, ...central, end] as BlobPart[], { type: 'application/zip' })
}

/** A PowerShell script that makes the same folders in the folder it is run from. Existing folders are left as they are. */
export function psScript(top: string, plan: DeptFolder[], prefix: boolean): string {
  const q = (s: string) => "'" + s.replace(/'/g, "''") + "'"
  const lines = plan.map(d => `  ${q(d.name)} = ${q(d.codes.map(c => codeFolderName(c, prefix)).join(','))}`)
  return [`$root = Join-Path (Get-Location) ${q(safeName(top) || DEPT_ROOT)}`, '$plan = [ordered]@{', ...lines, '}',
    'foreach ($dept in $plan.Keys) { foreach ($code in $plan[$dept].Split(\',\')) { New-Item -ItemType Directory -Force -Path (Join-Path (Join-Path $root $dept) $code) | Out-Null } }',
    'Write-Host ("Done: " + (Get-ChildItem $root -Directory -Recurse -Depth 1 | Measure-Object).Count + " folders in " + $root)'].join('\r\n')
}

/** Makes the folders inside a folder the person picked. Nothing existing is changed or removed. */
export async function createDeptFolders(parent: FileSystemDirectoryHandle, top: string, plan: DeptFolder[], prefix: boolean): Promise<{ created: number; existing: number }> {
  let created = 0, existing = 0
  const sub = async (d: FileSystemDirectoryHandle, name: string) => { try { const h = await d.getDirectoryHandle(name); existing++; return h } catch { const h = await d.getDirectoryHandle(name, { create: true }); created++; return h } }
  const root = await sub(parent, safeName(top) || DEPT_ROOT); created = 0; existing = 0   // the main folder itself is not counted
  for (const d of plan) { const dd = await sub(root, d.name); for (const c of d.codes) await sub(dd, codeFolderName(c, prefix)) }
  return { created, existing }
}
