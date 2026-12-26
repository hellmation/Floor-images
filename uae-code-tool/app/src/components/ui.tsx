import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useState, type ReactNode, useRef, useMemo } from 'react'
import { createPortal } from 'react-dom'
import type { WorkState, AnswerStatus, Impact } from '../types'
import { useApp } from '../store/state'
import { Icon, type IconName } from './icons'
import lockupLight from '../assets/brand/fta-lockup-light.png'
import lockupDark from '../assets/brand/fta-lockup-dark.png'


/** Eased 0→1 progress over `ms` after mount (or when `key` changes); 1 immediately under reduced motion. */
export function useProgress(ms = 900, key: unknown = 0): number {
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const [k, setK] = useState(reduced ? 1 : 0)
  useEffect(() => { if (reduced) { setK(1); return } let raf = 0; const t0 = performance.now(); const step = (now: number) => { const x = Math.min(1, (now - t0) / ms); setK(1 - Math.pow(1 - x, 3)); if (x < 1) raf = requestAnimationFrame(step) }; raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf) }, [ms, key, reduced])
  return k
}
/** Counts a number up from 0 on mount and whenever the target changes. */
export function useCountUp(target: number, ms = 900): number { const k = useProgress(ms, target); return target * k }
/** A KPI value that counts up; keeps any suffix (e.g. %). */
export function CountUp({ value, decimals = 0, suffix = '' }: { value: number; decimals?: number; suffix?: string }) { const v = useCountUp(value); return <>{decimals ? v.toFixed(decimals) : Math.round(v).toLocaleString('en')}{suffix}</> }
/** Report header shown only when printing: logo, title, cycle and date. */
export function PrintHeader({ title, sub }: { title: ReactNode; sub?: ReactNode }) {
  const { lang, t, snap } = useApp(); const date = new Date().toLocaleDateString(lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { dateStyle: 'long' })
  const entity = snap ? (lang === 'ar' ? snap.config.entity.name_ar : snap.config.entity.name_en) : ''
  void lockupDark
  return <><div className="print-head"><div><div className="pt">{title}</div>{sub && <div className="text-sm text-muted">{sub}</div>}<div className="text-xs text-muted">{entity} · {t('appName')} · {date}</div></div><img src={lockupLight} alt="" /></div>
    <div className="print-foot"><span>{entity} · {t('appName')}</span><span>{title} · {date}</span></div></>
}

export function Pill({ kind, children, dot }: { kind: 'ok' | 'warn' | 'bad' | 'info' | 'flag' | 'muted' | 'accent'; children: ReactNode; dot?: boolean }) {
  return <span className={`pill pill-${kind}`}>{dot && <i className="dot" />}{children}</span>
}
export const stateKind: Record<WorkState, 'ok' | 'warn' | 'bad' | 'info' | 'muted'> = { none: 'muted', draft: 'warn', submitted: 'info', returned: 'bad', approved: 'ok' }
export function StatePill({ state }: { state: WorkState }) {
  const { t } = useApp()
  const label: Record<WorkState, string> = { none: t('notStarted'), draft: t('draft'), submitted: t('submitted'), returned: t('returned'), approved: t('approved') }
  return <Pill kind={stateKind[state]} dot>{label[state]}</Pill>
}
export function StatusPill({ status }: { status: AnswerStatus | null }) {
  const { t } = useApp()
  if (!status) return <Pill kind="muted">{t('unanswered')}</Pill>
  const map: Record<AnswerStatus, ['ok' | 'warn' | 'bad' | 'muted', string]> = { yes: ['ok', t('yes')], partial: ['warn', t('partial')], no: ['bad', t('no')], na: ['muted', t('na')] }
  const [k, l] = map[status]; return <Pill kind={k} dot>{l}</Pill>
}
export function ImpactPill({ impact, short }: { impact: Impact | 'none' | null; short?: boolean }) {
  const { t } = useApp()
  const map = { high: ['bad', t('high')], medium: ['warn', t('medium')], low: ['ok', t('low')], none: ['flag', t('notSpecified')] } as const
  const [k, l] = map[impact || 'none']; return <Pill kind={k}>{short ? l : `${t('impact')}: ${l}`}</Pill>
}
export function Bar({ value, max, tone, thin, label }: { value: number; max: number; tone?: 'ok' | 'bad' | 'warn'; thin?: boolean; label?: string }) {
  const pct = max ? Math.round((value / max) * 100) : 0
  return <div className={`bar ${thin ? 'thin' : ''}`} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label || `${value}/${max}`}><i className={tone || ''} style={{ width: pct + '%' }} /></div>
}
export function Stat({ label, value, sub, icon, tone }: { label: ReactNode; value: ReactNode; sub?: ReactNode; icon?: IconName; tone?: 'ok' | 'warn' | 'bad' | 'accent' | 'info' }) {
  return <div className="card pad flex items-start gap-3 fade-up">
    {icon && <span className={`inline-grid place-items-center w-10 h-10 rounded-lg shrink-0 ${tone ? `bg-${tone}-soft text-${tone}-ink` : 'bg-surface-2 text-fg-2'}`}><Icon name={icon} /></span>}
    <div className="min-w-0 flex-1"><div className="label !mb-0">{label}</div><div className={`kpi-value num leading-tight ${tone ? `text-${tone}-ink` : ''}`}>{typeof value === 'number' ? <CountUp value={value} /> : typeof value === 'string' && /^\d+(\.\d+)?%$/.test(value) ? <CountUp value={parseFloat(value)} decimals={value.includes('.') ? 1 : 0} suffix="%" /> : value}</div>{sub && <div className="text-sm text-muted mt-0.5 leading-snug">{sub}</div>}</div>
  </div>
}
/** Re-reads the shared folder so numbers saved by other people appear. Shows when the data was last read. */
export function RefreshButton({ compact }: { compact?: boolean }) {
  const { t, lang, refresh, lastSync } = useApp(); const toast = useToast(); const [busy, setBusy] = useState(false)
  const run = async () => { if (busy) return; if (window.__leaveGuard && !window.__leaveGuard()) return; setBusy(true); try { await refresh(); toast(t('refreshed'), 'ok') } catch { toast(t('storageError'), 'bad') } finally { setBusy(false) } }
  const time = lastSync ? new Date(lastSync).toLocaleTimeString(lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { hour: '2-digit', minute: '2-digit' }) : ''
  return <button type="button" className={`btn no-print ${compact ? 'btn-ghost btn-icon 2xl:!w-auto 2xl:!px-2' : 'btn-sm'}`} onClick={run} disabled={busy} title={`${t('refreshHint')}${time ? ` · ${t('lastSync')}: ${time}` : ''}`} aria-label={compact ? `${t('refreshData')}${time ? ' ' + time : ''}` : undefined}>
    <Icon name="refresh" className={busy ? 'animate-spin' : ''} />{!compact && <span>{t('refreshData')}</span>}{time && <span className={`num text-xs text-muted ${compact ? 'hidden 2xl:inline' : ''}`}>{time}</span>}</button>
}
/** Red asterisk for a mandatory field (announced to screen readers as "required"). */
export function Req() { const { t } = useApp(); return <><span className="req-star" aria-hidden="true">*</span><span className="sr-only"> ({t('mandatory')})</span></> }
/** Muted "(optional)" tag for a field that may be left empty. */
export function Opt({ text }: { text?: string }) { const { t } = useApp(); return <span className="opt-tag">({text || t('optional')})</span> }
/** Name of the selected cycle beside a page's label, once there is more than one cycle. */
export function CycleName() { const { lang, snap, cycleId } = useApp(); const cs = snap?.config.cycles || []; const c = cs.find(x => x.id === cycleId); return cs.length > 1 && c ? <span className="cy-name"> · {lang === 'ar' ? c.name : c.name_en || c.name}</span> : null }
export function PageHeader({ title, sub, eyebrow, actions, children, cycle }: { /** the page's figures belong to the selected cycle: name it */ cycle?: boolean; title: ReactNode; sub?: ReactNode; eyebrow?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  return <div className="page-head"><div className="min-w-0">{eyebrow && <div className="eyebrow">{eyebrow}{cycle && <CycleName />}</div>}<h1 className="page-title">{title}</h1>{sub && <p className="page-sub">{sub}</p>}{children}</div>{actions && <div className="flex flex-wrap gap-2 items-center">{actions}</div>}</div>
}
export function Empty({ icon = 'sparkle', title, children }: { icon?: IconName; title?: ReactNode; children?: ReactNode }) {
  const { t } = useApp()
  return <div className="card p-10 text-center flex flex-col items-center gap-2"><span className="empty-art"><svg viewBox="0 0 132 92" aria-hidden="true" focusable="false"><rect x="30" y="18" width="72" height="56" rx="9" className="ea-back" transform="rotate(-6 66 46)" /><rect x="28" y="16" width="76" height="58" rx="9" className="ea-sheet" /><path d="M42 34h30M42 46h48M42 58h36" className="ea-line" /><path d="M14 30v8m-4-4h8M116 60v8m-4-4h8" className="ea-spark" /><circle cx="20" cy="66" r="2.5" className="ea-dot" /><circle cx="112" cy="24" r="2.5" className="ea-dot" /></svg><span className="ea-badge"><Icon name={icon} style={{ width: 20, height: 20 }} /></span></span><div className="font-semibold">{title || t('noItems')}</div>{children && <div className="text-muted text-sm max-w-md">{children}</div>}</div>
}
export function Avatar({ name, photo, size }: { name: string; photo?: string | null; size?: 'lg' | 'xl' }) {
  const parts = name.trim().split(/\s+/); const ini = (parts[0]?.[0] || '') + (parts[1]?.[0] || '')
  if (photo) return <img src={photo} alt="" className={`avatar ${size || ''}`} style={{ objectFit: 'cover' }} />
  return <span className={`avatar ${size || ''}`} aria-hidden="true">{ini}</span>
}
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
/** Accessible dialog: Escape closes, Tab is trapped inside, focus moves in on open and back to the opener on close. */
/** A small (i) mark that explains how the figure beside it is calculated. Opens on hover or keyboard focus; a click or tap pins it
 *  open until the next click, Escape, or scroll. The explanation is rendered on the page body so no card can clip it. */
/** `children` may be a function: it is then called only while the note is open, so a note that works its figures out from the data costs nothing until asked.
 *  With `label`, the figure itself is the trigger (shown with a dotted underline) instead of the (i) icon. */
export function InfoTip({ title, children, className = '', label, hint }: { title: ReactNode; children: ReactNode | (() => ReactNode); className?: string; label?: ReactNode; /** what the mark explains, when it is not a calculation */ hint?: string }) {
  const { t } = useApp(); const ref = useRef<HTMLButtonElement>(null); const id = useMemo(() => 'tip-' + Math.random().toString(36).slice(2, 8), [])
  const [open, setOpen] = useState(false); const [pin, setPin] = useState(false); const [pos, setPos] = useState<{ x: number; w: number; top?: number; bottom?: number; max: number; fit?: boolean } | null>(null)
  const at = useRef(0)   // when it opened: moving focus to the mark can scroll the page a moment later, and that scroll must not close it
  const show = () => { const r = ref.current?.getBoundingClientRect(); if (!r) return; at.current = Date.now()
    const w = Math.min(430, window.innerWidth - 16); const x = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8)
    const below = window.innerHeight - r.bottom, above = r.top   // open towards the side with more room, and never taller than that room
    setPos(Math.max(above, below) < 420 ? { x, w, top: 8, max: window.innerHeight - 16 } : above > below ? { x, w, bottom: window.innerHeight - r.top + 8, max: above - 16 } : { x, w, top: r.bottom + 8, max: below - 16 }); setOpen(true) }
  const hide = () => { setOpen(false); setPin(false) }
  /* a note taller than the room beside its mark is moved to the middle of the window, where it has the full height */
  const pop = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { const el = pop.current; if (!open || !pos || pos.fit || !el || el.scrollHeight <= el.clientHeight + 1) return
    const hgt = Math.min(el.scrollHeight + 2, window.innerHeight - 16); setPos({ x: pos.x, w: pos.w, top: Math.max(8, Math.round((window.innerHeight - hgt) / 2)), max: window.innerHeight - 16, fit: true }) }, [open, pos])
  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') hide() }
    const away = (e: Event) => { if (!ref.current?.contains(e.target as Node) && !pop.current?.contains(e.target as Node)) hide() }
    document.addEventListener('keydown', key); document.addEventListener('pointerdown', away); const scrolled = (e: Event) => { if (Date.now() - at.current > 400 && !(e.target instanceof Node && pop.current?.contains(e.target))) hide() }
    window.addEventListener('scroll', scrolled, true); window.addEventListener('resize', hide)
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('pointerdown', away); window.removeEventListener('scroll', scrolled, true); window.removeEventListener('resize', hide) }
  }, [open])
  return <><button ref={ref} type="button" className={`${label !== undefined ? 'info-val' : 'info-tip'} ${className}`} aria-label={label !== undefined ? undefined : hint ?? t('howCalc')} title={label !== undefined ? t('howCalc') : undefined} aria-expanded={open} aria-describedby={open ? id : undefined}
    onMouseEnter={show} onMouseLeave={() => { if (!pin) setOpen(false) }} onFocus={show} onBlur={() => { if (!pin) setOpen(false) }}
    onClick={e => { e.preventDefault(); e.stopPropagation(); if (pin) hide(); else { show(); setPin(true) } }}>{label !== undefined ? label : <Icon name="info" />}</button>
    {open && pos && createPortal(<div ref={pop} id={id} role="tooltip" className={`info-pop ${pin ? 'is-pin' : ''}`} style={{ left: pos.x, width: pos.w, top: pos.top, bottom: pos.bottom, maxHeight: pos.max }}><div className="info-pop-t">{title}</div>{typeof children === 'function' ? children() : children}</div>, document.body)}</>
}

export function Modal({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode }) {
  const { t } = useApp(); const ref = useRef<HTMLDivElement>(null); const id = useMemo(() => 'dlg-' + Math.random().toString(36).slice(2, 8), [])
  /* The set-up below must run once per opening, not on every redraw: pages pass a new onClose each time they draw, and
     re-running it moved the focus to the Close button after every typed character. So the latest onClose is kept in a ref. */
  const closeRef = useRef(onClose); useEffect(() => { closeRef.current = onClose })
  useEffect(() => {
    if (!open) return
    const opener = document.activeElement as HTMLElement | null
    // first control of the body (a name box, a comment box); a body with none leaves the focus on Close
    const first = ref.current?.querySelector('.modal-body')?.querySelector<HTMLElement>(FOCUSABLE) || ref.current?.querySelector<HTMLElement>(FOCUSABLE); first?.focus()
    const f = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); closeRef.current(); return }
      if (e.key !== 'Tab' || !ref.current) return
      const els = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)]; if (!els.length) return
      const a = els[0], z = els[els.length - 1]
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() }
    }
    addEventListener('keydown', f, true); return () => { removeEventListener('keydown', f, true); opener?.focus?.() }
  }, [open])
  if (!open) return null
  // rendered at the top of the page, so a dialog opened from inside a card is never clipped or painted over by its neighbours
  return createPortal(<><div className="backdrop" onClick={onClose} /><div ref={ref} className="modal" role="dialog" aria-modal="true" aria-labelledby={id}><div className="px-5 py-4 border-b border-line font-semibold text-lg flex items-center justify-between"><h2 id={id} className="m-0 text-lg font-semibold">{title}</h2><button className="btn btn-ghost btn-icon" onClick={onClose} aria-label={t('close')}><Icon name="x" /></button></div><div className="px-5 py-4 modal-body">{children}</div>{footer && <div className="px-5 py-3 border-t border-line bg-surface-2 flex flex-wrap gap-2 justify-end">{footer}</div>}</div></>, document.body)
}
/* toasts */
interface Toast { id: number; text: string; kind?: 'ok' | 'bad' }
const ToastCtx = createContext<(text: string, kind?: 'ok' | 'bad') => void>(() => {})
export const useToast = () => useContext(ToastCtx)
export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([])
  const push = useCallback((text: string, kind?: 'ok' | 'bad') => { const id = Date.now() + Math.random(); setList(l => [...l, { id, text, kind }]); setTimeout(() => setList(l => l.filter(x => x.id !== id)), kind === 'bad' ? 7000 : 3200) }, [])
  return <ToastCtx.Provider value={push}>{children}<div className="toast-wrap" aria-live="polite">{list.map(x => <div key={x.id} className={`toast ${x.kind || ''}`} role={x.kind === 'bad' ? 'alert' : undefined}><Icon name={x.kind === 'bad' ? 'alert' : 'checkCircle'} />{x.text}</div>)}</div></ToastCtx.Provider>
}
export const fmtDate = (iso?: string | null, lang: 'ar' | 'en' = (document.documentElement.lang as 'ar' | 'en') || 'ar') => iso ? new Date(iso).toLocaleString(lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : ''
export const fmtDay = (iso?: string | null, lang: 'ar' | 'en' = (document.documentElement.lang as 'ar' | 'en') || 'ar') => iso ? new Date(iso).toLocaleDateString(lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { dateStyle: 'medium' }) : ''
export const fmtPct = (v: number | null | undefined) => v === null || v === undefined ? '—' : (v > 0 && v < 1 ? v.toFixed(1) : String(Math.round(v))) + '%'
/** Human message for a storage error; the raw text goes to the console. */
export function errMsg(e: unknown, t: (k: 'errNotAllowed' | 'errNotFound' | 'saveFailed') => string): string { const n = (e as DOMException)?.name; console.error(e); if (n === 'NotAllowedError' || n === 'SecurityError') return t('errNotAllowed'); if (n === 'NotFoundError') return t('errNotFound'); const m = (e as Error)?.message; return m && !/^[A-Za-z]+Error/.test(m) && m !== 'conflict' ? m : t('saveFailed') }
export const ringTone = (v: number | null): 'accent' | 'ok' | 'warn' | 'bad' => v === null ? 'accent' : v >= 80 ? 'ok' : v >= 50 ? 'warn' : 'bad'
export const tone = (v: number | null) => v === null ? 'muted' as const : v >= 80 ? 'ok' as const : v >= 50 ? 'warn' as const : 'bad' as const
