import { client } from '@/api/client'
import type { ListParams } from '@/api/tenant/geography'
import type { HcpPayload, HcpStatus, HcpType } from '@/api/tenant/hcps'

/**
 * Corrections of an existing professional (docs/api/hcp-corrections.md): someone who cannot edit the record proposes
 * the fields to change; an approver sees before and after, then accepts or refuses.
 */

export const CORRECTION_REASONS = ['information', 'address', 'closed', 'retired', 'deceased'] as const
export type HcpCorrectionReason = typeof CORRECTION_REASONS[number]
/** With these the correction only proposes to make the professional inactive. */
export const makesInactive = (reason: HcpCorrectionReason | null) => reason === 'closed' || reason === 'retired' || reason === 'deceased'
export type HcpCorrectionState = 'waiting' | 'accepted' | 'refused' | 'cancelled'

/** One change, shaped by the API: names instead of ids. `stale`: the record no longer holds `from` (waiting ones). */
export interface HcpCorrectionChange {
  field: 'name' | 'gender' | 'phone' | 'email' | 'fax' | 'contacted_by' | 'commune_id' | 'address' | 'gps' | 'status' | 'workplace_add' | 'workplace_end' | 'workplace_speciality'
  from: string | null
  to: string | null
  stale: boolean
  current?: string | null
  /** Workplace rows. */
  hco?: string | null
  speciality?: string | null
  /** The second speciality (docs/api/hco-proposals.md): `second` on an add, `second_from` / `second_to` on a change. */
  second?: string | null
  second_from?: string | null
  second_to?: string | null
  date?: string
}

interface Person { id: number; full_name: string }

export interface HcpCorrection {
  id: number
  state: HcpCorrectionState
  reason: HcpCorrectionReason
  note: string | null
  professional: { id: number; name: string; type: HcpType; status: HcpStatus; speciality: string | null; hco: string | null } | null
  user: Person | null
  changes: HcpCorrectionChange[]
  /** With a reason that makes inactive: the running cycles the professional is in. */
  cycles: number
  decided_by: Person | null
  decided_at: string | null
  refusal_reason: string | null
  created_at: string
  can: { cancel: boolean; decide: boolean }
}

export type CorrectionWorkplace =
  | { action: 'add'; hco_id: number; speciality_id: number; second_speciality_id?: number | null; start_date: string }
  | { action: 'end'; id: number; end_date: string }
  | { action: 'speciality'; id: number; speciality_id: number; second_speciality_id?: number | null }

export interface HcpCorrectionBody {
  reason: HcpCorrectionReason
  note?: string | null
  /** The form as it should be; the API keeps what differs from the record. */
  fields?: Pick<HcpPayload, 'name' | 'gender' | 'phone' | 'email' | 'fax' | 'contacted_by' | 'commune_id' | 'address' | 'latitude' | 'longitude'>
  workplaces?: CorrectionWorkplace[]
}

const one = (request: Promise<{ data: { data: HcpCorrection } }>) => request.then(response => response.data.data)

export const proposeHcpCorrection = (hcpId: number, body: HcpCorrectionBody) => one(client.post(`/hcps/${hcpId}/corrections`, body))
export const fetchHcpCorrections = (params: ListParams) =>
  client.get<{ data: HcpCorrection[]; meta: { total: number; current_page: number; per_page: number; last_page: number; counts: Partial<Record<HcpCorrectionState, number>> } }>('/hcp-corrections', { params })
    .then(response => response.data)
export const cancelHcpCorrection = (id: number) => one(client.post(`/hcp-corrections/${id}/cancel`))
export const acceptHcpCorrection = (id: number) => one(client.post(`/hcp-corrections/${id}/accept`))
export const refuseHcpCorrection = (id: number, reason: string) => one(client.post(`/hcp-corrections/${id}/refuse`, { reason }))
