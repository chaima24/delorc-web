import { client } from '@/api/client'

/** The lab imports (docs/api/lab-imports.md): the browser reads the file and sends its rows; the API checks, then saves. */
export type ImportList = 'specialities' | 'brands' | 'products' | 'users'

/** One file row: its row number in the file, then the raw cells by key. */
export type ImportRow = { row: number } & Record<string, unknown>

export interface ImportResult {
  errors: { row: number; field: string; message: string }[]
  /** added, updated, unchanged, and what the list adds (brands, managers, access_sent; roles: { vm: 241 }). */
  counts: Record<string, number | Record<string, number>>
}

const one = (request: Promise<{ data: { data: ImportResult } }>) => request.then(response => response.data.data)

/** What the rows would do; saves nothing. */
export const checkImport = (list: ImportList, rows: ImportRow[]) => one(client.post(`/${list}/import/check`, { rows }))
/** Saves the file; a wrong row answers 422 with the same errors and saves nothing. */
export const runImport = (list: ImportList, rows: ImportRow[], extra: Record<string, unknown> = {}) =>
  one(client.post(`/${list}/import`, { rows, ...extra }))
