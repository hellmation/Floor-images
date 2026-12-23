import { master } from './scoring'

/* Small personal lists kept on this computer only (never in the shared folder): the codes a person opened last and
 * the readiness checks they ticked. localStorage when the browser allows it, memory until the tab closes otherwise. */
const mem: Record<string, string> = {}
export function readList(key: string): string[] {
  try { const v = localStorage.getItem(key) ?? mem[key]; const a: unknown = v ? JSON.parse(v) : []; return Array.isArray(a) ? a.filter((x): x is string => typeof x === 'string') : [] }
  catch { try { return mem[key] ? JSON.parse(mem[key]) as string[] : [] } catch { return [] } }
}
export function writeList(key: string, list: string[]) { const s = JSON.stringify(list); mem[key] = s; try { localStorage.setItem(key, s) } catch { /* private mode: memory only */ } }

const codeIds = new Set(master.codes.map(c => c.id))
const recentKey = (uid: string) => 'uae-code-tool:recent:' + uid
/** Codes this person opened, newest first. */
export const readRecent = (uid: string) => readList(recentKey(uid)).filter(id => codeIds.has(id))
export function pushRecent(uid: string, id: string) { if (!codeIds.has(id)) return; writeList(recentKey(uid), [id, ...readRecent(uid).filter(x => x !== id)].slice(0, 8)) }
