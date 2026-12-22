import type { Config } from '../types'
import { resolveDept } from './scoring'

/* Reading a pasted list of evidence partners. A line may start with its department, written the way people write it
   ("IT", "Admin Affairs", "Tax Payers Services"), so one list can cover every department. Nothing here is specific to a person. */

const STOP = new Set(['department', 'dept', 'office', 'sector', 'team', 'and', 'of', 'the', 'for', 'اداره', 'مكتب', 'قطاع', 'فريق', 'و'])
const EMAIL = /^\S+@\S+\.\S+$/

function words(s: string): string[] {
  const n = s.toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/&/g, ' and ').replace(/[^a-z0-9\u0600-\u06FF]+/g, ' ').trim()
    .replace(/\btax ?payers?\b/g, 'taxpayer').replace(/\btax support\b/g, 'taxpayer support').replace(/\badmin\b/g, 'administrative').replace(/\bit\b/g, 'information technology').replace(/\bhr\b/g, 'human resources')
    .replace(/\bgov\b/g, 'government').replace(/\bcomms?\b/g, 'communication').replace(/\bpmo\b/g, 'project management')
  return n.split(' ').map(w => w.replace(/^و?ال(?=.{3,})/, '')).filter(w => w && !STOP.has(w))
}
/* Two words are the same when equal, or when one only adds an ending to the other ("service" / "services"). Kept tight on purpose:
   a loose match reads people's names as departments ("Ali" as "Alignment"). Arabic words must be equal. */
const same = (a: string, b: string) => a === b || (/^[a-z]+$/.test(a + b) && Math.min(a.length, b.length) >= 4 && Math.abs(a.length - b.length) <= 2 && (a.startsWith(b) || b.startsWith(a)))

/** The department a piece of text names, or '' when it names none or could mean more than one. */
export function matchDept(cfg: Config, text: string, exact = false): string {
  const w = words(text); if (!w.length) return ''; const eq = exact ? (a: string, b: string) => a === b : same
  const best = new Map<string, number>()   // department -> its words the text left out (fewer = closer)
  for (const d of cfg.departments) {
    const id = resolveDept(cfg, d.id); if (!id) continue
    for (const nm of [d.name_en, d.name_ar]) {
      const dw = words(nm || ''); if (!dw.length || !w.every(x => dw.some(y => eq(x, y)))) continue
      const left = dw.filter(y => !w.some(x => eq(x, y))).length
      if (!best.has(id) || left < best.get(id)!) best.set(id, left)
    }
  }
  if (!best.size) return ''
  const min = Math.min(...best.values()); const top = [...best].filter(([, n]) => n === min)
  return top.length === 1 ? top[0][0] : ''
}

export interface PastedPartner { deptId: string; name: string; title: string; email: string }

/** One partner per line: [department] name [job title] [e-mail], split by tabs (Excel), ";" or "|", or just by spaces. */
export function parsePartnerLines(cfg: Config, text: string, fallbackDept: string): PastedPartner[] {
  const out: PastedPartner[] = []
  for (const line of text.split(/\r?\n/)) {
    let cells = line.split(/\t|;|\|/).map(c => c.trim()).filter(Boolean); if (!cells.length) continue
    let email = cells.find(c => EMAIL.test(c)) || ''; const spaced = cells.length === 1
    if (cells.length === 1 && !email) {   // no separators: "Department Name Surname mail@x.y"
      const tk = cells[0].split(/\s+/); const at = tk.findIndex(x => EMAIL.test(x))
      if (at >= 0) { email = tk[at]; cells = [tk.slice(0, at).join(' '), tk.slice(at + 1).join(' ')].filter(Boolean) }
    }
    const rest = cells.filter(c => c !== email); if (!rest.length) continue
    let deptId = ''
    if (rest.length > 1) { deptId = matchDept(cfg, rest[0]); if (deptId) rest.shift() }
    if (!deptId && spaced) {   // a line with no separators: the department may lead the name; only whole-word matches count here, so a first name is never taken for one
      const tk = rest[0].split(/\s+/)
      for (let n = tk.length - 1; n >= 1 && !deptId; n--) { const d = matchDept(cfg, tk.slice(0, n).join(' '), true); if (d) { deptId = d; rest[0] = tk.slice(n).join(' ') } }
    }
    out.push({ deptId: deptId || fallbackDept, name: rest[0].replace(/\s+/g, ' ').trim(), title: rest[1] || '', email })
  }
  return out.filter(r => r.name)
}
