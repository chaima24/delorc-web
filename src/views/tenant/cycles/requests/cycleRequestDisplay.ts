import type { CycleRequestAction, CycleRequestState } from '@/api/tenant/cycleRequests'

export const REQUEST_STATE_TONE: Record<CycleRequestState, 'success' | 'info' | 'warning' | 'danger' | 'neutral'> = {
  waiting: 'warning',
  accepted: 'success',
  accepted_next: 'info',
  refused: 'danger',
  cancelled: 'neutral',
}

export const REQUEST_STATE_ICON: Record<CycleRequestState, string | undefined> = {
  waiting: 'tabler-clock',
  accepted: 'tabler-check',
  accepted_next: 'tabler-calendar',
  refused: 'tabler-x',
  cancelled: undefined,
}

export const REQUEST_ACTION_ICON: Record<CycleRequestAction, string> = { add: 'tabler-user-plus', remove: 'tabler-user-minus' }
