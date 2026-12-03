import { useI18n } from 'vue-i18n'
import type { HcpCorrectionChange, HcpCorrectionState } from '@/api/tenant/hcpCorrections'

export const CORRECTION_STATE_TONE: Record<HcpCorrectionState, 'warning' | 'success' | 'danger' | 'neutral'> = {
  waiting: 'warning',
  accepted: 'success',
  refused: 'danger',
  cancelled: 'neutral',
}

/** The existing field names of a professional, reused for a correction's rows. */
const LABELS: Partial<Record<HcpCorrectionChange['field'], string>> = {
  name: 'hcps.fields.name',
  gender: 'hcps.fields.gender',
  phone: 'hcps.fields.phone',
  email: 'hcps.fields.email',
  fax: 'hcps.fields.fax',
  contacted_by: 'hcps.fields.contactedBy',
  commune_id: 'hcps.fields.commune',
  address: 'hcps.fields.address',
  gps: 'hcps.fields.gps',
  status: 'hcps.fields.status',
}

/** How a change reads: the field's name, and its values (codes become the lab's texts, a workplace one line). */
export function useCorrectionText() {
  const { t, d } = useI18n()
  const day = (iso?: string) => (iso ? d(new Date(`${iso.slice(0, 10)}T12:00:00`), { day: 'numeric', month: 'short', year: 'numeric' }) : '')

  const label = (field: HcpCorrectionChange['field']) => t(LABELS[field] ?? `hcps.corrections.field.${field}`)
  function value(field: HcpCorrectionChange['field'], raw: string | null | undefined): string {
    if (raw === null || raw === undefined || raw === '') return '—'
    if (field === 'gender') return t(`hcps.genders.${raw}`)
    if (field === 'contacted_by') return t(`hcps.contactedBy.${raw}`)
    if (field === 'status') return t(`hcps.status.${raw}`)
    return raw
  }
  const both = (first?: string | null, second?: string | null) => [first, second].filter(Boolean).join(', ')
  const place = (change: HcpCorrectionChange) => [change.hco, both(change.speciality, change.second)].filter(Boolean).join(' · ')
  /** What the "before" and "proposed" cells show. */
  function before(change: HcpCorrectionChange): string {
    if (change.field === 'workplace_add') return '—'
    if (change.field === 'workplace_end') return place(change)
    if (change.field === 'workplace_speciality') return [change.hco, both(change.from, change.second_from)].filter(Boolean).join(' · ')
    return value(change.field, change.from)
  }
  function proposed(change: HcpCorrectionChange): string {
    if (change.field === 'workplace_add') return t('hcps.corrections.workplaceSince', { place: place(change), date: day(change.date) })
    if (change.field === 'workplace_end') return t('hcps.corrections.workplaceUntil', { date: day(change.date) })
    if (change.field === 'workplace_speciality') return [change.hco, both(change.to, change.second_to)].filter(Boolean).join(' · ')
    if (change.field === 'gps' && change.to === null) return t('hcps.corrections.gpsCleared')
    return value(change.field, change.to)
  }

  return { label, value, before, proposed }
}
