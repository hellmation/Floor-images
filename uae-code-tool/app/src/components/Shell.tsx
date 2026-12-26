import { useEffect, useMemo, useRef, useState, type ReactNode, type PointerEvent as ReactPointerEvent } from 'react'
import { useApp } from '../store/state'
import { t as tr, hasKey } from '../i18n'
import { Icon, type IconName } from './icons'
import { Avatar, useToast, fmtDay, RefreshButton } from './ui'
import { master, sortIds } from '../store/scoring'
import { pickDesc } from '../i18n'
import emblem from '../assets/brand/fta-emblem.png'
import lockupLight from '../assets/brand/fta-lockup-light.png'
import lockupDark from '../assets/brand/fta-lockup-dark.png'
import { exportWorkbook } from '../export/excel'
import { CycleBar } from './CycleBar'
import { FolderUpdatesBar, useFolderUpdates } from './FolderUpdates'
import { useCardTables } from './cardTables'
import { pushRecent, readRecent, readViews, openSavedView, VIEW_PAGES } from '../store/local'

const MINI_KEY = 'uae-code-tool:rail-mini', RAIL_KEY = 'uae-code-tool:rail-width', RAIL_DEFAULT = 248, RAIL_WIDE = 328, RAIL_MIN = 200, RAIL_MAX = 440
/* text is larger on very wide screens (responsive.css, 2200 px and up), so the menu starts wider there */
const railDefault = () => window.innerWidth >= 2200 ? RAIL_WIDE : RAIL_DEFAULT
export function Shell({ page, children }: { page: string; children: ReactNode }) {
  const app = useApp(); const { t, lang, setLang, theme, setTheme, snap, user, isAdmin, canReview, cycleId, setCycleId, refresh, adapter, lastSync, error, needsReconnect, reconnect } = app
  const toast = useToast()
  useCardTables()
  const [open, setOpen] = useState(false)
  const rail = useRef<HTMLElement>(null)
  const [pal, setPal] = useState(false)
  const [help, setHelp] = useState(false)
  /* The menu can shrink to a strip of icons (desktop widths only; on a phone it stays a drawer). The choice is kept on this computer. */
  const [mini, setMini] = useState(() => { try { return localStorage.getItem(MINI_KEY) === '1' } catch { return false } })
  const [tip, setTip] = useState<{ text: string; y: number } | null>(null)
  useEffect(() => { document.documentElement.classList.toggle('rail-mini', mini); try { localStorage.setItem(MINI_KEY, mini ? '1' : '0') } catch { /* not saved */ } if (!mini) setTip(null) }, [mini])
  const [far, setFar] = useState(false)
  const [railPx, setRailPx] = useState(RAIL_DEFAULT)
  const [busy, setBusy] = useState(false)
  const cfg = snap!.config
  const updates = useFolderUpdates(page); const waitingN = updates.up ? (user!.role === 'evaluator' ? updates.up.mineFiles : updates.up.files) : 0
  const cycle = cfg.cycles.find(c => c.id === cycleId)
  const cname = (c?: { name: string; name_en?: string }) => c ? (lang === 'ar' ? c.name : (c.name_en || c.name)) : ''
  useEffect(() => { const f = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPal(p => !p) } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [])
  useEffect(() => { setOpen(false) }, [page])
  /* The menu as a drawer (tablets and phones): the page behind stays still, Escape or a tap outside closes it, Tab stays inside,
     and the focus goes back to the button that opened it. */
  useEffect(() => {
    if (!open) return
    const opener = document.activeElement as HTMLElement | null, el = rail.current; document.documentElement.classList.add('drawer-on')
    el?.querySelector<HTMLElement>('.rail-close')?.focus()
    const wide = matchMedia('(min-width: 1025px)'); const leave = () => { if (wide.matches) setOpen(false) }; wide.addEventListener('change', leave)
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); return } if (e.key !== 'Tab' || !el) return
      const all = [...el.querySelectorAll<HTMLElement>('a[href], button, select')].filter(x => x.offsetParent !== null); const a = all[0], z = all[all.length - 1]
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z?.focus() } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a?.focus() } }
    addEventListener('keydown', f, true); return () => { removeEventListener('keydown', f, true); wide.removeEventListener('change', leave); document.documentElement.classList.remove('drawer-on'); if (opener?.isConnected) opener.focus({ preventScroll: true }) }
  }, [open])
  /* Evaluators get a short menu: the pages they work in, then one "Follow-up" entry whose five monitoring pages are tabs along the top of the page.
     Every page keeps its own address, so old links and the search still reach it. Admins and viewers keep the full menu. */
  const slim = user!.role === 'evaluator'
  const follow: [string, string, IconName][] = [['dashboard', t('dashboard'), 'chart'], ['fulfil', t('fulfilment'), 'target'], ['standings', t('standings'), 'trophy'], ['brief', t('brief'), 'flag'], ['evidence', t('evArchive'), 'folder']]
  const inFollow = slim && follow.some(([k]) => k === page)
  type Group = { label: string; items: [string, string, IconName][]; rule?: boolean; bare?: boolean }
  /* what to read before judging: what the Code is, how the project runs, how to weigh evidence, and how to be ready for the assessors */
  const guidance: Group = { label: t('guidance'), items: [['intro', t('intro'), 'sparkle'], ['sop', t('sop'), 'layers'], ['guide', t('guide'), 'info'], ['ready', t('ready'), 'compass']] }
  /* Order of the menu: Home, then what to read first (guidance), then where the work is done, then the results, then administration. */
  const top: Group = { label: '', bare: true, items: [['home', t('home'), 'home']] }
  const groups: Group[] = [
    ...(slim ? [top, guidance, { label: t('work'), items: [['my', t('myWork'), 'tasks'], ['browse', t('browse'), 'book'], ['focal', t('evArchiveFocal'), 'users'], ['notes', t('notes'), 'edit']] }, { label: '', rule: true, items: [['dashboard', t('followUp'), 'chart']] }] as Group[] : [
    top, guidance, { label: t('work'), items: [['my', t('myWork'), 'tasks'], ['browse', t('browse'), 'book'], ['notes', t('notes'), 'edit']] },
    { label: t('insights'), items: [['dashboard', t('dashboard'), 'chart'], ['brief', t('brief'), 'flag'], ['fulfil', t('fulfilment'), 'target'], ['evidence', t('evArchive'), 'folder'], ['focal', t('evArchiveFocal'), 'users'], ['standings', t('standings'), 'trophy']] }] as Group[]),
    ...(!isAdmin && canReview ? [{ label: t('administration'), items: [['review', t('review'), 'shield']] as [string, string, IconName][] }] : []),
    ...(isAdmin ? [{ label: t('administration'), items: [['review', t('review'), 'shield'], ['mapping', t('mapping'), 'map'], ['cycles', t('cycles'), 'calendar'], ['admin', t('admin'), 'settings']] as [string, string, IconName][] }] : []),
  ]
  /* The side menu can be dragged wider or narrower from its inner edge; the width is remembered on this computer. Double-click resets it. */
  const railW = useRef(RAIL_DEFAULT)
  const setRail = (w: number, save = true) => { const v = Math.round(Math.max(RAIL_MIN, Math.min(RAIL_MAX, w))); railW.current = v; document.documentElement.style.setProperty('--rail', v + 'px'); if (save) { setRailPx(v); try { localStorage.setItem(RAIL_KEY, String(v)) } catch { /* not remembered */ } } }
  useEffect(() => { try { const v = Number(localStorage.getItem(RAIL_KEY)); if (v) setRail(v, false); else railW.current = railDefault(); setRailPx(railW.current) } catch { /* default width */ } }, [])
  const startResize = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault(); const rtl = document.documentElement.dir === 'rtl'; document.body.classList.add('rail-resizing')
    const move = (ev: PointerEvent) => setRail(rtl ? window.innerWidth - ev.clientX : ev.clientX, false)
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); document.body.classList.remove('rail-resizing'); setRail(railW.current) }
    addEventListener('pointermove', move); addEventListener('pointerup', up)
  }
  const doRefresh = async () => { if (window.__leaveGuard && !window.__leaveGuard()) return; try { await refresh(); toast(t('refreshed'), 'ok') } catch { toast(t('storageError'), 'bad') } }
  const doExport = async () => { if (!cycleId) return; setBusy(true); try { await exportWorkbook(snap!, cycleId, lang); toast(t('exportDone'), 'ok') } catch (e) { toast(t('exportFailed'), 'bad'); console.error(e) } finally { setBusy(false) } }
  const uname = lang === 'ar' ? user!.name_ar : user!.name_en
  /* Every page the person can open, for the search, the tab title and the keyboard shortcuts. */
  const showTip = (e: { currentTarget: HTMLElement }, text: string) => { if (!mini || innerWidth <= 1024) return; const b = e.currentTarget.getBoundingClientRect(); setTip({ text, y: b.top + b.height / 2 }) }
  const pages = [...groups.filter(g => !g.rule).flatMap(g => g.items), ...(slim ? follow : [])]
  const codeId = page === 'code' ? decodeURIComponent(location.hash.replace(/^#\/code\//, '').split('?')[0]) : ''
  useEffect(() => { const name = pages.find(([k]) => k === page)?.[1]; document.title = [codeId, codeId ? t('browse') : name, t('appName')].filter(Boolean).join(' · ') })
  useEffect(() => { if (codeId) pushRecent(user!.id, codeId) }, [codeId, user])
  useEffect(() => { const f = () => setFar(window.scrollY > 1200); addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f) }, [])
  /* Keyboard: "/" opens the search, "?" lists the shortcuts, "g" then a letter goes to a page. Physical keys, so they work on an Arabic layout too.
     Nothing fires while typing in a field or while a window is open. */
  const gAt = useRef(0)
  useEffect(() => { const GO: Record<string, string> = { KeyH: 'home', KeyM: 'my', KeyB: 'browse', KeyD: 'dashboard', KeyS: 'standings' }
    const f = (e: KeyboardEvent) => { const el = e.target as HTMLElement | null
      if (e.ctrlKey || e.metaKey || e.altKey || !el || el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || document.querySelector('[role="dialog"]')) return
      if (e.code === 'Slash') { e.preventDefault(); if (e.shiftKey) setHelp(true); else setPal(true); return }
      if (e.shiftKey) return
      if (e.code === 'BracketLeft') { e.preventDefault(); setMini(m => !m); return }
      if (e.code === 'KeyG') { gAt.current = Date.now(); return }
      if (GO[e.code] && Date.now() - gAt.current < 1500) { gAt.current = 0; e.preventDefault(); location.hash = '#/' + GO[e.code] } }
    addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [])
  const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  const both = (k: Parameters<typeof t>[0]) => tr('ar', k) + ' ' + tr('en', k)   // an action is found by its name in either language
  const actions: PalAction[] = [
    { id: 'lang', label: t('actLang'), icon: 'globe', alt: 'language switch english arabic لغة عربي إنجليزي', run: () => setLang(lang === 'ar' ? 'en' : 'ar') },
    { id: 'theme', label: t(dark ? 'actLight' : 'actDark'), icon: dark ? 'sun' : 'moon', alt: both('theme') + ' ' + both(dark ? 'actLight' : 'actDark'), run: () => setTheme(dark ? 'light' : 'dark') },
    { id: 'export', label: t('exportExcel'), icon: 'download', alt: both('exportExcel'), run: () => { void doExport() } },
    { id: 'refresh', label: t('refreshData'), icon: 'refresh', alt: both('refreshData'), run: () => { void doRefresh() } },
    { id: 'print', label: t('actPrint'), icon: 'print', alt: both('actPrint') + ' pdf', run: () => setTimeout(() => window.print(), 80) },
    { id: 'dexec', label: `${t('dashboard')}: ${t('dashExec')}`, icon: 'flag', alt: both('dashboard') + ' ' + both('dashExec') + ' manager management', run: () => { location.hash = '#/dashboard?view=exec' } },
    { id: 'danalyst', label: `${t('dashboard')}: ${t('dashAnalyst')}`, icon: 'chart', alt: both('dashboard') + ' ' + both('dashAnalyst') + ' analysis details gaps heat map', run: () => { location.hash = '#/dashboard?view=analyst' } },
    { id: 'mini', label: t(mini ? 'menuExpand' : 'menuCollapse'), icon: 'sidebar', kbd: '[', alt: both('menuExpand') + ' ' + both('menuCollapse') + ' ' + both('menu') + ' sidebar icons', run: () => setMini(m => !m) },
    { id: 'keys', label: t('kbTitle'), icon: 'keyboard', kbd: '?', alt: both('kbTitle'), run: () => setHelp(true) }]
  /* the person's saved filters, offered in the search box for the pages they can open; read only while the box is open */
  const savedViews: PalAction[] = pal ? VIEW_PAGES.flatMap(pg => { const pl = pages.find(x => x[0] === pg); return pl ? readViews(user!.id, pg).map(v => ({ id: `sv-${pg}-${v.id}`, label: `${pl[1]}: ${v.name}`, icon: 'bookmark' as IconName, alt: both('savedFilters'), run: () => openSavedView(pg, v.v) })) : [] }) : []
  // Mouse spotlight on glass cards: the card under the pointer gets --mx/--my for its radial highlight.
  useEffect(() => { let raf = 0; let ev: PointerEvent | null = null; const h = (e: PointerEvent) => { ev = e; if (raf) return; raf = requestAnimationFrame(() => { raf = 0; const c = (ev?.target as Element | null)?.closest?.('.card') as HTMLElement | null; if (!c || !ev) return; const b = c.getBoundingClientRect(); c.style.setProperty('--mx', ((ev.clientX - b.left) / b.width * 100).toFixed(1) + '%'); c.style.setProperty('--my', ((ev.clientY - b.top) / b.height * 100).toFixed(1) + '%') }) }; document.addEventListener('pointermove', h, { passive: true }); return () => { document.removeEventListener('pointermove', h); cancelAnimationFrame(raf) } }, [])
  return (
    <div>
      <button type="button" className="skip-link" onClick={() => { const m = document.getElementById('main'); m?.focus(); m?.scrollIntoView() }}>{t('skipToContent')}</button>
      <aside ref={rail} id="side-menu" className={`rail ${open ? 'open' : ''}`}>
        <button type="button" className="rail-close btn btn-ghost btn-icon" onClick={() => setOpen(false)} aria-label={t('closeMenu')}><Icon name="x" /></button>
        <div className="rail-grip" role="separator" aria-orientation="vertical" aria-valuenow={railPx} aria-valuemin={RAIL_MIN} aria-valuemax={RAIL_MAX} aria-label={t('resizeMenu')} title={t('resizeMenu')} tabIndex={0} onPointerDown={startResize} onDoubleClick={() => setRail(railDefault())} onKeyDown={e => { const d = e.key === 'ArrowLeft' ? -16 : e.key === 'ArrowRight' ? 16 : 0; if (!d) return; e.preventDefault(); setRail(railW.current + d * (document.documentElement.dir === 'rtl' ? -1 : 1)) }} />
        <a href="#/home" aria-label={`${t('appName')} ${lang === 'ar' ? cfg.entity.name_ar : cfg.entity.name_en}`} className="rail-brand flex items-center gap-3 px-4 pt-4 pb-3 no-underline text-fg" title={mini ? t('appName') : undefined}>
          <img src={emblem} alt="" className="w-9 h-9" /><div className="rail-hide min-w-0"><div className="font-bold leading-tight">{t('appName')}</div>{' '}<div className="text-xs text-muted truncate">{lang === 'ar' ? cfg.entity.name_ar : cfg.entity.name_en}</div></div>
        </a>
        <div className="rail-cycle px-3 pb-2"><div className="panel px-3 py-2 text-xs"><div className="text-muted">{t(cycleId === cfg.currentCycleId ? 'currentCycle' : 'viewedCycle')}</div><div className="font-semibold leading-snug hidden md:block">{cname(cycle)}</div><select className="select !py-1 text-xs md:hidden" value={cycleId || ''} onChange={e => { if (window.__leaveGuard && !window.__leaveGuard()) { e.target.value = cycleId || ''; return } setCycleId(e.target.value) }} aria-label={t('cycle')}>{cfg.cycles.map(c => <option key={c.id} value={c.id}>{cname(c)}{cfg.cycles.length > 1 && (c.id === cfg.currentCycleId ? ` · ${t('cycleNow')}` : c.test ? ` · ${t('cycleTest')}` : '')}</option>)}</select>{cycle && <div className="text-muted">{t('dueDate')}: <bdi>{fmtDay(cycle.due, lang)}</bdi></div>}</div></div>
        <nav className="rail-nav px-3 flex-1 overflow-y-auto" aria-label={t('menu')}>{groups.map(g => <div key={g.label || (g.bare ? 'top' : 'follow')} className={g.bare ? 'nav-top' : undefined}>{g.rule ? <div className="nav-rule" /> : g.bare ? null : <div className="nav-group">{g.label}</div>}{g.items.map(([k, l, ic]) => <a key={k} href={'#/' + k} className="nav-link" onPointerEnter={e => showTip(e, l)} onFocus={e => showTip(e, l)} onPointerLeave={() => setTip(null)} onBlur={() => setTip(null)} aria-current={(g.rule ? inFollow : page === k) || (page === 'code' && k === 'browse') ? 'page' : undefined}><Icon name={ic} /><span className="nav-t">{l}</span>{k === 'focal' && waitingN > 0 && <b className="nav-n num" title={lang === 'ar' ? 'ملفات بانتظار المراجعة' : 'Files waiting for review'}>{waitingN}</b>}</a>)}</div>)}</nav>
        <div className="rail-tools seg" role="group" aria-label={t('theme')}>{([['light', 'sun'], ['system', 'monitor'], ['dark', 'moon']] as const).map(([k, ic]) => <button key={k} type="button" aria-pressed={theme === k} onClick={() => setTheme(k)}><Icon name={ic} />{t(k)}</button>)}</div>
        <div className="rail-user p-3 border-t border-line flex items-center gap-2"><span className="shrink-0" title={mini ? uname : undefined}><Avatar name={uname} photo={user!.photo} /></span><div className="rail-hide min-w-0 flex-1"><div className="font-semibold text-sm truncate">{uname}</div><div className="text-xs text-muted">{t(user!.role === 'admin' ? 'adminRole' : user!.role === 'viewer' ? 'viewerRole' : 'evaluatorRole')}</div></div><button className="btn btn-ghost btn-icon" title={t('signOut')} onClick={() => app.setUserId(null)}><Icon name="logout" className="ico-mirror" /></button></div>
      </aside>
      {mini && tip && <div className="rail-tip" style={{ top: tip.y }} aria-hidden="true">{tip.text}</div>}
      {open && <div className="backdrop lg:hidden" style={{ zIndex: 25 }} onClick={() => setOpen(false)} />}
      <div className="content">
        <header className="topbar">
          <button className="menu-btn btn btn-ghost btn-icon lg:hidden" onClick={() => setOpen(o => !o)} aria-label={t('menu')} aria-expanded={open} aria-controls="side-menu"><Icon name="menu" /></button>
          <button type="button" className="rail-toggle btn btn-ghost btn-icon hidden lg:inline-flex" onClick={() => setMini(m => !m)} aria-expanded={!mini} aria-label={t(mini ? 'menuExpand' : 'menuCollapse')} title={`${t(mini ? 'menuExpand' : 'menuCollapse')}  [`}><Icon name="sidebar" className="ico-mirror" /></button>
          <button className="search-btn hidden sm:inline-flex" onClick={() => setPal(true)}><Icon name="search" /><span className="flex-1 text-start">{t('searchHint')}</span><span className="kbd">{navigator.platform.startsWith('Mac') ? '⌘ K' : 'Ctrl K'}</span></button>
          <button className="btn btn-ghost btn-icon sm:hidden" onClick={() => setPal(true)} aria-label={t('search')}><Icon name="search" /></button>
          <div className="ms-auto flex items-center gap-2">
            <select className="select !w-auto !py-1.5 text-sm hidden md:block shrink-0" value={cycleId || ''} onChange={e => { if (window.__leaveGuard && !window.__leaveGuard()) { e.target.value = cycleId || ''; return } setCycleId(e.target.value) }} aria-label={t('cycle')}>{cfg.cycles.map(c => <option key={c.id} value={c.id}>{cname(c)}{cfg.cycles.length > 1 && (c.id === cfg.currentCycleId ? ` · ${t('cycleNow')}` : c.test ? ` · ${t('cycleTest')}` : '')}</option>)}</select>
            <button className="btn btn-sm shrink-0 whitespace-nowrap" onClick={doExport} disabled={busy} title={t('exportExcelHint')} aria-label={t('exportExcel')}><Icon name="download" /><span className="top-word">{busy ? '…' : t('exportExcel')}</span></button>
            <RefreshButton compact />
            <div className="seg" role="group" aria-label={t('language')}><button aria-pressed={lang === 'ar'} onClick={() => setLang('ar')}>عربي</button><button aria-pressed={lang === 'en'} onClick={() => setLang('en')}>EN</button></div>
            <div className="seg theme-top hidden sm:inline-flex" role="group" aria-label={t('theme')}><button aria-pressed={theme === 'light'} title={t('light')} onClick={() => setTheme('light')}><Icon name="sun" /></button><button aria-pressed={theme === 'system'} title={t('system')} onClick={() => setTheme('system')}><Icon name="monitor" /></button><button aria-pressed={theme === 'dark'} title={t('dark')} onClick={() => setTheme('dark')}><Icon name="moon" /></button></div>
          </div>
        </header>
        {(needsReconnect || error) && <div className="mx-4 mt-3 rounded-lg bg-bad-soft text-bad-ink px-3 py-2 text-sm flex flex-wrap items-center gap-2" role="alert"><Icon name="alert" className="shrink-0" /><span className="flex-1 min-w-48">{needsReconnect ? t('connectionLost') : `${t('storageError')}: ${error}`}</span>{needsReconnect && <button className="btn btn-sm" onClick={() => reconnect().then(ok => toast(ok ? t('refreshed') : t('permissionDenied'), ok ? 'ok' : 'bad'))}><Icon name="folder" />{t('reconnect')}</button>}<button className="btn btn-sm btn-ghost" onClick={doRefresh}><Icon name="refresh" />{t('refresh')}</button></div>}
        <main id="main" tabIndex={-1} className="page flex-1"><CycleBar page={page} /><FolderUpdatesBar key={user!.id} page={page} {...updates} />{inFollow && <nav className="seg follow-tabs" aria-label={t('followUp')}>{follow.map(([k, l]) => <a key={k} href={'#/' + k} aria-current={page === k ? 'page' : undefined}>{l}</a>)}</nav>}{children}</main>
        <footer className="px-6 py-4 text-xs text-muted flex flex-wrap items-center gap-3 border-t border-line"><img src={lockupLight} alt="" className="brand-wordmark dark:hidden" /><img src={lockupDark} alt="" className="brand-wordmark hidden dark:inline" /><span className="ms-auto">{adapter?.kind === 'folder' ? `${t('folderLabel')}: ${adapter.label}` : t('localModeLabel')} · {t('lastSync')}: {lastSync ? new Date(lastSync).toLocaleTimeString(lang === 'ar' ? 'ar-AE-u-nu-latn' : 'en-GB', { timeStyle: 'short' }) : '—'}</span><span>{t('developedBy')} · {t('version')} {__APP_VERSION__} · {t('build')} <bdi dir="ltr">{__BUILD__.replace(' UTC', '')}</bdi></span></footer>
      </div>
      {far && <button type="button" className="to-top no-print" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label={t('backToTop')} title={t('backToTop')}><Icon name="arrowUp" /></button>}
      {pal && <Palette onClose={() => setPal(false)} pages={pages} actions={actions} views={savedViews} recent={readRecent(user!.id)} />}
      {help && <Shortcuts onClose={() => setHelp(false)} rows={[
        [[navigator.platform.startsWith('Mac') ? '⌘ K' : 'Ctrl K', '/'], t('kbSearch')],
        ...([['H', 'home'], ['M', 'my'], ['B', 'browse'], ['D', 'dashboard'], ['S', 'standings']] as const).map(([k, p]) => [['G', t('kbThen'), k], pages.find(x => x[0] === p)?.[1] || t(p === 'my' ? 'myWork' : p)] as [string[], string]),
        [['Alt ←', 'Alt →'], t('kbCode')], [['['], t('kbMenu')], [['?'], t('kbHelp')], [['Esc'], t('kbEsc')]]} />}
    </div>
  )
}

/** Loose matching for both scripts: lower-case, strip Arabic diacritics, unify alef/taa-marbuta/yaa forms. */
export const norm = (s: string) => s.toLowerCase().replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
type PalAction = { id: string; label: string; icon: IconName; run: () => void; kbd?: string; alt?: string }
type PalRow = { key: string; label: string; icon: IconName; sub: string; href?: string; run?: () => void; kbd?: string }
/** One search for everything: the codes opened last, every page, any code by number or wording, and a few actions. */
function Palette({ onClose, pages, actions, views, recent }: { onClose: () => void; pages: [string, string, IconName][]; actions: PalAction[]; views: PalAction[]; recent: string[] }) {
  const { t, lang } = useApp()
  const [q, setQ] = useState(''); const [i, setI] = useState(0)
  const sections = useMemo(() => {
    const s = norm(q.trim())
    const code = (x: typeof master.codes[number]): PalRow => ({ key: 'c' + x.id, href: '#/code/' + x.id, label: x.id, icon: 'book', sub: pickDesc(lang, x).slice(0, 90) })
    const r = s ? [] : recent.map(id => master.codes.find(x => x.id === id)).filter(x => !!x).map(x => code(x!))
    const p: PalRow[] = pages.filter(x => !s || norm(x[1]).includes(s) || (hasKey(x[0]) && (norm(tr('ar', x[0])).includes(s) || norm(tr('en', x[0])).includes(s)))).map(x => ({ key: 'p' + x[0], href: '#/' + x[0], label: x[1], icon: x[2], sub: '' }))
    const c = !s ? [] : master.codes.filter(x => x.id.includes(s) || norm(x.desc_ar + ' ' + x.desc_en + ' ' + x.requirements.map(r => r.text_ar + ' ' + (r.text_en || '')).join(' ')).includes(s)).sort((a, b) => sortIds(a.id, b.id)).slice(0, 8).map(code)
    const a: PalRow[] = actions.filter(x => !s || norm(x.label + ' ' + (x.alt || '')).includes(s)).map(x => ({ key: 'a' + x.id, label: x.label, icon: x.icon, sub: '', run: x.run, kbd: x.kbd }))
    const v: PalRow[] = views.filter(x => !s || norm(x.label + ' ' + (x.alt || '')).includes(s)).map(x => ({ key: x.id, label: x.label, icon: x.icon, sub: '', run: x.run }))
    let n = 0
    return ([[t('palRecent'), r], [t('palPages'), s ? p.slice(0, 8) : p], [t('savedFilters'), v], ...(s ? [[t('palActions'), a], [t('palCodes'), c]] : [[t('palActions'), a]])] as [string, PalRow[]][]).filter(([, l]) => l.length).map(([title, list]) => { const from = n; n += list.length; return { title, list, from } })
  }, [q, lang, pages, actions, views, recent, t])
  const results = sections.flatMap(x => x.list)
  useEffect(() => { setI(0) }, [q])
  useEffect(() => { document.getElementById('pal-' + i)?.scrollIntoView({ block: 'nearest' }) }, [i])
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [onClose])
  const go = (r: PalRow) => { onClose(); if (r.run) r.run(); else if (r.href) location.hash = r.href }
  return <><div className="backdrop" onClick={onClose} /><div className="modal !top-[10vh]" role="dialog" aria-modal="true" aria-label={t('search')}>
    <div className="flex items-center gap-2 px-4 py-3 border-b border-line"><Icon name="search" className="text-muted" /><input autoFocus role="combobox" aria-expanded="true" aria-controls="palette-list" aria-activedescendant={results[i] ? 'pal-' + i : undefined} aria-label={t('search')} className="flex-1 bg-transparent border-0 outline-none text-base" placeholder={t('searchHint')} value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setI(x => Math.min(results.length - 1, x + 1)) } if (e.key === 'ArrowUp') { e.preventDefault(); setI(x => Math.max(0, x - 1)) } if (e.key === 'Enter' && results[i]) go(results[i]) }} /><button type="button" className="kbd pal-x" onClick={onClose} aria-label={t('close')}><span>Esc</span><Icon name="x" /></button></div>
    <div id="palette-list" role="listbox" aria-label={t('search')} className="p-2 max-h-[52vh] overflow-y-auto">{sections.map(sec => <div key={sec.title} role="group" aria-label={sec.title}><div className="pal-h" aria-hidden="true">{sec.title}</div>
      {sec.list.map((r, k) => { const idx = sec.from + k; return <div key={r.key} id={'pal-' + idx} role="option" aria-selected={idx === i} className={`pal-row ${idx === i ? 'on' : ''}`} onMouseEnter={() => setI(idx)} onClick={() => go(r)}><Icon name={r.icon} className="text-muted" /><span className={r.sub ? 'code-id' : 'font-medium'}>{r.label}</span>{r.sub && <span className="text-sm text-muted truncate">{r.sub}</span>}{r.kbd && <span className="kbd ms-auto">{r.kbd}</span>}</div> })}</div>)}
      {results.length === 0 && <div className="px-3 py-4 text-muted text-sm">{t('noItems')}</div>}</div>
    <div className="pal-foot" aria-hidden="true"><span><span className="kbd">↑</span> <span className="kbd">↓</span> {t('palMove')}</span><span><span className="kbd">Enter</span> {t('palOpen')}</span><span><span className="kbd">Esc</span> {t('palClose')}</span></div>
  </div></>
}

/** The list of keyboard shortcuts, opened with "?" or from the search. */
function Shortcuts({ onClose, rows }: { onClose: () => void; rows: [string[], string][] }) {
  const { t } = useApp(); const btn = useRef<HTMLButtonElement>(null)
  useEffect(() => { btn.current?.focus(); const f = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [onClose])
  return <><div className="backdrop" onClick={onClose} /><div className="modal" role="dialog" aria-modal="true" aria-labelledby="kb-title">
    <div className="flex items-center gap-2 px-5 py-3 border-b border-line"><Icon name="keyboard" className="text-accent-ink" /><h2 id="kb-title" className="card-title !m-0 flex-1">{t('kbTitle')}</h2><button ref={btn} type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label={t('close')}><Icon name="x" /></button></div>
    <dl className="kb-list modal-body">{rows.map(([keys, what]) => <div key={what}><dt>{keys.map((k, i) => k.length > 3 && !/[A-Z←→⌘]/.test(k) ? <span key={i} className="text-muted text-xs">{k}</span> : <span key={i} className="kbd">{k}</span>)}</dt><dd>{what}</dd></div>)}</dl>
  </div></>
}
