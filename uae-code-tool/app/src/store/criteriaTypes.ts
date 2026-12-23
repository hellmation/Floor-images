import data from '../data/criteria-types.json'
import { sortIds } from './scoring'

/** The type of every monitoring criterion and the evidence that suits it. Guidance only: nothing here changes an answer or a score. */
export type Pair = [string, string]   // [Arabic, English]
export interface CritType { name: Pair; what: Pair; best: Pair; also: Pair; not: Pair; check: Pair }
const TYPES = data.types as unknown as Record<string, CritType>
const CODES = data.codes as unknown as Record<string, Record<string, string>>
const MYSTERY = new Set(data.mystery)

export const critType = (code: string, n: number): [string, CritType] | null => { const k = CODES[code]?.[String(n)]; return k && TYPES[k] ? [k, TYPES[k]] : null }
export const visitHelps = (code: string, n: number) => MYSTERY.has(`${code}/${n}`)
export const critCount = (k: string) => Object.values(CODES).reduce((a, c) => a + Object.values(c).filter(v => v === k).length, 0)
export const codesOfType = (k: string) => Object.keys(CODES).filter(id => Object.values(CODES[id]).includes(k)).sort(sortIds)
/** most used first */
export const CRIT_TYPES = Object.entries(TYPES).sort((a, b) => critCount(b[0]) - critCount(a[0]))
