import { client } from '@/api/client'
import type { ListParams } from '@/api/tenant/geography'

/**
 * Requests on a cycle (docs/api/cycle-requests.md): a field person asks to add a professional to their cycle or to
 * remove one; someone above them accepts or refuses.
 */

export type CycleRequestAction = 'add' | 'remove'
/** `accepted_next`: an accepted removal the person's next cycle will apply. */
export type CycleRequestState = 'waiting' | 'accepted' | 'accepted_next' | 'refused' | 'cancelled'
export type CycleRequestSkip = 'already_waiting' | 'already_in_cycle' | 'not_in_territory' | 'not_in_cycle'

interface Person { id: number; full_name: string }
interface Period { id: number; start_date: string; end_date: string }
export interface RequestSegment { id: number; name: string; color: string | null }

export interface CycleRequest {
  id: number
  action: CycleRequestAction
  state: CycleRequestState
  reason: string | null
  user: Person | null
  professional: { id: number; name: string; type: string; commune: string | null } | null
  cycle: Period | null
  segment: RequestSegment | null
  decided_segment: RequestSegment | null
  /** Waiting requests only: still in the requester's territory, their visits to this professional in their first cycle. */
  in_territory?: boolean
  visits?: number
  /** One request (the panel): the cycles it would change, and the visits to do each segment would give. */
  cycles?: Period[]
  to_do_by_segment?: { segmentation_id: number; to_do: number }[]
  decided_by: Person | null
  decided_at: string | null
  refusal_reason: string | null
  result: { changed: number[]; kept: { cycle_id: number; visits: number }[]; already: boolean; next_cycle: boolean } | null
  created_at: string
  can: { cancel: boolean; decide: boolean }
}

/** What a batch of accepted requests did, per requester. */
export interface CycleRequestSummary {
  user: Person
  added: number
  removed: number
  already: number
  kept: { professional: string; cycle_id: number; visits: number }[]
  next_cycle: string[]
}

export interface RequestableProfessional { id: number; name: string; type: string; commune: string | null; specialities: string[] }

interface PageMeta { total: number; current_page: number; per_page: number; last_page: number }
const data = <T>(request: Promise<{ data: { data: T } }>) => request.then(response => response.data.data)

export const fetchCycleRequests = (params: ListParams) =>
  client.get<{ data: CycleRequest[]; meta: PageMeta & { waiting: number } }>('/cycle-requests', { params }).then(response => response.data)
export const fetchCycleRequestCount = () => data<{ waiting: number; decider: boolean }>(client.get('/cycle-requests/count'))
export const fetchCycleRequest = (id: number) => data<CycleRequest>(client.get(`/cycle-requests/${id}`))
export const fetchRequestableProfessionals = (params: ListParams) =>
  client.get<{ data: RequestableProfessional[]; meta: PageMeta & { territory: { id: number; name: string } | null; cycles: Period[] } }>('/cycle-requests/available', { params })
    .then(response => response.data)
export const askCycleRequests = (body: { action: CycleRequestAction; reason?: string | null; items: { hcp_id: number; segmentation_id?: number | null }[] }) =>
  client.post<{ data: CycleRequest[]; skipped: { hcp_id: number; reason: CycleRequestSkip }[] }>('/cycle-requests', body).then(response => response.data)
export const cancelCycleRequest = (id: number) => data<CycleRequest>(client.post(`/cycle-requests/${id}/cancel`))
/** `segmentation_id` (null = no segment) only with one request to add. */
export const acceptCycleRequests = (body: { ids: number[]; segmentation_id?: number | null }) =>
  client.post<{ data: CycleRequest[]; meta: { decided: number; skipped: number; summary: CycleRequestSummary[] } }>('/cycle-requests/accept', body).then(response => response.data)
export const refuseCycleRequests = (body: { ids: number[]; reason: string }) =>
  client.post<{ data: CycleRequest[]; meta: { decided: number; skipped: number } }>('/cycle-requests/refuse', body).then(response => response.data)
