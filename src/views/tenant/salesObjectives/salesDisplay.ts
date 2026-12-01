import { useI18n } from 'vue-i18n'

/** Words and numbers of « Objectifs de vente » (docs/api/sales-objectives.md). */
export function useSalesText() {
  const { d, n } = useI18n()
  return {
    /** '2026-12' → « décembre 2026 » */
    month: (month: string) => d(new Date(`${month}-15T12:00:00`), { month: 'long', year: 'numeric' }),
    boxes: (value: number) => n(value),
    date: (iso: string) => d(new Date(iso), { day: 'numeric', month: 'short', year: 'numeric' }),
  }
}

/** The bar's colour: teal from 100 %, red under 50 %, dark between. */
export const percentTone = (percent: number) => (percent >= 100 ? 'bg-dl-teal' : percent < 50 ? 'bg-dl-rejected' : 'bg-dl-fg')

export const thisMonth = () => new Date().toISOString().slice(0, 7)
