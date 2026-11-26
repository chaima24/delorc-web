import { client } from '@/api/client'

/**
 * A day planned in one go, and tours (docs/api/visit-bulk-planning.md): several professionals of the person's cycle
 * onto one day, previewed then planned; a person's named, ordered lists of professionals.
 */

export type BulkRowState = 'plan' | 'warn' | 'skip'
export type BulkReason = 'frequency_reached' | 'already_planned' | 'max_doctors' | 'not_in_cycle' | 'duplicate'
export type BulkDayRefusal = 'holiday' | 'day_off' | 'not_open' | 'closed' | 'locked' | 'no_cycle' | 'no_canal'

export interface BulkRow {
  hcp: { id: number; name: string; type: string; speciality: string | null; segment: { id: number; name: string; color: string | null } | null }
  state: BulkRowState
  /** "09:30", or null (no start hour, skipped, past midnight). */
  time: string | null
  reason: BulkReason | null
  to_do: number | null
  left: number | null
}

export interface BulkPreview {
  user: { id: number; full_name: string }
  date: string
  day: { refused: { reason: BulkDayRefusal; message: string } | null; weekend: boolean; after_deadline: boolean; cycle_id: number | null }
  start_time: string | null
  step_minutes: number
  rows: BulkRow[]
  counts: Record<BulkRowState, number>
  canal: { id: number; name: string } | null
}

export interface BulkBody {
  user_id?: number
  date: string
  hcp_ids?: number[]
  tour_id?: number
  start_time?: string | null
  step_minutes?: number
  confirm_weekend?: boolean
}

export interface VisitTour {
  id: number
  name: string
  user_id: number
  /** The viewer's own tour: only they change it. */
  mine: boolean
  /** A list: how many professionals, and how many are in the cycle holding the day asked. */
  count?: number
  in_cycle?: number
  /** One tour: its professionals in visiting order. */
  professionals?: { id: number; name: string; type: string; speciality: string | null; commune: string | null; segment: { id: number; name: string; color: string | null } | null; in_cycle: boolean }[]
  updated_at: string | null
}

const data = <T>(request: Promise<{ data: { data: T } }>) => request.then(response => response.data.data)

export const previewBulk = (body: BulkBody) => data<BulkPreview>(client.post('/visits/bulk/preview', body))
export const planBulk = (body: BulkBody) =>
  client.post<{ data: { id: number }[]; skipped: { hcp_id: number; reason: BulkReason | null }[] }>('/visits/bulk', body).then(response => response.data)

export const fetchVisitTours = (params: { user_id?: number; date?: string }) => data<VisitTour[]>(client.get('/visit-tours', { params }))
export const fetchVisitTour = (id: number, date?: string) => data<VisitTour>(client.get(`/visit-tours/${id}`, { params: { date } }))
export const createVisitTour = (body: { name: string; hcp_ids: number[] }, date?: string) => data<VisitTour>(client.post('/visit-tours', body, { params: { date } }))
export const updateVisitTour = (id: number, body: { name?: string; hcp_ids?: number[] }, date?: string) => data<VisitTour>(client.put(`/visit-tours/${id}`, body, { params: { date } }))
export const deleteVisitTour = (id: number) => client.delete(`/visit-tours/${id}`)
