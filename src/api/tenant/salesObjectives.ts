import { client } from '@/api/client'
import type { ListParams } from '@/api/tenant/geography'

/** Sales targets (docs/api/sales-objectives.md): boxes of a product for a rep in a month, with what was achieved. */
export interface SalesObjective {
  id: number
  user?: { id: number; full_name: string; team: string | null }
  product?: { id: number; name: string }
  /** '2026-12' */
  month: string
  boxes: number
  achieved: number
  percent: number
  /** The panel: the boxes by order status (validated and invoiced count; in progress don't). */
  achieved_detail?: Record<'validated' | 'invoiced' | 'in_progress', { boxes: number; orders: number }>
  can?: { update: boolean; delete: boolean }
  history?: { event: string; by: string | null; at: string; old: { boxes?: number } | null; new: { boxes?: number } | null }[]
  created_at: string | null
}

export interface SalesFigures { boxes: number; achieved: number; percent: number; lines: number; reached: number; under_half: number }
export interface SalesPerson { id: number; full_name: string; team: string | null }
export interface SalesImportRow { row: number; email: unknown; product: unknown; month: unknown; boxes: unknown }
export interface SalesImportResult {
  errors: { row: number; field: 'email' | 'product' | 'month' | 'boxes'; message: string }[]
  counts: { added: number; updated: number; removed: number; people: number; products: number; months: number }
}

const one = <T>(request: Promise<{ data: { data: T } }>) => request.then(response => response.data.data)

export const fetchSalesObjectives = (params: ListParams) =>
  client.get<{ data: SalesObjective[]; meta: { total: number; figures: SalesFigures } }>('/sales-objectives', { params })
    .then(response => ({ items: response.data.data, total: response.data.meta.total, figures: response.data.meta.figures }))
export const fetchSalesObjective = (id: number) => one<SalesObjective>(client.get(`/sales-objectives/${id}`))
export const fetchSalesPeople = () => one<SalesPerson[]>(client.get('/sales-objectives/people'))
export const saveSalesObjective = (payload: { user_id: number; product_id: number; month: string; boxes: number }) =>
  one<SalesObjective>(client.post('/sales-objectives', payload))
export const updateSalesObjective = (id: number, boxes: number) => one<SalesObjective>(client.put(`/sales-objectives/${id}`, { boxes }))
export const deleteSalesObjective = (id: number) => client.delete(`/sales-objectives/${id}`)
export const checkSalesImport = (rows: SalesImportRow[]) => one<SalesImportResult>(client.post('/sales-objectives/import/check', { rows }))
/** Saves the file; a wrong row answers 422 with the same errors and saves nothing. */
export const runSalesImport = (rows: SalesImportRow[]) => one<SalesImportResult>(client.post('/sales-objectives/import', { rows }))
