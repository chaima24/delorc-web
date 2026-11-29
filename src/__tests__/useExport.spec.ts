import { describe, expect, it } from 'vitest'
import { buildRows, cellValue, loadHidden, readAllPages, saveHidden, type ExportColumn } from '@/composables/useExport'

// The Excel exports (docs/api/exports.md): chosen columns only, real dates, every page, the remembered choice.
type Order = { number: string; ordered_at: string; total_ttc: string; answers: Record<string, string> }
const columns: ExportColumn<Order>[] = [
  { key: 'number', label: 'N°', value: row => row.number },
  { key: 'date', label: 'Date', value: row => row.ordered_at },
  { key: 'total', label: 'Total TTC', value: row => Number(row.total_ttc) },
  { key: 'answers', label: 'Réponses', spread: row => row.answers },
]
const order: Order = { number: 'CMD-000214', ordered_at: '2026-11-12', total_ttc: '198076.00', answers: { 'Q1 Prescrit ?': 'Oui', 'Q2 Combien ?': '' } }

describe('useExport', () => {
  it('keeps only the chosen columns, in their order, a group as several columns', () => {
    const rows = buildRows([order], columns, key => key !== 'date')
    expect(rows).toEqual([{ 'N°': 'CMD-000214', 'Total TTC': 198076, 'Q1 Prescrit ?': 'Oui', 'Q2 Combien ?': '' }])
    expect(Object.keys(rows[0]!)).toEqual(['N°', 'Total TTC', 'Q1 Prescrit ?', 'Q2 Combien ?'])
  })

  it('turns a day into a date and empty values into blanks', () => {
    expect(cellValue('2026-11-12')).toEqual(new Date(2026, 10, 12))
    expect(cellValue('2026-11-12T10:42:00Z')).toBe('2026-11-12T10:42:00Z')
    expect(cellValue(null)).toBe('')
    expect(cellValue(undefined)).toBe('')
    expect(cellValue(0)).toBe(0)
  })

  it('reads every page and reports the progress', async () => {
    const pages = [['a', 'b'], ['c']]
    const seen: number[] = []
    const read = readAllPages<string>(async page => ({ items: pages[page - 1] ?? [], total: 3 }))
    expect(await read(done => seen.push(done), new AbortController().signal)).toEqual(['a', 'b', 'c'])
    expect(seen).toEqual([2, 3])
  })

  it('stops when the export is cancelled', async () => {
    const controller = new AbortController()
    controller.abort()
    const read = readAllPages<string>(async () => ({ items: ['a'], total: 10 }))
    await expect(read(() => {}, controller.signal)).rejects.toThrow('cancelled')
  })

  it('remembers the turned-off columns per person and list', () => {
    saveHidden('orders', 31, ['date', 'free'])
    expect(loadHidden('orders', 31)).toEqual(['date', 'free'])
    expect(loadHidden('orders', 32)).toEqual([])
    expect(loadHidden('visits', 31)).toEqual([])
    localStorage.clear()
  })
})
