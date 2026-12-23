import { useCallback, useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { Icon } from './icons'

/* A page told as a sequence of scenes: one scroll while reading, one scene per screen while presenting.
 * Used by "Introducing the Code" and "Evidence guidelines". A page marks each scene with data-scene and wraps its content in .in-wrap. */
export const clamp = (n: number) => Math.max(0, Math.min(1, n))
export const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const SPEEDS = [0.5, 1, 1.5, 2]
/* on small screens a page may let its pinned scene flow like any other; the scroll then no longer chooses the step */
const held = (pin: HTMLElement) => !!pin.firstElementChild && getComputedStyle(pin.firstElementChild).position === 'sticky'
const topbar = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--topbar')) || 0

export interface StoryOptions {
  scenes: readonly string[]; lang: string
  /** a scene that stays in place while the scroll, or Next, walks through `count` steps */
  pinned?: { scene: string; count: number }
  /** called when a scene comes into view (more than once) */
  onSeen?: (scene: string) => void
}
export interface Story {
  names: readonly string[]; root: RefObject<HTMLDivElement | null>; pin: RefObject<HTMLElement | null>; bar: RefObject<HTMLElement | null>; ctl: RefObject<HTMLDivElement | null>
  present: boolean; cur: number; pi: number; playing: boolean; speed: number; quiet: boolean; progress: number
  enter: () => void; leave: () => void; stop: () => void; step: (d: 1 | -1) => void; goScene: (i: number, smooth?: boolean) => void; pick: (i: number) => void
  setPlaying: (f: (p: boolean) => boolean) => void; setSpeed: (n: number) => void; style: CSSProperties
}

export function useStory({ scenes: names, lang, pinned, onSeen }: StoryOptions): Story {
  const root = useRef<HTMLDivElement>(null); const pin = useRef<HTMLElement>(null); const ctl = useRef<HTMLDivElement>(null); const bar = useRef<HTMLElement>(null)
  const [present, setPresent] = useState(false); const [cur, setCur] = useState(0); const [pi, setPi] = useState(0)
  const [playing, setPlaying] = useState(false); const [speed, setSpeed] = useState(1); const [quiet, setQuiet] = useState(false)
  const fsOn = useRef(false)
  const live = useRef({ cur: 0, pi: 0, present: false }); useEffect(() => { live.current = { cur, pi, present } }, [cur, pi, present])
  const seen = useRef(onSeen); useEffect(() => { seen.current = onSeen })
  const pinName = pinned?.scene ?? ''; const pinCount = pinned?.count ?? 0; const last = names.length - 1

  /* the page runs edge to edge: the shell's page padding steps aside while it is open */
  useEffect(() => { const h = document.documentElement; h.classList.add('intro-on'); return () => { h.classList.remove('intro-on', 'intro-presenting'); h.style.overflow = '' } }, [])

  const scenes = useCallback(() => [...(root.current?.querySelectorAll<HTMLElement>('[data-scene]') ?? [])], [])
  const goScene = useCallback((i: number, smooth = true) => { const list = scenes(); const n = Math.max(0, Math.min(list.length - 1, i)); const el = list[n]; if (!el) return
    if (live.current.present) root.current!.scrollTo({ top: el.offsetTop, behavior: smooth && !reduced() ? 'smooth' : 'auto' })
    else el.scrollIntoView({ behavior: smooth && !reduced() ? 'smooth' : 'auto', block: 'start' }) }, [scenes])

  /* one scroll reader: how far each scene has travelled (--p), which scene is in view, and which step the pinned scene shows */
  useEffect(() => { const el = root.current!; const still = reduced(); let raf = 0
    const run = () => { raf = 0; const vh = window.innerHeight; const top = present ? 0 : topbar()
      scenes().forEach((s, i) => { const r = s.getBoundingClientRect(); if (r.bottom < -vh || r.top > vh * 2) return
        if (!still) s.style.setProperty('--p', clamp((vh - r.top) / (vh + r.height)).toFixed(4))
        if (r.top < vh * .78 && r.bottom > vh * .15) { s.classList.add('is-in'); seen.current?.(s.dataset.scene ?? '') }
        if (r.top <= vh / 2 && r.bottom > vh / 2) setCur(i) })
      if (bar.current) { const full = present ? el.scrollHeight - el.clientHeight : el.offsetHeight - vh + top; const done = present ? el.scrollTop : top - el.getBoundingClientRect().top; bar.current.style.transform = `scaleX(${clamp(full > 0 ? done / full : 0).toFixed(4)})` }
      const p = pin.current; if (p && !present && pinCount && held(p)) { const r = p.getBoundingClientRect(); const total = r.height - (vh - top); if (total > 40 && r.top < vh && r.bottom > 0) setPi(Math.min(pinCount - 1, Math.floor(clamp((top - r.top) / total) * pinCount))) } }
    const on = () => { if (!raf) raf = requestAnimationFrame(run) }
    const target: HTMLElement | Window = present ? el : window
    target.addEventListener('scroll', on, { passive: true }); window.addEventListener('resize', on); run()
    return () => { target.removeEventListener('scroll', on); window.removeEventListener('resize', on); cancelAnimationFrame(raf) } }, [present, scenes, pinCount])
  /* printing shows every scene in its final state */
  useEffect(() => { const f = () => root.current?.querySelectorAll('[data-scene]').forEach(s => s.classList.add('is-in')); window.addEventListener('beforeprint', f); return () => window.removeEventListener('beforeprint', f) }, [])

  /* presenter: one scene per screen. Next walks through the pinned scene's steps before it leaves that scene. */
  const step = useCallback((d: 1 | -1) => { const { cur: c, pi: p } = live.current
    if (names[c] === pinName) { const n = p + d; if (n >= 0 && n < pinCount) { setPi(n); return } }
    if (c + d < 0 || c + d > last) { setPlaying(false); return }
    goScene(c + d) }, [goScene, names, pinName, pinCount, last])
  const enter = useCallback(() => { setPresent(true); setPlaying(false); root.current?.requestFullscreen?.().catch(() => { /* full screen is optional: the overlay works without it */ }) }, [])
  const leave = useCallback(() => { setPresent(false); setPlaying(false); if (document.fullscreenElement) document.exitFullscreen?.().catch(() => { /* already left */ }) }, [])
  const stop = useCallback(() => { setPlaying(false); setPi(0); root.current?.querySelectorAll('.is-in').forEach(s => s.classList.remove('is-in')); goScene(0, false) }, [goScene])
  /* a step of the pinned scene chosen by hand: the scroll moves to where that step lives */
  const pick = useCallback((i: number) => { setPi(i); const p = pin.current; if (!p || live.current.present || !held(p)) return
    const top = topbar(); const total = p.offsetHeight - (window.innerHeight - top)
    if (total > 40) window.scrollTo({ top: window.scrollY + p.getBoundingClientRect().top - top + total * (i + .5) / pinCount, behavior: 'auto' }) }, [pinCount])

  /* while presenting, a scene that is taller than the screen is scaled down until it fits above the control bar (a scene marked data-free scrolls instead) */
  useEffect(() => { const el = root.current!; const wraps = [...el.querySelectorAll<HTMLElement>('.in-scene:not([data-free]) > .in-wrap')]
    const clear = () => wraps.forEach(w => w.style.removeProperty('zoom')); if (!present) { clear(); return }
    const fit = () => { clear(); const vh = el.clientHeight
      wraps.forEach(w => { const cs = getComputedStyle(w.parentElement!); const room = vh - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom); let z = 1
        for (let n = 0; n < 4; n++) { const h = w.getBoundingClientRect().height; if (h <= room + 1) break; z = Math.max(.5, z * room / h * .99); w.style.setProperty('zoom', z.toFixed(3)) } })
      const at = scenes()[live.current.cur]; if (at) el.scrollTo({ top: at.offsetTop, behavior: 'auto' }) }
    fit(); window.addEventListener('resize', fit); return () => { window.removeEventListener('resize', fit); clear() } }, [present, lang, scenes])
  useEffect(() => { const h = document.documentElement; h.classList.toggle('intro-presenting', present); h.style.overflow = present ? 'hidden' : ''
    const at = live.current.cur; const el = scenes()[at]; if (!el) return
    /* leaving full screen puts the window back where it was before, so the place is set again once that has happened */
    const place = () => { if (present) { root.current!.scrollTo({ top: el.offsetTop, behavior: 'auto' }); root.current!.focus({ preventScroll: true }) } else if (at > 0) el.scrollIntoView({ behavior: 'auto', block: 'start' }) }
    const id = requestAnimationFrame(place); const later = present ? 0 : window.setTimeout(place, 450); if (!present) document.addEventListener('fullscreenchange', place, { once: true })
    return () => { cancelAnimationFrame(id); clearTimeout(later); document.removeEventListener('fullscreenchange', place) } }, [present, scenes])
  useEffect(() => { if (!present) return
    const key = (e: KeyboardEvent) => { const el = e.target as HTMLElement; const field = /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName); const button = el.tagName === 'BUTTON' || el.tagName === 'A'
      if (e.key === 'Escape') { e.preventDefault(); leave(); return } if (field || e.ctrlKey || e.metaKey || e.altKey) return
      const rtl = document.documentElement.dir === 'rtl'
      if (e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !button) || e.key === (rtl ? 'ArrowLeft' : 'ArrowRight')) { e.preventDefault(); step(1) }
      else if (e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === (rtl ? 'ArrowRight' : 'ArrowLeft')) { e.preventDefault(); step(-1) }
      else if (e.key === 'Home') { e.preventDefault(); setPi(0); goScene(0) } else if (e.key === 'End') { e.preventDefault(); goScene(last) } }
    const fs = () => { if (!document.fullscreenElement && live.current.present && fsOn.current) leave(); fsOn.current = !!document.fullscreenElement }
    window.addEventListener('keydown', key); document.addEventListener('fullscreenchange', fs)
    return () => { window.removeEventListener('keydown', key); document.removeEventListener('fullscreenchange', fs) } }, [present, step, goScene, leave, last])
  /* play: hold each scene (each step, in the pinned scene), then move on; the speed chips shorten or stretch the hold and the reveals */
  useEffect(() => { if (!present || !playing) return; const pinnedNow = names[cur] === pinName; const hold = (pinnedNow ? 5000 : 9000) / speed
    const id = setTimeout(() => { if (cur >= last && !pinnedNow) setPlaying(false); else step(1) }, hold); return () => clearTimeout(id) }, [present, playing, cur, pi, speed, step, names, pinName, last])
  /* the control bar steps back after four quiet seconds and returns on any movement */
  useEffect(() => { if (!present) return; let id = 0
    const wake = () => { setQuiet(false); clearTimeout(id); id = window.setTimeout(() => { if (!ctl.current?.contains(document.activeElement)) setQuiet(true) }, 4000) }
    const evs = ['mousemove', 'touchstart', 'keydown', 'focusin'] as const; evs.forEach(e => window.addEventListener(e, wake, { passive: true })); wake()
    return () => { clearTimeout(id); evs.forEach(e => window.removeEventListener(e, wake)) } }, [present])

  const progress = last > 0 ? (cur + (names[cur] === pinName && pinCount ? pi / pinCount : 0)) / last : 0
  return { names, root, pin, bar, ctl, present, cur, pi, playing, speed, quiet, progress, enter, leave, stop, step, goScene, pick, setPlaying, setSpeed, style: { '--in-spd': speed } as CSSProperties }
}

/** The reading progress line, the chapter dots while reading, and the control bar while presenting. */
export function StoryChrome({ s, title, L }: { s: Story; title: (i: number) => string; L: (ar: string, en: string) => string }) {
  return <>
    <div className="in-progress no-print" aria-hidden="true"><i ref={s.bar} /></div>
    {!s.present && <nav className="in-dots no-print" aria-label={L('مشاهد الصفحة', 'Scenes of this page')}>{s.names.map((n, i) => <button key={n} type="button" aria-label={title(i)} title={title(i)} aria-current={i === s.cur ? 'true' : undefined} onClick={() => s.goScene(i)} />)}</nav>}
    {s.present && <div ref={s.ctl} className={`in-ctl no-print${s.quiet ? ' quiet' : ''}`} role="toolbar" aria-label={L('التحكم في العرض', 'Presentation controls')}>
      <div className="in-ctl-bar" aria-hidden="true"><i style={{ width: `${s.progress * 100}%` }} /></div>
      <p className="in-ctl-l" aria-live="polite"><span className="num">{s.cur + 1} / {s.names.length}</span><b>{title(s.cur)}</b></p>
      <div className="in-ctl-b">
        <button type="button" onClick={() => s.step(-1)} aria-label={L('السابق', 'Previous')} title={L('السابق', 'Previous')}><svg viewBox="0 0 24 24" className="ico-mirror" aria-hidden="true"><path d="M6 5h2v14H6zm12 0v14L9 12z" fill="currentColor" /></svg></button>
        <button type="button" onClick={s.stop} aria-label={L('إيقاف والعودة إلى البداية', 'Stop and return to the start')} title={L('إيقاف', 'Stop')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10v10H7z" fill="currentColor" /></svg></button>
        <button type="button" className="main" onClick={() => s.setPlaying(p => !p)} aria-pressed={s.playing} aria-label={s.playing ? L('إيقاف مؤقت', 'Pause') : L('تشغيل تلقائي', 'Play automatically')} title={s.playing ? L('إيقاف مؤقت', 'Pause') : L('تشغيل', 'Play')}><svg viewBox="0 0 24 24" aria-hidden="true">{s.playing ? <path d="M7 5h4v14H7zm6 0h4v14h-4z" fill="currentColor" /> : <path d="M8 5v14l11-7z" fill="currentColor" />}</svg></button>
        <button type="button" onClick={() => s.step(1)} aria-label={L('التالي', 'Next')} title={L('التالي', 'Next')}><svg viewBox="0 0 24 24" className="ico-mirror" aria-hidden="true"><path d="M16 5h2v14h-2zM6 5l9 7-9 7z" fill="currentColor" /></svg></button>
        <div className="in-ctl-s" role="group" aria-label={L('السرعة', 'Speed')}>{SPEEDS.map(v => <button key={v} type="button" aria-pressed={s.speed === v} className={s.speed === v ? 'on' : ''} onClick={() => s.setSpeed(v)}><span className="num">{v}×</span></button>)}</div>
        <button type="button" onClick={s.leave} aria-label={L('إنهاء العرض', 'Leave the presentation')} title={L('إنهاء العرض (Esc)', 'Leave (Esc)')}><Icon name="x" /></button>
      </div>
    </div>}
  </>
}
