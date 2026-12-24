import { useEffect } from 'react'

/* A wide table is unreadable on a small screen, so each row is shown as a card (styles: responsive.css, "tables as cards"):
 * always on a phone, and on a tablet or small window when the table does not fit the width it has. The page keeps one table
 * in the code. This only marks the table and tells each cell what it is and which column it belongs to; the styles do the
 * rest. Larger screens and printing always get the real table. */
const NARROW = '(max-width: 1100px)', PHONE = '(max-width: 767px)'
const TABLES = 'table.tbl, table.brief-tbl, table.sp-table'

const text = (e: Element) => { const c = e.cloneNode(true) as Element; c.querySelectorAll('button, .info-tip, .sr-only').forEach(x => x.remove()); return (c.textContent || '').replace(/\s+/g, ' ').trim() }
const set = (e: Element, k: string, v: string | null) => { if (v === null) { if (e.hasAttribute(k)) e.removeAttribute(k) } else if (e.getAttribute(k) !== v) e.setAttribute(k, v) }

function markTable(tb: HTMLTableElement) {
  const heads = [...(tb.tHead?.rows[0]?.cells || [])]
  const names = heads.map(text)
  // a header cell stays visible only when it holds a control: the "how is this calculated" mark, "select all", or a copy button
  heads.forEach((h, i) => { const box = h.querySelector('input[type="checkbox"]'); set(h, 'data-h', box ? 'all' : h.querySelector('button') ? 'on' : null); if (box) set(h, 'data-label', box.getAttribute('aria-label') || names[i]) })
  if (tb.tHead) set(tb.tHead, 'data-k', heads.some(h => h.hasAttribute('data-h')) ? null : 'off')   // nothing to show in the header: take it away for screen readers too
  set(tb, 'role', 'table'); tb.querySelectorAll('thead, tbody, tfoot').forEach(x => set(x, 'role', 'rowgroup')); heads.forEach(h => set(h, 'role', 'columnheader'))
  for (const tr of tb.rows) { set(tr, 'role', 'row'); if (tr.parentElement === tb.tHead) continue
    let col = 0, seen = 0
    for (const td of tr.cells) { const at = col; col += td.colSpan; set(td, 'role', 'cell')
      if (td.classList.contains('print-only')) { set(td, 'data-k', 'off'); continue }
      const label = names[at] || '', box = td.querySelector('input[type="checkbox"]'), own = (td.textContent || '').trim()
      const full = text(td) || own, field = td.querySelector('input:not([type="checkbox"]), select, textarea')
      let k: string
      if (box && !own && !field && !label) k = 'check'
      else if (!own && !td.querySelector('img, svg, input, select, textarea, button')) k = 'off'
      else if (td.colSpan > 2) k = 'full'
      else if (field) { k = 'field'; seen++ }
      else if (seen === 0) { k = full.length <= 10 && (!!td.querySelector('.code-id') || /\bnum\b|\bmono\b/.test(td.className) || !/^[\p{L}\s.'-]+$/u.test(full)) ? 'lead' : 'title'; seen = k === 'lead' ? 1 : 2 }
      else if (seen === 1 && full.length <= 60) { k = 'title'; seen = 2 }
      else if (!label || (box === null && own && own === (td.querySelector('.btn-primary')?.textContent || '').trim())) k = 'act'   // a main button alone in its cell needs no column name
      else if (full.length > 60) { k = 'text'; seen = 2 }
      else { k = full.length > 18 || td.querySelector('.bar, .btn') ? 'wide' : 'stat'; seen = 2 }
      set(td, 'data-k', k); set(td, 'data-label', k === 'stat' || k === 'wide' || k === 'field' ? label || null : null) } }
}
/* A row of tabs slides sideways on a phone: bring the chosen tab into view when it changes, and leave it alone otherwise. */
const lastTab = new WeakMap<Element, Element>()
function showTabs() {
  document.querySelectorAll<HTMLElement>('#main :is(.seg.ftabs, .follow-tabs)').forEach(row => {
    const on = row.querySelector<HTMLElement>('[aria-pressed="true"], [aria-current="page"]'); if (!on || lastTab.get(row) === on) return
    lastTab.set(row, on); if (row.scrollWidth <= row.clientWidth) return
    const a = on.getBoundingClientRect(), b = row.getBoundingClientRect(); row.scrollLeft += a.left + a.width / 2 - (b.left + b.width / 2)
  })
}
/* Measured again only when the room or the columns change: measuring lays the whole table out. */
const fits = new WeakMap<HTMLTableElement, { key: string; cards: boolean }>()
function asCards(tb: HTMLTableElement) {
  if (matchMedia(PHONE).matches) return true
  const box = tb.parentElement; if (!box) return false
  const key = [box.clientWidth, tb.tHead?.rows[0]?.cells.length, document.documentElement.lang, tb.tBodies[0]?.rows.length ? 1 : 0].join(); const was = fits.get(tb); if (was?.key === key) return was.cards
  tb.removeAttribute('data-cards'); const cs = getComputedStyle(box), room = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
  const cards = tb.scrollWidth > room + 1 || tb.offsetWidth > room + 1; fits.set(tb, { key, cards }); return cards
}
function layTable(tb: HTMLTableElement) { if (asCards(tb)) { set(tb, 'data-cards', ''); markTable(tb) } else if (tb.hasAttribute('data-cards') || tb.querySelector('[data-k]')) { clear(tb); tb.removeAttribute('data-cards') } }
function clear(tb: HTMLTableElement) { for (const e of [tb, ...tb.querySelectorAll('thead, tbody, tfoot, tr, td, th')]) for (const k of ['role', 'data-k', 'data-h', 'data-label']) e.removeAttribute(k) }

/** Keeps the tables inside #main marked while the screen is narrow. */
export function useCardTables() {
  useEffect(() => {
    const mq = matchMedia(NARROW); let obs: MutationObserver | null = null, raf = 0
    const run = () => { raf = 0; document.querySelectorAll<HTMLTableElement>(TABLES).forEach(layTable); showTabs() }
    const hit = (n: Node) => { const e = n instanceof Element ? n : n.parentElement; return !!e && (!!e.closest(TABLES) || !!e.querySelector?.(TABLES) || !!e.closest('.ftabs, .follow-tabs') || !!e.querySelector?.('.ftabs, .follow-tabs')) }
    const start = () => { if (obs) return; run(); obs = new MutationObserver(l => { if (!raf && l.some(m => hit(m.target))) raf = requestAnimationFrame(run) }); obs.observe(document.getElementById('main') || document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['aria-pressed', 'aria-current'] }) }
    const stop = () => { obs?.disconnect(); obs = null; if (raf) cancelAnimationFrame(raf); raf = 0; document.querySelectorAll<HTMLTableElement>('table[data-cards]').forEach(tb => { clear(tb); tb.removeAttribute('data-cards') }) }
    const flip = () => { if (mq.matches) start(); else stop() }
    const size = () => { if (obs && !raf) raf = requestAnimationFrame(run) }
    /* a cell that holds only a tick box answers a tap anywhere in it: the box itself is small for a finger */
    const tick = (e: MouseEvent) => { const td = e.target; if (!(td instanceof HTMLTableCellElement) || td.childElementCount !== 1 || (td.textContent || '').trim()) return; const box = td.firstElementChild; if (box instanceof HTMLInputElement && box.type === 'checkbox' && !box.disabled) box.click() }
    flip(); document.addEventListener('click', tick); mq.addEventListener('change', flip); addEventListener('resize', size)
    return () => { document.removeEventListener('click', tick); mq.removeEventListener('change', flip); removeEventListener('resize', size); obs?.disconnect(); if (raf) cancelAnimationFrame(raf) }
  }, [])
}
