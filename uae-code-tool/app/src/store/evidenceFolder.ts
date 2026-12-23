/** Evidence files on the shared drive. The person links the evidence root folder once per browser; files dropped on a
 *  requirement are written to <root>\<pillar folder>\[<sub-pillar folder>\]<code folder>, creating the code folder when
 *  it does not exist. Nothing here runs at start-up: every call is the result of a click or a drop. */
export const DEFAULT_EVIDENCE_ROOT = '\\\\Aprodinfsmb.tax.ae\\Taxpayer_Support_Office\\Development Team\\2026\\كود الامارات - مجلدات الأدلة'
type Dir = FileSystemDirectoryHandle
type AnyDir = Dir & { queryPermission?: (o: { mode: string }) => Promise<string>; requestPermission?: (o: { mode: string }) => Promise<string> }
let root: Dir | null = null

export const evidenceSupported = () => typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function'
export const evidenceRootName = () => root?.name || null

const DB = 'uae-code-evidence', STORE = 'handles'
const withTimeout = <T,>(p: Promise<T>, ms = 3000) => Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))])
function idb(): Promise<IDBDatabase> { return new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('blocked')) }) }
async function remember(h: Dir, key = 'root') { try { const db = await withTimeout(idb()); await withTimeout(new Promise<void>((res, rej) => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(h, key); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error) })); db.close() } catch { /* the link then lasts for this tab only */ } }
async function recall(key = 'root'): Promise<Dir | null> { try { const db = await withTimeout(idb()); const h = await withTimeout(new Promise<Dir | null>((res, rej) => { const q = db.transaction(STORE).objectStore(STORE).get(key); q.onsuccess = () => res((q.result as Dir) || null); q.onerror = () => rej(q.error) })); db.close(); return h && typeof (h as Dir).getDirectoryHandle === 'function' ? h : null } catch { return null } }
async function allowed(h: AnyDir, ask: boolean): Promise<boolean> {
  try { if (!h.queryPermission) return true; if (await h.queryPermission({ mode: 'readwrite' }) === 'granted') return true; if (ask && h.requestPermission) return await h.requestPermission({ mode: 'readwrite' }) === 'granted'; return false } catch { return false }
}
/** The linked evidence root if it is usable right now without asking (no prompt, no picker). */
export async function evidenceRootReady(): Promise<Dir | null> {
  if (!evidenceSupported()) return null
  if (!root) root = await recall()
  return root && await allowed(root as AnyDir, false) ? root : null
}
/** Whether the linked evidence root can be read right now ('ready'), was linked before but needs the person to allow it again ('ask'), or was never linked ('none'). Never prompts. */
export async function evidenceRootState(): Promise<'ready' | 'ask' | 'none'> {
  if (!evidenceSupported()) return 'none'
  if (!root) root = await recall()
  if (!root) return 'none'
  return await allowed(root as AnyDir, false) ? 'ready' : 'ask'
}
/* ---------- The focal points' folder: where the departments' focal points leave their evidence. It is only ever read. ---------- */
export const DEFAULT_FOCAL_ROOT = '\\\\Aprodinfsmb.tax.ae\\Misc\\UAE Code - كود الامارات'
let focal: Dir | null = null
const canRead = async (h: AnyDir, ask: boolean) => { try { if (!h.queryPermission) return true; if (await h.queryPermission({ mode: 'read' }) === 'granted') return true; return ask && h.requestPermission ? await h.requestPermission({ mode: 'read' }) === 'granted' : false } catch { return false } }
/** Links the focal points' folder (read only): re-grants the remembered one or opens the picker. Must be called from a click. */
export async function linkFocalRoot(forcePick = false): Promise<Dir | null> {
  if (!evidenceSupported()) return null
  if (!forcePick) { if (!focal) focal = await recall('focal'); if (focal && await canRead(focal as AnyDir, true)) return focal }
  const picked = await (window as unknown as { showDirectoryPicker: (o: object) => Promise<Dir> }).showDirectoryPicker({ mode: 'read', id: 'uae-code-evidence-focal' })
  focal = picked; await remember(picked, 'focal'); return picked
}
export async function focalRootState(): Promise<'ready' | 'ask' | 'none'> { if (!evidenceSupported()) return 'none'; if (!focal) focal = await recall('focal'); if (!focal) return 'none'; return await canRead(focal as AnyDir, false) ? 'ready' : 'ask' }
export async function focalRootReady(): Promise<Dir | null> { return await focalRootState() === 'ready' ? focal : null }

/** Links the evidence root: re-grants a remembered folder or opens the picker. Must be called from a click. */
export async function linkEvidenceRoot(forcePick = false): Promise<Dir | null> {
  if (!evidenceSupported()) return null
  if (!forcePick) { if (!root) root = await recall(); if (root && await allowed(root as AnyDir, true)) return root }
  const picked = await (window as unknown as { showDirectoryPicker: (o: object) => Promise<Dir> }).showDirectoryPicker({ mode: 'readwrite', id: 'uae-code-evidence' })
  root = picked; await remember(picked); return picked
}

type Listing = [string, Dir][]
/** Folder listings remembered for one batch, so creating folders for many codes does not re-read the share each time. */
export type DirCache = Map<Dir, Listing>
const dirs = async (d: Dir, cache?: DirCache): Promise<Listing> => {
  const hit = cache?.get(d); if (hit) return hit
  const out: Listing = []; for await (const [name, h] of d as unknown as AsyncIterable<[string, FileSystemHandle]>) if (h.kind === 'directory') out.push([name, h as Dir])
  out.sort((a, b) => a[0].localeCompare(b[0])); cache?.set(d, out); return out
}
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** Windows-safe folder name: no reserved characters, no trailing dot or space. */
export const safeName = (s: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 80)
/* Folder names are matched leniently, because the folders are made by hand: Arabic-Indic digits count as digits, a
 * leading word (المحور / Pillar / كود / Code) is optional, and the number may be followed by ".", "-", a space or nothing —
 * but not by more digits, so "1" never matches "10" or "1.2". */
const latin = (s: string) => s.replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, c => String(c.charCodeAt(0) - 0x6F0))
const NUM_END = '(?!\\d|\\.\\d)'
const ORDINAL: Record<string, string> = { '1': 'الأول|الاول|الأولى', '2': 'الثاني|الثانية', '3': 'الثالث|الثالثة', '4': 'الرابع|الرابعة', '5': 'الخامس|الخامسة', '6': 'السادس|السادسة', '7': 'السابع|السابعة', '8': 'الثامن|الثامنة', '9': 'التاسع|التاسعة' }
export const isPillarFolder = (name: string, id: string) => { const n = latin(name)
  return new RegExp('^\\s*(?:المحور|محور|Pillar|P)?\\s*[-_#]?\\s*0*' + esc(id) + NUM_END, 'i').test(n) || (!!ORDINAL[id] && new RegExp('^\\s*(?:المحور|محور)\\s+(?:' + ORDINAL[id] + ')(?![\\u0600-\\u06FF])').test(n)) }
export const startsWithId = (name: string, id: string) => new RegExp('^\\s*(?:الكود|كود|المحور الفرعي|Code|Sub-?pillar)?\\s*[-_#]?\\s*' + esc(id) + NUM_END, 'i').test(latin(name))

export interface SaveResult { segments: string[]; saved: string[]; createdCode: boolean; createdPillar: boolean }
/** Finds the code's folder under the evidence root, creating it when it does not exist. The folder is looked for by its
 *  number inside the pillar folder, directly or one level down inside a sub-pillar folder; a code folder sitting directly
 *  in the root is used too. */
async function locateCodeDir(rootDir: Dir, pillar: { id: string; name: string }, subId: string, codeId: string, cache?: DirCache): Promise<{ dir: Dir; segments: string[]; createdCode: boolean; createdPillar: boolean }> {
  const top = await dirs(rootDir, cache)
  let segments: string[] | null = null; let codeDir: Dir | null = null; let createdPillar = false, createdCode = false
  const atRoot = top.find(([n]) => startsWithId(n, codeId))
  if (atRoot) { segments = [atRoot[0]]; codeDir = atRoot[1] }
  if (!codeDir) {
    let pEntry = top.find(([n]) => isPillarFolder(n, pillar.id))
    if (!pEntry) { const name = safeName(`المحور ${pillar.id} - ${pillar.name}`); pEntry = [name, await rootDir.getDirectoryHandle(name, { create: true })]; createdPillar = true; top.push(pEntry) }
    const [pName, pDir] = pEntry; const level1 = await dirs(pDir, cache)
    const direct = level1.find(([n]) => startsWithId(n, codeId))
    if (direct) { segments = [pName, direct[0]]; codeDir = direct[1] }
    let subEntry: [string, Dir] | undefined
    if (!codeDir) for (const [sn, sd] of level1) { if (!startsWithId(sn, subId)) continue; subEntry = [sn, sd]; const hit = (await dirs(sd, cache)).find(([n]) => startsWithId(n, codeId)); if (hit) { segments = [pName, sn, hit[0]]; codeDir = hit[1] } break }
    // the code may have been filed under a differently numbered folder by hand: look one level down everywhere before creating
    if (!codeDir) for (const [sn, sd] of level1) { if (subEntry && sd === subEntry[1]) continue; const hit = (await dirs(sd, cache)).find(([n]) => startsWithId(n, codeId)); if (hit) { segments = [pName, sn, hit[0]]; codeDir = hit[1]; break } }
    if (!codeDir) { const parent = subEntry ? subEntry[1] : pDir; codeDir = await parent.getDirectoryHandle(codeId, { create: true }); segments = subEntry ? [pName, subEntry[0], codeId] : [pName, codeId]; createdCode = true
      const list = cache?.get(parent); if (list) list.push([codeId, codeDir]) }
  }
  return { dir: codeDir, segments: segments!, createdCode, createdPillar }
}
/** Saves files into the code's folder under the evidence root, creating the folder when it does not exist. With no
 *  files it only makes sure the folder is there. */
export async function saveEvidenceFiles(rootDir: Dir, pillar: { id: string; name: string }, subId: string, codeId: string, files: File[], cache?: DirCache): Promise<SaveResult> {
  const { dir: codeDir, segments, createdCode, createdPillar } = await locateCodeDir(rootDir, pillar, subId, codeId, cache)
  const saved: string[] = []
  for (const f of files) {
    let name = safeFile(f.name); const dot = name.lastIndexOf('.'); const stem = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : ''
    for (let i = 2; i < 200 && await exists(codeDir, name); i++) name = `${stem} (${i})${ext}` // never overwrite an existing evidence file
    const fh = await codeDir.getFileHandle(name, { create: true }); const w = await fh.createWritable(); await w.write(f); await w.close(); saved.push(name)
  }
  return { segments, saved, createdCode, createdPillar }
}
/* ---------- Taking over the focal points' files: a copy into the same code's folder in the team's evidence folder ---------- */
export interface CopyItem { file: File; /** sub-folders below the code folder, kept as they were */ sub: string[] }
export interface CopyResult { segments: string[]; createdCode: boolean; files: { savedAs: string; to: string; already: boolean }[] }
/** Copies files into the code's folder (and the same sub-folders below it). Nothing is ever overwritten: a file with the
 *  same name and the same size is taken to be the same file and left alone; a different file with that name is saved
 *  beside it as "name (2)". A copy that fails half-way is removed again. */
export async function copyIntoCodeFolder(rootDir: Dir, pillar: { id: string; name: string }, subId: string, codeId: string, items: CopyItem[], cache?: DirCache): Promise<CopyResult> {
  const { dir: codeDir, segments, createdCode } = await locateCodeDir(rootDir, pillar, subId, codeId, cache)
  const out: CopyResult['files'] = []
  for (const it of items) {
    let d = codeDir; const path = [...segments]
    for (const seg of it.sub) { const n = safeName(seg) || '_'; d = await d.getDirectoryHandle(n, { create: true }); path.push(n) }
    const base = safeFile(it.file.name); const dot = base.lastIndexOf('.'); const stem = dot > 0 ? base.slice(0, dot) : base, ext = dot > 0 ? base.slice(dot) : ''
    let name = base, already = false, free = false
    for (let i = 2; i < 200; i++) { const size = await sizeOf(d, name); if (size === null) { free = true; break } if (size === it.file.size) { already = true; break } name = `${stem} (${i})${ext}` }
    if (!already && !free) throw new Error('no free file name')   // never write over a name that was not confirmed free
    if (!already) { const fh = await d.getFileHandle(name, { create: true })
      try { const w = await fh.createWritable(); await w.write(it.file); await w.close() } catch (e) { try { await d.removeEntry(name) } catch { /* nothing usable was left */ } throw e } }
    out.push({ savedAs: name, to: path.join(' / '), already })
  }
  return { segments, createdCode, files: out }
}
/** Size of the file with this name, null when no such file exists, -1 when the name is taken by a folder. Any other error is passed on:
 *  a file that could not be read is not the same as a file that is not there, and must never be written over. */
async function sizeOf(d: Dir, name: string): Promise<number | null> { let h: FileSystemFileHandle
  try { h = await d.getFileHandle(name) } catch (e) { const n = (e as DOMException)?.name; if (n === 'NotFoundError') return null; if (n === 'TypeMismatchError') return -1; throw e }
  return (await h.getFile()).size }
const safeFile = (s: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim() || 'file'
async function exists(d: Dir, name: string) { try { await d.getFileHandle(name); return true } catch { return false } }

/* ---------- Self-check: is this browser linked to a usable evidence folder, and does it look like the right one? ---------- */
export interface RootCheck {
  supported: boolean
  linked: boolean                       // a folder was chosen on this browser at some point
  name: string | null                   // its name (the browser never reveals the full path)
  permission: 'granted' | 'prompt' | 'denied' | 'unknown'
  canWrite: boolean | null              // a file could be created and removed in it
  writeError?: string
  pillars: { id: string; folder: string | null; subFolders: number; codeFolders: number }[]
  codeFoldersAtRoot: number
  other: string[]                       // top-level folders that are neither a pillar nor a code folder
}
const looksLikeCode = (n: string) => /^\s*(?:\S+\s+)?\d+\.\d+\.\d+[a-z]?(?!\d|\.\d)/i.test(latin(n))
const looksLikeSub = (n: string) => /^\s*(?:\S+\s+){0,2}\d+\.\d+(?!\d|\.\d)/.test(latin(n))
/** Checks the linked evidence folder without changing anything in it except a test file that is removed again.
 *  `ask` may show the browser's permission prompt, so pass true only from a click. */
export async function checkEvidenceRoot(pillarIds: string[], ask: boolean): Promise<RootCheck> {
  const res: RootCheck = { supported: evidenceSupported(), linked: false, name: null, permission: 'unknown', canWrite: null, pillars: pillarIds.map(id => ({ id, folder: null, subFolders: 0, codeFolders: 0 })), codeFoldersAtRoot: 0, other: [] }
  if (!res.supported) return res
  if (!root) root = await recall()
  if (!root) return res
  res.linked = true; res.name = root.name
  const h = root as AnyDir
  try { res.permission = h.queryPermission ? await h.queryPermission({ mode: 'readwrite' }) as RootCheck['permission'] : 'granted' } catch { res.permission = 'unknown' }
  if (res.permission !== 'granted' && ask && h.requestPermission) { try { res.permission = await h.requestPermission({ mode: 'readwrite' }) as RootCheck['permission'] } catch { /* stays as it was */ } }
  if (res.permission !== 'granted') return res
  const probe = `.uae-code-check-${Date.now()}.tmp`
  try { const fh = await root.getFileHandle(probe, { create: true }); const w = await fh.createWritable(); await w.write('ok'); await w.close(); await root.removeEntry(probe); res.canWrite = true }
  catch (e) { res.canWrite = false; res.writeError = (e as Error)?.message || String(e); try { await root.removeEntry(probe) } catch { /* nothing was left */ } }
  try {
    const top = await dirs(root)
    for (const [n, d] of top) {
      const p = res.pillars.find(x => !x.folder && isPillarFolder(n, x.id))
      if (!p) { if (looksLikeCode(n)) res.codeFoldersAtRoot++; else res.other.push(n); continue }
      p.folder = n
      for (const [n1, d1] of await dirs(d)) { if (looksLikeCode(n1)) p.codeFolders++; else if (looksLikeSub(n1)) { p.subFolders++; p.codeFolders += (await dirs(d1)).filter(([n2]) => looksLikeCode(n2)).length } }
    }
  } catch (e) { res.writeError = res.writeError || (e as Error)?.message }
  return res
}
/** Leaves a small marker file in the linked folder so a person can open the shared path in the file explorer and see
 *  that it is the same folder. Returns the file name. */
export async function writeEvidenceMarker(who: string, text: string): Promise<string | null> {
  const r = await evidenceRootReady(); if (!r) return null
  const d = new Date(); const pad = (n: number) => String(n).padStart(2, '0')
  const name = safeFile(`_فحص ربط الأداة - ${who} - ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}.${pad(d.getMinutes())}.txt`)
  const fh = await r.getFileHandle(name, { create: true }); const w = await fh.createWritable(); await w.write(text); await w.close(); return name
}
export async function removeEvidenceMarker(name: string): Promise<boolean> { const r = await evidenceRootReady(); if (!r) return false; try { await r.removeEntry(name); return true } catch { return false } }


/* ---------- Evidence archive: an inventory of the files that are in the evidence folder right now ---------- */
export type FileKind = 'pdf' | 'word' | 'excel' | 'ppt' | 'image' | 'mail' | 'media' | 'zip' | 'text' | 'link' | 'other'
const KIND: Record<string, FileKind> = {}
for (const [k, exts] of Object.entries({ pdf: 'pdf', word: 'doc docx docm dotx rtf odt', excel: 'xls xlsx xlsm xlsb csv ods', ppt: 'ppt pptx ppsx pptm odp', image: 'png jpg jpeg gif bmp webp tif tiff heic svg',
  mail: 'msg eml', media: 'mp4 mov avi mkv wmv webm mp3 wav m4a', zip: 'zip rar 7z gz tar', text: 'txt md json xml html htm log', link: 'url lnk webloc' } as Record<FileKind, string>)) for (const e of exts.split(' ')) KIND[e] = k as FileKind
export const kindOf = (ext: string): FileKind => KIND[ext.toLowerCase()] || 'other'
export interface ScanFile { name: string; ext: string; kind: FileKind; size: number; modified: number; /** folder of the file, relative to the scanned root */ dir: string; codeId: string | null; pillarId: string | null }
export interface Known { firstAt: string; seen: Map<string, string> }
export interface ScanResult { root: string; at: string; ms: number; files: ScanFile[]; /** code id -> its folder (relative path), also when the folder is empty */ codeFolders: Record<string, string>; folders: number; truncated: boolean; errors: number; /** when the tool first saw each file (empty for files already there at the first reading), kept with the reading so the dates show before the folder is read again */ known?: Known; /** the reading did not cover the whole folder: stopped, cut at the file limit, or a sub-folder could not be read */ partial?: boolean }
const CODE_AT_START = /^\s*(?:(?:الكود|كود|Code)\s*[-_#]?\s*)?(\d+\.\d+\.\d+[a-z]?)(?!\d|\.\d)/i
const SKIP_FILE = /^(?:\.|~\$|Thumbs\.db$|desktop\.ini$|_فحص ربط الأداة)/i
const MAX_FILES = 25000, MAX_DEPTH = 9
/* File handles of the last scan, kept for this tab only, so a file can be opened from the archive. They are never stored. */
const scanHandles = new Map<string, Map<string, FileSystemFileHandle>>()   // scanned folder name -> file key -> handle
export const scanFileKey = (f: { dir: string; name: string }) => f.dir + '/' + f.name
export async function openScannedFile(f: { dir: string; name: string }, root: string): Promise<boolean> {
  const h = scanHandles.get(root)?.get(scanFileKey(f)); if (!h) return false
  const file = await h.getFile(); const url = URL.createObjectURL(file)
  /* what the browser can show (PDF, pictures, text, video, sound) opens in a new tab; anything else (Word, Excel, PowerPoint, zip…) is saved under its own name, so it opens in its own program */
  if (/^(application\/pdf|image\/|text\/|video\/|audio\/)/.test(file.type)) window.open(url, '_blank', 'noopener')
  else { const a = document.createElement('a'); a.href = url; a.download = f.name; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove() }
  setTimeout(() => URL.revokeObjectURL(url), 60000); return true
}
/** The file itself, read from the folder it was scanned in (this tab only). */
export async function scannedFile(f: { dir: string; name: string }, root: string): Promise<File | null> { const h = scanHandles.get(root)?.get(scanFileKey(f)); if (!h) return null; return await h.getFile() }
export const canOpenScanned = (f: { dir: string; name: string }, root: string) => !!scanHandles.get(root)?.has(scanFileKey(f))
/** Reads the whole folder tree (read only) and lists every file with its type, size and date. A file belongs to the code
 *  whose numbered folder it sits under, at any depth and in any layout (pillar › sub-pillar › code, department › code, or
 *  code folders directly in the root); a loose file whose own name starts with a code number is filed under that code. */
export async function scanEvidence(rootDir: Dir, codeIds: string[], pillarIds: string[], onProgress?: (files: number, folder: string) => void, stop?: { now: boolean }): Promise<ScanResult> {
  const t0 = Date.now(); const known = new Map(codeIds.map(id => [id.toLowerCase(), id])); const res: ScanResult = { root: rootDir.name, at: new Date().toISOString(), ms: 0, files: [], codeFolders: {}, folders: 0, truncated: false, errors: 0 }
  const handles = new Map<string, FileSystemFileHandle>(); let unread = 0
  const codeOf = (name: string) => { const m = CODE_AT_START.exec(latin(name)); return m ? known.get(m[1].toLowerCase()) || null : null }
  const walk = async (d: Dir, path: string[], codeId: string | null, pillarId: string | null, depth: number): Promise<void> => {
    if (stop?.now || res.truncated) return
    const subs: [string, Dir][] = []; const files: [string, FileSystemFileHandle][] = []
    try { for await (const [name, h] of d as unknown as AsyncIterable<[string, FileSystemHandle]>) { if (h.kind === 'directory') subs.push([name, h as Dir]); else if (!SKIP_FILE.test(name)) files.push([name, h as FileSystemFileHandle]) } }
    catch (e) { if (depth === 0) throw e; res.errors++; unread++; return }   // an unreadable root is a failed scan, never an empty inventory
    res.folders++; const dir = path.join(' / '); onProgress?.(res.files.length, dir)
    for (let i = 0; i < files.length; i += 12) {
      await Promise.all(files.slice(i, i + 12).map(async ([name, h]) => {
        if (res.files.length >= MAX_FILES) { res.truncated = true; return }
        let size = 0, modified = 0; try { const f = await h.getFile(); size = f.size; modified = f.lastModified } catch { res.errors++ }
        const dot = name.lastIndexOf('.'); const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : ''
        const own = codeId || codeOf(name)
        const rec: ScanFile = { name, ext, kind: kindOf(ext), size, modified, dir, codeId: own, pillarId: own ? own.split('.')[0] : pillarId }
        res.files.push(rec); handles.set(scanFileKey(rec), h)
      }))
    }
    if (depth >= MAX_DEPTH) return
    subs.sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }))
    for (const [name, h] of subs) {
      if (name.startsWith('.') || name.startsWith('$')) continue
      let c = codeId, p = pillarId
      if (!c) { c = codeOf(name); if (c) { p = c.split('.')[0]; if (!res.codeFolders[c]) res.codeFolders[c] = [...path, name].join(' / ') } }
      if (!c && !p) p = pillarIds.find(id => isPillarFolder(name, id)) || null
      await walk(h, [...path, name], c, p, depth + 1)
    }
  }
  await walk(rootDir, [], null, null, 0)
  if (stop?.now || res.truncated || unread) res.partial = true
  /* the files of the reading in use stay openable until this one ends; an unfinished reading adds to them, it does not replace them */
  const before = scanHandles.get(rootDir.name); scanHandles.set(rootDir.name, res.partial && before ? new Map([...before, ...handles]) : handles)
  res.ms = Date.now() - t0; return res
}
/** Whether a folder can be read right now without asking. */
export async function canReadDir(h: Dir): Promise<boolean> { const a = h as AnyDir; try { return !a.queryPermission || await a.queryPermission({ mode: 'read' }) === 'granted' } catch { return false } }
/** Opens the picker for any folder to scan (read only); it does not replace the linked evidence root. Must be called from a click. */
export async function pickFolderToScan(): Promise<Dir | null> {
  if (!evidenceSupported()) return null
  return await (window as unknown as { showDirectoryPicker: (o: object) => Promise<Dir> }).showDirectoryPicker({ mode: 'read', id: 'uae-code-evidence-scan' })
}
/* The last inventory is kept on this computer (beside the remembered folder link), so the archive opens with it until the next scan. */
export async function rememberScan(r: ScanResult, key = 'scan'): Promise<void> { try { const db = await withTimeout(idb()); await withTimeout(new Promise<void>((res, rej) => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(r, key); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error) }), 8000); db.close() } catch { /* kept for this tab only */ } }
export async function recallScan(key = 'scan'): Promise<ScanResult | null> { try { const db = await withTimeout(idb()); const r = await withTimeout(new Promise<ScanResult | null>((res, rej) => { const q = db.transaction(STORE).objectStore(STORE).get(key); q.onsuccess = () => res((q.result as ScanResult) || null); q.onerror = () => rej(q.error) })); db.close(); return r && Array.isArray(r.files) ? r : null } catch { return null } }
