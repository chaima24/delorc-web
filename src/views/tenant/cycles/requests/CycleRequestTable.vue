<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import type { CycleRequest } from '@/api/tenant/cycleRequests'
import DlBadge from '@/components/DlBadge.vue'
import DlButton from '@/components/DlButton.vue'
import DlIcon from '@/components/DlIcon.vue'
import DlIconButton from '@/components/DlIconButton.vue'
import { REQUEST_ACTION_ICON, REQUEST_STATE_ICON, REQUEST_STATE_TONE } from './cycleRequestDisplay'

// The rows of a list of cycle requests: the manager's page (with boxes to tick and a decision per row) and a cycle's
// Demandes tab. Mockup: docs/design/plan-mockups/CycleRequests.html (frames 4, 5, 7)
const props = defineProps<{
  rows: CycleRequest[]
  /** The requester's column (lists of several people). */
  showUser?: boolean
  /** Boxes to tick on the rows the viewer can decide. */
  selectable?: boolean
  /** Hide the columns the open panel already shows. */
  compact?: boolean
}>()
const emit = defineEmits<{ open: [row: CycleRequest]; cancel: [row: CycleRequest]; accept: [row: CycleRequest]; refuse: [row: CycleRequest] }>()
const picked = defineModel<Set<number>>('picked', { default: () => new Set() })
const { t, d, n } = useI18n()

const when = (iso: string | null) => (iso ? d(new Date(iso), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')
const decidable = computed(() => props.rows.filter(row => row.can.decide))
const allPicked = computed(() => decidable.value.length > 0 && decidable.value.every(row => picked.value.has(row.id)))
function toggle(id: number) {
  const next = new Set(picked.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  picked.value = next
}
function toggleAll() {
  picked.value = allPicked.value ? new Set() : new Set(decidable.value.map(row => row.id))
}

/** What was done, under the state: who decided, then the refusal reason or what accepting changed. */
function outcome(row: CycleRequest): string {
  if (row.state === 'waiting') return ''
  const parts = [[row.decided_by?.full_name, when(row.decided_at)].filter(Boolean).join(' · ')]
  if (row.state === 'refused' && row.refusal_reason) parts.push(`« ${row.refusal_reason} »`)
  if (row.state === 'accepted_next') parts.push(t('cycles.requests.outcome.next'))
  if (row.state === 'accepted') {
    if (row.result?.already) parts.push(t(`cycles.requests.outcome.already.${row.action}`))
    else if (row.result?.changed.length) parts.push(t(`cycles.requests.outcome.changed.${row.action}`, { n: n(row.result.changed.length) }, row.result.changed.length))
    if (row.result?.kept.length) parts.push(t('cycles.requests.outcome.kept', { n: n(row.result.kept.length) }, row.result.kept.length))
  }
  return parts.filter(Boolean).join(' · ')
}
</script>

<template>
  <div class="overflow-x-auto">
    <table class="w-full border-collapse text-sm">
      <thead>
        <tr class="text-xs text-dl-muted">
          <th v-if="selectable" class="w-8 border-b border-dl-line px-2 py-2.5">
            <input type="checkbox" class="h-[18px] w-[18px] accent-dl-ink" :checked="allPicked" :disabled="!decidable.length" :aria-label="t('cycles.create.pickAll')" @change="toggleAll">
          </th>
          <th v-if="showUser" class="border-b border-dl-line px-2 py-2.5 text-start font-semibold">{{ t('cycles.requests.columns.user') }}</th>
          <th class="border-b border-dl-line px-2 py-2.5 text-start font-semibold">{{ t('cycles.requests.columns.request') }}</th>
          <th class="border-b border-dl-line px-2 py-2.5 text-start font-semibold">{{ t('cycles.pros.professional') }}</th>
          <th class="border-b border-dl-line px-2 py-2.5 text-start font-semibold">{{ t('cycles.pros.segment') }}</th>
          <th v-if="!compact" class="border-b border-dl-line px-2 py-2.5 text-start font-semibold max-lg:hidden">{{ t('cycles.requests.columns.reason') }}</th>
          <th v-if="!compact" class="border-b border-dl-line px-2 py-2.5 text-start font-semibold max-md:hidden">{{ t('cycles.requests.columns.sent') }}</th>
          <th class="border-b border-dl-line px-2 py-2.5 text-start font-semibold">{{ t('cycles.requests.columns.state') }}</th>
          <th class="border-b border-dl-line px-2 py-2.5" />
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in rows"
          :key="row.id"
          class="border-b border-dl-line-soft align-top"
          :class="[picked.has(row.id) && 'bg-dl-signal-soft', row.can.decide && 'cursor-pointer hover:bg-dl-mist']"
          @click="row.can.decide && emit('open', row)"
        >
          <td v-if="selectable" class="px-2 py-2.5" @click.stop>
            <input v-if="row.can.decide" type="checkbox" class="h-[18px] w-[18px] accent-dl-ink" :checked="picked.has(row.id)" :aria-label="row.professional?.name" @change="toggle(row.id)">
          </td>
          <td v-if="showUser" class="px-2 py-2.5">{{ row.user?.full_name ?? '—' }}</td>
          <td class="whitespace-nowrap px-2 py-2.5">
            <span class="inline-flex items-center gap-1.5 text-[13px] font-semibold"><DlIcon :icon="REQUEST_ACTION_ICON[row.action]" :size="16" />{{ t(`cycles.requests.action.${row.action}`) }}</span>
          </td>
          <td class="px-2 py-2.5">
            <RouterLink v-if="row.professional" :to="{ name: 'tenant-hcp-detail', params: { id: row.professional.id } }" class="font-semibold text-dl-fg no-underline hover:underline" @click.stop>
              {{ row.professional.name }}
            </RouterLink>
            <small class="block text-xs text-dl-muted">{{ [row.professional ? t(`hcps.types.${row.professional.type}`) : null, row.professional?.commune].filter(Boolean).join(' · ') }}</small>
            <small v-if="row.visits" class="block text-xs text-dl-pending">{{ t('cycles.requests.flags.visits', { n: n(row.visits) }, row.visits) }}</small>
            <small v-if="row.action === 'add' && row.in_territory === false" class="block text-xs text-dl-pending">{{ t('cycles.requests.flags.leftTerritory') }}</small>
          </td>
          <td class="whitespace-nowrap px-2 py-2.5">
            <template v-if="row.action === 'add'">
              <span v-if="row.segment" class="inline-flex items-center gap-1.5 text-[12.5px] font-semibold"><i class="h-[9px] w-[9px] rounded-[3px]" :style="{ background: row.segment.color ?? undefined }" />{{ row.segment.name }}</span>
              <span v-else class="text-[12.5px] text-dl-muted">{{ t('cycles.segment.none') }}</span>
              <template v-if="row.state === 'accepted' && row.decided_segment?.id !== row.segment?.id">
                <DlIcon icon="tabler-arrow-right" :size="13" class="mx-1 text-dl-muted rtl:-scale-x-100" />
                <span v-if="row.decided_segment" class="inline-flex items-center gap-1.5 text-[12.5px] font-semibold"><i class="h-[9px] w-[9px] rounded-[3px]" :style="{ background: row.decided_segment.color ?? undefined }" />{{ row.decided_segment.name }}</span>
                <span v-else class="text-[12.5px] text-dl-muted">{{ t('cycles.segment.none') }}</span>
              </template>
            </template>
          </td>
          <td v-if="!compact" class="max-w-60 px-2 py-2.5 text-[13px] text-dl-muted max-lg:hidden">{{ row.reason }}</td>
          <td v-if="!compact" class="whitespace-nowrap px-2 py-2.5 text-[13px] text-dl-muted max-md:hidden">{{ when(row.created_at) }}</td>
          <td class="px-2 py-2.5">
            <DlBadge size="sm" :tone="REQUEST_STATE_TONE[row.state]" :icon="REQUEST_STATE_ICON[row.state]">{{ t(`cycles.requests.state.${row.state}`) }}</DlBadge>
            <small v-if="outcome(row)" class="mt-1 block max-w-80 text-xs text-dl-muted">{{ outcome(row) }}</small>
          </td>
          <td class="whitespace-nowrap px-2 py-2 text-end" @click.stop>
            <DlButton v-if="row.can.cancel" variant="outline" size="sm" @click="emit('cancel', row)">{{ t('common.actions.cancel') }}</DlButton>
            <span v-else-if="row.can.decide" class="inline-flex gap-1.5">
              <DlIconButton icon="tabler-x" :label="t('cycles.requests.refuse')" @click="emit('refuse', row)" />
              <DlIconButton icon="tabler-check" :label="t('cycles.requests.accept')" @click="emit('accept', row)" />
            </span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
