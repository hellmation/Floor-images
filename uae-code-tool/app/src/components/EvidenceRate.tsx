import { useApp } from '../store/state'
import { useToast } from './ui'
import { Icon } from './icons'
import type { Evidence, EvidenceVerdict, ReviewsFile } from '../types'
import { effective } from '../store/scoring'

/** Reviewer verdict on one evidence link (strong / weak). Reviewers and admins can set it; everyone else sees it.
 *  Once the code is approved a given verdict is locked: the approval rested on it, so changing it means reopening the code.
 *  A link that has no verdict yet (added after approval) can still be given one. */
export function EvidenceRate({ codeId, ev }: { codeId: string; ev: Evidence }) {
  const { t, snap, user, canReview, cycleId, saveReviews } = useApp(); const toast = useToast(); const cy = cycleId!
  const cur = snap?.reviews.evidenceRatings?.[cy]?.[codeId]?.[ev.id]?.rating ?? null
  const locked = cur !== null && !!snap && effective(snap, cy, codeId).state === 'approved'
  const set = async (v: EvidenceVerdict) => {
    if (locked) { toast(t('rateLocked'), 'bad'); return }
    const r: ReviewsFile = JSON.parse(JSON.stringify(snap!.reviews)); r.evidenceRatings = r.evidenceRatings || {}; r.evidenceRatings[cy] = r.evidenceRatings[cy] || {}; r.evidenceRatings[cy][codeId] = r.evidenceRatings[cy][codeId] || {}
    if (cur === v) delete r.evidenceRatings[cy][codeId][ev.id]; else r.evidenceRatings[cy][codeId][ev.id] = { rating: v, by: user!.id, at: new Date().toISOString() }
    try { await saveReviews(r, `rate ${codeId} ${ev.id} ${cur === v ? 'clear' : v}`) } catch (e) { toast(String((e as Error).message || t('saveFailed')), 'bad') }
  }
  if (locked) return <span className={`pill ${cur === 'strong' ? 'pill-ok' : 'pill-bad'}`} title={canReview ? t('rateLocked') : t('reviewerRating')} data-locked="1">{t(cur === 'strong' ? 'rateStrong' : 'rateWeak')}{canReview && <Icon name="lock" />}</span>
  if (!canReview) return cur ? <span className={`pill ${cur === 'strong' ? 'pill-ok' : 'pill-bad'}`} title={t('reviewerRating')}>{t(cur === 'strong' ? 'rateStrong' : 'rateWeak')}</span> : null
  return <span className="seg seg-q text-xs" role="group" aria-label={t('reviewerRating')} title={t('reviewerRating')}>
    <button type="button" aria-pressed={cur === 'strong'} className={cur === 'strong' ? '!bg-ok-soft !text-ok-ink' : ''} onClick={() => set('strong')}>{t('rateStrong')}</button>
    <button type="button" aria-pressed={cur === 'weak'} className={cur === 'weak' ? '!bg-bad-soft !text-bad-ink' : ''} onClick={() => set('weak')}>{t('rateWeak')}</button>
  </span>
}
