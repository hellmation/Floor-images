import { useEffect, useRef, useState } from 'react'
import { useApp } from '../store/state'
import { Icon } from './icons'
import { Modal, useToast } from './ui'
import { readViews, writeViews, takePendingView, VIEWS_MAX, type SavedView, type ViewValues } from '../store/local'

/* Saved filters. A page hands over its current filters, what "no filter" looks like, and how to put a set back.
 * A person names a set once and returns to it with one click, from the filter bar or from the search box.
 * Nothing here touches the shared folder: the sets are personal and stay on this computer. */
export function SavedViews<T extends ViewValues>({ page, current, neutral, onApply, describe, presets = [] }: {
  /** the page's route; also the name the sets are stored under */ page: string
  current: T; /** the values that mean "nothing is filtered" */ neutral: T
  onApply: (v: T) => void; /** a set in words, one item per active filter */ describe: (v: T) => string[]
  /** ready-made sets offered under "Suggested" */ presets?: { name: string; v: Partial<T> }[] }) {
  const { t, user } = useApp(); const toast = useToast(); const uid = user!.id
  const [open, setOpen] = useState(false); const [list, setList] = useState<SavedView[]>(() => readViews(uid, page))
  const [name, setName] = useState(''); const [ask, setAsk] = useState<string | null>(null)
  const keys = Object.keys(neutral) as (keyof T & string)[]
  /** a stored set brought back to this page's shape: unknown keys dropped, missing ones taken as "no filter" */
  const full = (v: ViewValues | Partial<T>): T => { const o = { ...neutral } as Record<string, string | boolean>; const src = v as Record<string, unknown>; for (const k of keys) if (typeof src[k] === typeof neutral[k]) o[k] = src[k] as string | boolean; return o as T }
  const same = (a: T, b: T) => keys.every(k => a[k] === b[k])
  const idle = same(current, neutral); const match = list.find(x => same(full(x.v), current)); const preMatch = presets.find(x => same(full(x.v), current))
  const apply = (v: ViewValues | Partial<T>) => { onApply(full(v)); setOpen(false) }
  const applyRef = useRef(apply); useEffect(() => { applyRef.current = apply })
  // a set chosen in the search box arrives here, whether this page was already open or has just been opened
  useEffect(() => { const f = () => { const v = takePendingView(page); if (v) applyRef.current(v) }; f(); addEventListener('uae:saved-view', f); return () => removeEventListener('uae:saved-view', f) }, [page])
  const store = (next: SavedView[]) => { setList(next); writeViews(uid, page, next) }
  const save = () => { const n = name.trim().slice(0, 60); if (!n || idle) return
    const old = list.find(x => x.name.trim().toLowerCase() === n.toLowerCase())
    if (!old && list.length >= VIEWS_MAX) return
    store(old ? list.map(x => x === old ? { ...x, name: n, v: { ...current } } : x) : [{ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: n, v: { ...current } }, ...list])
    setName(''); toast(t(old ? 'svUpdated' : 'svSaved'), 'ok') }
  const words = (v: T) => { const d = describe(v); return d.length ? d.join(' · ') : t('svNoFilters') }
  const row = (key: string, label: string, v: T, del?: SavedView) => { const on = same(v, current)
    return <li key={key} className="sv-row" data-on={on || undefined}>
      <button type="button" className="sv-open" onClick={() => apply(v)} aria-current={on ? 'true' : undefined}><span className="sv-name">{label}{on && <span className="pill pill-ok ms-2">{t('svCurrent')}</span>}</span><span className="sv-words">{words(v)}</span></button>
      {del && (ask === del.id
        ? <button type="button" className="btn btn-danger btn-sm shrink-0" autoFocus onBlur={() => setAsk(null)} onClick={() => { store(list.filter(x => x.id !== del.id)); setAsk(null); toast(t('svDeleted'), 'ok') }}>{t('svConfirmDelete')}</button>
        : <button type="button" className="btn btn-ghost btn-icon shrink-0" onClick={() => setAsk(del.id)} aria-label={`${t('svDelete')}: ${del.name}`} title={t('svDelete')}><Icon name="x" /></button>)}
    </li> }
  return <>
    <button type="button" className="sv-btn" data-on={match || preMatch ? true : undefined} onClick={() => { setList(readViews(uid, page)); setAsk(null); setOpen(true) }} aria-haspopup="dialog" title={match ? `${t('savedFilters')}: ${match.name}` : undefined}>
      <Icon name="bookmark" /><span>{match ? match.name : t('savedFilters')}</span>{!match && list.length > 0 && <span className="sv-n num">{list.length}</span>}</button>
    <Modal open={open} onClose={() => setOpen(false)} title={t('savedFilters')}>
      <p className="text-sm text-muted m-0 mb-4">{t('svHint')}</p>
      <section className="sv-box" aria-labelledby={`sv-save-${page}`}>
        <h3 id={`sv-save-${page}`} className="sv-h">{t('svSaveCurrent')}</h3>
        {idle ? <p className="text-sm text-muted m-0">{t('svChooseFirst')}</p>
          : match ? <p className="text-sm m-0">{t('svAlready')} <b>{match.name}</b>.</p>
          : <form onSubmit={e => { e.preventDefault(); save() }}>
            <p className="sv-words !mb-2">{words(current)}</p>
            <div className="flex flex-wrap items-end gap-2"><div className="field !mb-0 flex-1 min-w-48"><label className="label" htmlFor={`sv-name-${page}`}>{t('svName')}</label><input id={`sv-name-${page}`} className="input" value={name} maxLength={60} placeholder={t('svNamePh')} onChange={e => setName(e.target.value)} autoComplete="off" /></div>
              <button type="submit" className="btn btn-primary" disabled={!name.trim() || (list.length >= VIEWS_MAX && !list.some(x => x.name.trim().toLowerCase() === name.trim().toLowerCase()))}><Icon name="bookmark" />{t('save')}</button></div>
            {list.length >= VIEWS_MAX && <p className="text-xs text-warn-ink m-0 mt-2">{t('svLimit')}</p>}
          </form>}
      </section>
      <h3 className="sv-h mt-5">{t('svMine')} <span className="text-muted font-normal num">({list.length})</span></h3>
      {list.length === 0 ? <p className="text-sm text-muted m-0">{t('svNone')}</p> : <ul className="sv-list">{list.map(x => row(x.id, x.name, full(x.v), x))}</ul>}
      {presets.length > 0 && <><h3 className="sv-h mt-5">{t('svSuggested')}</h3><ul className="sv-list">{presets.map((x, i) => row('pre' + i, x.name, full(x.v)))}</ul></>}
    </Modal>
  </>
}
