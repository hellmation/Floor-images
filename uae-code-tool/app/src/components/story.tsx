import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { Icon } from './icons'

/* A page told as a sequence of scenes: one scroll while reading, one slide at a time while presenting.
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
  /** bring an element into view: scrolls while reading, opens its slide first while presenting */
  reveal: (el: HTMLElement | null, block: ScrollLogicalPosition) => void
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
  /* while presenting the slide changes in place, with no scrolling: the audience never sees two halves, and quick presses are all counted */
  const goScene = useCallback((i: number, smooth = true) => { const list = scenes(); const n = Math.max(0, Math.min(list.length - 1, i)); const el = list[n]; if (!el) return
    if (live.current.present) { live.current.cur = n; setCur(n) }
    else el.scrollIntoView({ behavior: smooth && !reduced() ? 'smooth' : 'auto', block: 'start' }) }, [scenes])
  const setStep = useCallback((n: number) => { live.current.pi = n; setPi(n) }, [])
  const reveal = useCallback((el: HTMLElement | null, block: ScrollLogicalPosition) => { if (!el) return; const at = scenes().findIndex(s => s.contains(el))
    if (live.current.present && at >= 0) { goScene(at); window.setTimeout(() => el.scrollIntoView({ block }), 60) } else el.scrollIntoView({ block }) }, [goScene, scenes])

  /* reading: one scroll reader works out how far each scene has travelled (--p), which scene is in view, and which step the pinned scene shows */
  useEffect(() => { if (present) return; const el = root.current!; const still = reduced(); let raf = 0
    const run = () => { raf = 0; const vh = window.innerHeight; const top = topbar()
      scenes().forEach((s, i) => { const r = s.getBoundingClientRect(); if (r.bottom < -vh || r.top > vh * 2) return
        if (!still) s.style.setProperty('--p', clamp((vh - r.top) / (vh + r.height)).toFixed(4))
        if (r.top < vh * .78 && r.bottom > vh * .15) { s.classList.add('is-in'); seen.current?.(s.dataset.scene ?? '') }
        if (r.top <= vh / 2 && r.bottom > vh / 2) setCur(i) })
      if (bar.current) { const full = el.offsetHeight - vh + top; const done = top - el.getBoundingClientRect().top; bar.current.style.transform = `scaleX(${clamp(full > 0 ? done / full : 0).toFixed(4)})` }
      const p = pin.current; if (p && pinCount && held(p)) { const r = p.getBoundingClientRect(); const total = r.height - (vh - top); if (total > 40 && r.top < vh && r.bottom > 0) setPi(Math.min(pinCount - 1, Math.floor(clamp((top - r.top) / total) * pinCount))) } }
    const on = () => { if (!raf) raf = requestAnimationFrame(run) }
    window.addEventListener('scroll', on, { passive: true }); window.addEventListener('resize', on); run()
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on); cancelAnimationFrame(raf) } }, [present, scenes, pinCount])
  /* printing shows every scene in its final state */
  useEffect(() => { const f = () => root.current?.querySelectorAll('[data-scene]').forEach(s => s.classList.add('is-in')); window.addEventListener('beforeprint', f); return () => window.removeEventListener('beforeprint', f) }, [])

  /* Next walks through the pinned scene's steps before it leaves that scene. */
  const step = useCallback((d: 1 | -1) => { const { cur: c, pi: p } = live.current
    if (names[c] === pinName) { const n = p + d; if (n >= 0 && n < pinCount) { setStep(n); return } }
    if (c + d < 0 || c + d > last) { setPlaying(false); return }
    if (names[c + d] === pinName) setStep(d > 0 ? 0 : pinCount - 1)
    goScene(c + d) }, [goScene, setStep, names, pinName, pinCount, last])
  const enter = useCallback(() => { setPresent(true); setPlaying(false); root.current?.requestFullscreen?.().catch(() => { /* full screen is optional: the overlay works without it */ }) }, [])
  const leave = useCallback(() => { setPresent(false); setPlaying(false); if (document.fullscreenElement) document.exitFullscreen?.().catch(() => { /* already left */ }) }, [])
  const stop = useCallback(() => { setPlaying(false); setStep(0); root.current?.querySelectorAll('.is-in:not(.is-now)').forEach(s => s.classList.remove('is-in')); goScene(0, false) }, [goScene, setStep])
  /* a step of the pinned scene chosen by hand: the scroll moves to where that step lives */
  const pick = useCallback((i: number) => { setStep(i); const p = pin.current; if (!p || live.current.present || !held(p)) return
    const top = topbar(); const total = p.offsetHeight - (window.innerHeight - top)
    if (total > 40) window.scrollTo({ top: window.scrollY + p.getBoundingClientRect().top - top + total * (i + .5) / pinCount, behavior: 'auto' }) }, [pinCount, setStep])

  /* show the slide: the one before it stays underneath while the new one fades in, and all the others are out of the page and cost nothing */
  useLayoutEffect(() => { const list = scenes(); if (!present) { list.forEach(s => s.classList.remove('is-now', 'was-now')); return }
    const now = list[cur]; const was = list.find(s => s.classList.contains('is-now') && s !== now); if (!now) return
    list.forEach(s => { s.classList.toggle('is-now', s === now); s.classList.toggle('was-now', s === was) })
    now.style.setProperty('--p', '.5'); now.scrollTop = 0; seen.current?.(now.dataset.scene ?? '')
    const ready = (s?: HTMLElement) => s?.querySelectorAll('img').forEach(i => { i.loading = 'eager'; i.decode?.().catch(() => { /* it draws when it can */ }) })
    ready(now); ready(list[cur + 1]); ready(list[cur - 1])
    void now.offsetHeight; const a = window.setTimeout(() => now.classList.add('is-in'), 20); const b = window.setTimeout(() => was?.classList.remove('was-now'), 420)
    return () => { clearTimeout(a); clearTimeout(b); now.classList.add('is-in'); was?.classList.remove('was-now') } }, [present, cur, scenes])
  /* the slide is scaled down until it fits above the control bar. If it would become too small to read it scrolls inside the slide instead, as a scene marked data-free always does. */
  const size = useRef({ at: '', z: 1 })   // steps of one pinned slide share a size, so its heading does not jump from step to step
  useLayoutEffect(() => { const el = root.current!; const list = scenes(); const boxOf = (s: HTMLElement) => s.querySelector<HTMLElement>(':scope > .in-wrap, :scope > .in-stage')
    const clear = (s: HTMLElement) => { s.classList.remove('is-tall'); const b = boxOf(s); if (b) ['zoom', '--z', 'height'].forEach(k => b.style.removeProperty(k)) }
    if (!present) { list.forEach(clear); size.current.at = ''; return }
    const now = list[cur]; const box = now && boxOf(now); if (!box) return; const stage = box.classList.contains('in-stage'); const free = now.hasAttribute('data-free')
    const fit = () => { const top = now.scrollTop; clear(now); const bar = ctl.current; const vh = el.clientHeight; if (bar) el.style.setProperty('--ctl', `${vh - bar.offsetTop + 14}px`); if (free) return
      const least = el.clientWidth < 900 ? .8 : .6; const at = [cur, lang, el.clientWidth, vh].join(); let z = stage && size.current.at === at ? size.current.z : 1; let fits = false
      const cs = getComputedStyle(now); const room = stage ? vh : vh - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)
      const put = () => { box.style.setProperty('zoom', z.toFixed(3)); box.style.setProperty('--z', z.toFixed(3)) }
      if (stage) box.classList.add('in-measure'); if (z < 1) put()
      for (let n = 0; n < 8; n++) { const h = box.getBoundingClientRect().height; if (h <= room + 1) { fits = true; break } if (z <= least) break; z = Math.max(least, z * Math.min(.98, room / h)); put() }
      if (stage) { box.classList.remove('in-measure'); if (fits) box.style.height = `${vh / z}px` }
      size.current = { at, z }; now.classList.toggle('is-tall', !fits); now.scrollTop = top }
    fit(); window.addEventListener('resize', fit)
    /* a slide can grow while it is open, such as when a quiz question is answered */
    let raf = 0; const again = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; fit() }) }
    const watch = new MutationObserver(again); if (!free && !stage) watch.observe(box, { childList: true, subtree: true }); const bar = new ResizeObserver(again); if (ctl.current) bar.observe(ctl.current)
    return () => { window.removeEventListener('resize', fit); watch.disconnect(); bar.disconnect(); cancelAnimationFrame(raf) } }, [present, cur, pi, lang, scenes])
  useEffect(() => { const h = document.documentElement; h.classList.toggle('intro-presenting', present); h.style.overflow = present ? 'hidden' : ''
    const at = live.current.cur; const el = scenes()[at]; if (!el) return
    /* leaving full screen puts the window back where it was before, so the place is set again once that has happened */
    const place = () => { if (present) root.current!.focus({ preventScroll: true }); else if (at > 0) el.scrollIntoView({ behavior: 'auto', block: 'start' }) }
    const id = requestAnimationFrame(place); const later = present ? 0 : window.setTimeout(place, 450); if (!present) document.addEventListener('fullscreenchange', place, { once: true })
    return () => { cancelAnimationFrame(id); clearTimeout(later); document.removeEventListener('fullscreenchange', place) } }, [present, scenes])
  useEffect(() => { if (!present) return
    const key = (e: KeyboardEvent) => { const el = e.target as HTMLElement; const field = /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName); const button = el.tagName === 'BUTTON' || el.tagName === 'A'
      if (e.key === 'Escape') { e.preventDefault(); leave(); return } if (field || e.ctrlKey || e.metaKey || e.altKey) return
      const rtl = document.documentElement.dir === 'rtl'
      if (e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !button) || e.key === (rtl ? 'ArrowLeft' : 'ArrowRight')) { e.preventDefault(); step(1) }
      else if (e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === (rtl ? 'ArrowRight' : 'ArrowLeft')) { e.preventDefault(); step(-1) }
      else if (e.key === 'Home') { e.preventDefault(); setStep(0); goScene(0) } else if (e.key === 'End') { e.preventDefault(); goScene(last) } }
    const fs = () => { if (!document.fullscreenElement && live.current.present && fsOn.current) leave(); fsOn.current = !!document.fullscreenElement }
    window.addEventListener('keydown', key); document.addEventListener('fullscreenchange', fs)
    return () => { window.removeEventListener('keydown', key); document.removeEventListener('fullscreenchange', fs) } }, [present, step, goScene, setStep, leave, last])
  /* the mouse wheel, a touchpad and a swipe turn the slide too: one turn, one slide. A slide that scrolls inside itself does that first. */
  useEffect(() => { if (!present) return; const el = root.current!; let sum = 0, last = 0, held = 0
    const roomIn = (d: number) => { const s = scenes()[live.current.cur]; if (!s || s.scrollHeight <= s.clientHeight + 2 || !/auto|scroll/.test(getComputedStyle(s).overflowY)) return false; return d > 0 ? s.scrollTop < s.scrollHeight - s.clientHeight - 2 : s.scrollTop > 2 }
    const wheel = (e: WheelEvent) => { if (e.ctrlKey) return; const now = performance.now(); const d = e.deltaY * (e.deltaMode === 1 ? 33 : 1) || 0; const fresh = now - last > 160; last = now; if (fresh) sum = 0
      if (roomIn(d)) { held = now + 350; return } if (now < held) { if (!fresh) held = Math.max(held, Math.min(now + 160, held + 160)); return }
      sum += d; if (Math.abs(sum) < 40) return; step(sum > 0 ? 1 : -1); sum = 0; held = now + 450 }
    let x = 0, y = 0, could = false; const down = (e: TouchEvent) => { x = e.touches[0].clientX; y = e.touches[0].clientY; could = roomIn(1) || roomIn(-1) }
    const up = (e: TouchEvent) => { const t = e.changedTouches[0]; const dx = t.clientX - x, dy = t.clientY - y; const rtl = document.documentElement.dir === 'rtl'
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) step((dx < 0) !== rtl ? 1 : -1); else if (!could && Math.abs(dy) > 60) step(dy < 0 ? 1 : -1) }
    el.addEventListener('wheel', wheel, { passive: true }); el.addEventListener('touchstart', down, { passive: true }); el.addEventListener('touchend', up, { passive: true })
    return () => { el.removeEventListener('wheel', wheel); el.removeEventListener('touchstart', down); el.removeEventListener('touchend', up) } }, [present, step, scenes])
  /* play: hold each scene (each step, in the pinned scene), then move on; the speed chips shorten or stretch the hold and the reveals */
  useEffect(() => { if (!present || !playing) return; const pinnedNow = names[cur] === pinName; const hold = (pinnedNow ? 5000 : 9000) / speed
    const id = setTimeout(() => { if (cur >= last && !pinnedNow) setPlaying(false); else step(1) }, hold); return () => clearTimeout(id) }, [present, playing, cur, pi, speed, step, names, pinName, last])
  /* the control bar steps back after four quiet seconds and returns on any movement */
  useEffect(() => { if (!present) return; let id = 0
    const wake = () => { setQuiet(false); clearTimeout(id); id = window.setTimeout(() => { if (!ctl.current?.contains(document.activeElement)) setQuiet(true) }, 4000) }
    const evs = ['mousemove', 'touchstart', 'keydown', 'focusin'] as const; evs.forEach(e => window.addEventListener(e, wake, { passive: true })); wake()
    return () => { clearTimeout(id); evs.forEach(e => window.removeEventListener(e, wake)) } }, [present])

  const progress = last > 0 ? (cur + (names[cur] === pinName && pinCount ? pi / pinCount : 0)) / last : 0
  return { names, root, pin, bar, ctl, present, cur, pi, playing, speed, quiet, progress, enter, leave, stop, step, goScene, pick, reveal, setPlaying, setSpeed, style: { '--in-spd': present ? speed * 1.5 : speed } as CSSProperties }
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
