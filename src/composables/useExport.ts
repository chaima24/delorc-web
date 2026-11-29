/**
 * The Excel exports of the lab's lists (docs/api/exports.md): each list declares its columns once, the person chooses
 * them in ExportPanel, the rows are read with `export=1` (500 a page) and written by exportToXlsx.
 *
 * Example: [{ key: 'number', label: 'N°', value: order => order.number }, { key: 'total', label: 'Total TTC', value: order => Number(order.total_ttc) }]
 */

/** One column: its name and its value. `spread` gives several columns at once (a survey's questions, a territory's zones). */
export interface ExportColumn<T> {
  key: string
  label: string
  value?: (row: T) => unknown
  spread?: (row: T) => Record<string, unknown>
}

export interface ExportPage<T> { items: T[]; total: number }

/** What an export reads: one call, or every page of a list. Reports the rows read so far. */
export type ExportReader<T> = (progress: (done: number, total: number) => void, signal: AbortSignal) => Promise<T[]>

/** An export page: `export=1` asks the API for the right and for 500 rows (AllowsExport). */
export const EXPORT_PAGE = { export: 1, per_page: 500 } as const

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

/** '2026-11-26' becomes a real date (Excel shows 26/11/2026); empty becomes ''; anything else stays. */
export function cellValue(value: unknown): unknown {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string' && ISO_DAY.test(value)) {
    const [year, month, day] = value.split('-').map(Number)
    return new Date(year!, month! - 1, day)
  }
  return value
}

/** The file's rows: only the chosen columns, in their order. */
export function buildRows<T>(rows: T[], columns: ExportColumn<T>[], chosen: (key: string) => boolean): Record<string, unknown>[] {
  const picked = columns.filter(column => chosen(column.key))
  return rows.map((row) => {
    const line: Record<string, unknown> = {}
    for (const column of picked) {
      if (column.spread) {
        for (const [label, value] of Object.entries(column.spread(row))) line[label] = cellValue(value)
      }
      else {
        line[column.label] = cellValue(column.value?.(row))
      }
    }
    return line
  })
}

/** Reads every page of a list for an export; `fetchPage` gets the page number. Stops between pages when cancelled. */
export function readAllPages<T>(fetchPage: (page: number) => Promise<ExportPage<T>>): ExportReader<T> {
  return async (progress, signal) => {
    const rows: T[] = []
    for (let page = 1; ; page++) {
      if (signal.aborted) throw new DOMException('cancelled', 'AbortError')
      const result = await fetchPage(page)
      rows.push(...result.items)
      progress(rows.length, result.total)
      if (!result.items.length || rows.length >= result.total) return rows
    }
  }
}

/** One call that already holds every row (the expenses, the survey exports). */
export function readOnce<T>(fetchAll: () => Promise<T[]>): ExportReader<T> {
  return async (progress) => {
    const rows = await fetchAll()
    progress(rows.length, rows.length)
    return rows
  }
}

// The columns a person turned off, per lab (the address), person and list. A new column comes on by itself.
const storageKey = (list: string, userId: number | undefined) => `delorc.export.${window.location.hostname}.${userId ?? 0}.${list}`

export function loadHidden(list: string, userId: number | undefined): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(list, userId)) ?? '[]')
    return Array.isArray(saved) ? saved.filter((key): key is string => typeof key === 'string') : []
  }
  catch {
    return []
  }
}

export function saveHidden(list: string, userId: number | undefined, hidden: string[]): void {
  try {
    localStorage.setItem(storageKey(list, userId), JSON.stringify(hidden))
  }
  catch {
    // Storage blocked: the choice just lasts for this visit.
  }
}

/** « Bons de commande 2026-11-26 »: the list's name and today's date, as the existing exports. */
export function exportFileName(title: string, suffix = new Date().toISOString().slice(0, 10)): string {
  return `${title} ${suffix}`
}
