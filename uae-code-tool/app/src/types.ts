export type Impact = 'high' | 'medium' | 'low'
export type Lang = 'ar' | 'en'
export type Role = 'admin' | 'reviewer' | 'evaluator' | 'viewer'
export type AnswerStatus = 'yes' | 'partial' | 'no' | 'na'
export type CycleStatus = 'planning' | 'open' | 'review' | 'closed'
export type WorkState = 'none' | 'draft' | 'submitted' | 'returned' | 'approved'

export interface Pillar { id: string; name_ar: string; name_en: string; desc_ar: string; desc_en: string }
export interface SubPillar { id: string; pillar: string; name_ar: string; name_en: string }
export interface Item { n: number; text_ar: string; text_en: string }
export interface Code {
  id: string; pdf_id: string; sub: string; pillar: string; impact: Impact | null
  desc_ar: string; desc_en: string; requirements: Item[]; criteria: Item[]; pdf_page: number; flags: string[]
}
export interface Master { pillars: Pillar[]; subpillars: SubPillar[]; codes: Code[] }

export interface User { id: string; name_ar: string; name_en: string; role: Role; email?: string; active: boolean; photo?: string
  /** Optional sign-in password, stored as a salted hash. A gate inside the tool, not encryption of the data. */
  pwd?: { salt: string; hash: string } | null }
export interface Project { id: string; name_ar: string; name_en?: string; ownerId: string | null; active: boolean }
export interface Cycle { id: string; name: string; name_en?: string; start: string; end: string; due: string; status: CycleStatus; prefillFrom?: string | null
  /** Assignee per code frozen when the cycle is closed, so later mapping edits never rewrite history. */
  assignments?: Record<string, string>
  /** When the administrator moved the team to this cycle (see store/cycles). */
  startedAt?: string
  /** A cycle used only to try the tool: left out of the trend and of comparisons with the previous cycle. */
  test?: boolean
  /** Decisions on the focal points' files made before this moment do not count in this cycle. */
  intakeSince?: string
  /** Files that reached the evidence folders before this moment belong to an earlier cycle and are not listed in this one. */
  filesFrom?: string }
export interface Settings {
  scores: { yes: number; partial: number; no: number }
  weights: { high: number; medium: number; low: number; none: number }
  /** Fulfilment points per requirement by the code's impact (Yes earns all, Partial half, No none; N/A excluded). */
  points: { high: number; medium: number; low: number; none: number }
  defaultAssigneeId: string | null
  requireEvidence: boolean
  /** Network path of the evidence root folder; used to build the link of a code's evidence folder after files are dropped. */
  evidenceRoot?: string
  /** Weekly days off (0 = Sunday … 6 = Saturday) and official holidays (YYYY-MM-DD), left out when counting the working days to a due date. */
  weekend?: number[]
  holidays?: string[]
}
/** `mergedInto`: this unit is no longer reported on its own; anything still pointing at it resolves to the unit that replaced it. */
export interface Department { id: string; name_ar: string; name_en: string; active: boolean; mergedInto?: string }
/** A partner: someone in another department's own team who provides the evidence for that department's codes. Partners do not sign in to the tool; they are listed so evaluators know who provided the files and whom to ask. */
export interface Partner { id: string; deptId: string; name_ar: string; name_en?: string; title?: string; email?: string; /** the department's main contact */ lead?: boolean; active: boolean }
export interface Config {
  version: number
  /** Organisational units from the FTA structure decree; the responsible department per code (first = primary, rest = supporting). */
  departments: Department[]
  deptMapping: Record<string, string[]>
  /** Codes whose department mapping is uncertain: the owner must confirm the department before submitting. */
  deptConfirm: Record<string, true>
  /** codes whose responsible department was set by the administrator in bulk: the configured value wins over the owner's own choice */
  deptLocked?: Record<string, boolean>
  /** departments that were deleted with a replacement: anything still naming the old id resolves to the replacement */
  deptAlias?: Record<string, string>
  /** Cycle ids renamed by a migration (old -> new); load() moves any file still carrying the old key. */
  renamedCycles?: Record<string, string>
  entity: { name_ar: string; name_en: string }
  /** partners from the other departments, per department (optional: older data has none) */
  partners?: Partner[]
  users: User[]
  projects: Project[]
  mapping: Record<string, string[]>            // codeId -> projectIds
  overrides: Record<string, Record<string, string>> // cycleId -> codeId -> userId
  cycles: Cycle[]
  currentCycleId: string | null
  settings: Settings
  impactOverrides: Record<string, Impact>
  updatedAt: string
}

export type EvidenceStrength = 'conclusive' | 'editable'
export interface Evidence { id: string; type: 'link' | 'file'; title: string; url: string; addedAt: string; addedBy: string; strength?: EvidenceStrength | null }
export interface ItemAnswer {
  status: AnswerStatus | null
  justification?: string
  note?: string
  evidence: Evidence[]
  /** The three evidence questions answered for the shared folder linked above: governing document, proof of execution, quality monitoring. */
  evidenceParts?: { doc?: boolean | null; exec?: boolean | null; monitor?: boolean | null }
  projectId?: string | null
  service?: string
  departmentId?: string | null                           // responsible department for this requirement when it differs from the code's
  clarify?: { flag: boolean; question: string; raisedAt?: string }
}
export interface CodeAnswer {
  state: 'draft' | 'submitted'
  updatedAt: string
  submittedAt?: string
  items: Record<string, ItemAnswer>      // requirement n -> answer
  carriedFrom?: string | null
  deptConfirmed?: boolean                // owner confirmed the responsible department (required when the mapping is flagged)
}
export interface AnswersFile {
  userId: string
  updatedAt: string
  cycles: Record<string, Record<string, CodeAnswer>>   // cycleId -> codeId -> answer
  notes?: Record<string, PersonalNote>                  // codeId -> private follow-up note (not cycle-bound, never exported)
  departments?: Record<string, string>                  // codeId -> responsible department chosen by this person for codes they own
}
export interface PersonalNote { text: string; updatedAt: string }
export interface Review {
  state: 'approved' | 'returned'
  comment?: string
  reviewedBy: string
  reviewedAt: string
  evidenceVerified?: boolean
  /** Identity of the submission that was reviewed (who submitted and when). A review only applies to that exact submission. */
  userId?: string
  submittedAt?: string
}
export interface Clarification { answer: string; answeredBy: string; answeredAt: string }
export type EvidenceVerdict = 'strong' | 'weak'
export interface EvidenceRating { rating: EvidenceVerdict; by: string; at: string }
/** An administrator's adjustment to the evidence of a submitted answer. It is bound to that exact submission (who + when),
 *  kept beside the reviews so the evaluator's own file is never written by anyone else, and applied on top when read. */
export interface EvidenceEdit { userId: string | null; submittedAt: string; by: string; at: string
  items: Record<string, { evidence: Evidence[]; evidenceParts?: { doc?: boolean | null; exec?: boolean | null; monitor?: boolean | null }; by: string; at: string }> }
export interface ReviewsFile {
  updatedAt: string
  evidenceEdits?: Record<string, Record<string, EvidenceEdit>>  // cycleId -> codeId -> admin evidence adjustment
  evidenceRatings?: Record<string, Record<string, Record<string, EvidenceRating>>>  // cycleId -> codeId -> evidenceId -> reviewer verdict
  cycles: Record<string, Record<string, Review>>                      // cycleId -> codeId -> review
  clarifications: Record<string, Record<string, Record<string, Clarification>>> // cycleId -> codeId -> reqN -> answer
}
/** One recorded difference: field `f`, on subject `on` (c:<code>[#<requirement>], u:<user>, p:<project>, d:<department>, y:<cycle>, or a setting path),
 *  from one value to another. `k` says how to read the values; `fl` / `tl` are the names the values had at that moment; `cy` the cycle when it matters. */
export interface AuditChange { f: string; on?: string; from?: string | null; to?: string | null; k?: string; fl?: string; tl?: string; cy?: string; note?: string }
/** A change-log entry: who (`by`), when (`at`), what kind (`action`), on what (`target`), from which screen (`page`), and every difference (`changes`). */
export interface AuditEntry { at: string; by: string; action: string; target: string; detail?: string; page?: string; changes?: AuditChange[] }

export interface Snapshot {
  config: Config
  answers: Record<string, AnswersFile>  // userId -> file
  reviews: ReviewsFile
  audit: AuditEntry[]
}
