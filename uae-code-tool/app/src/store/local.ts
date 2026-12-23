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

/* Saved filters: a named set of a page's filters, kept for this person on this computer only. */
export type ViewValues = Record<string, string | boolean>
export interface SavedView { id: string; name: string; v: ViewValues }
export const VIEW_PAGES = ['browse', 'my', 'review', 'evidence', 'focal'] as const
export const VIEWS_MAX = 12
const viewsKey = (uid: string, page: string) => `uae-code-tool:views:${uid}:${page}`
const okValues = (v: unknown): v is ViewValues => !!v && typeof v === 'object' && !Array.isArray(v) && Object.values(v as object).every(x => typeof x === 'string' || typeof x === 'boolean')
export function readViews(uid: string, page: string): SavedView[] {
  const k = viewsKey(uid, page)
  try { const raw = localStorage.getItem(k) ?? mem[k]; const a: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(a) ? (a as SavedView[]).filter(x => x && typeof x.id === 'string' && typeof x.name === 'string' && x.name.trim() !== '' && okValues(x.v)).slice(0, VIEWS_MAX) : [] }
  catch { return [] }
}
export function writeViews(uid: string, page: string, list: SavedView[]) { const k = viewsKey(uid, page); const s = JSON.stringify(list.slice(0, VIEWS_MAX)); mem[k] = s; try { localStorage.setItem(k, s) } catch { /* private mode: memory only */ } }
/* Opening a saved filter from elsewhere (the search box): the values wait here until that page's filter bar picks them up. */
let pending: { page: string; v: ViewValues } | null = null
export function openSavedView(page: string, v: ViewValues) { pending = { page, v }; if (location.hash.replace(/^#\/?/, '').split('?')[0] !== page) location.hash = '#/' + page; window.dispatchEvent(new Event('uae:saved-view')) }
export function takePendingView(page: string): ViewValues | null { if (pending?.page !== page) return null; const v = pending.v; pending = null; return v }
