<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { makesInactive, type HcpCorrection } from '@/api/tenant/hcpCorrections'
import DlAvatar from '@/components/DlAvatar.vue'
import DlBadge from '@/components/DlBadge.vue'
import DlButton from '@/components/DlButton.vue'
import DlIcon from '@/components/DlIcon.vue'
import { avatarName } from '../hcpForm'
import { CORRECTION_STATE_TONE, useCorrectionText } from './correctionDisplay'

// One correction: who, why, each changed field before and proposed, then the decision (accept, refuse with a reason
// typed in the card, as for a new professional) or the cancel of one's own.
// Mockup: docs/design/customers-mockups/HcpCorrections.html (frames 5–7)
const props = defineProps<{ correction: HcpCorrection; busy?: boolean }>()
const emit = defineEmits<{ accept: []; refuse: [reason: string]; cancel: [] }>()
const { t, d, n } = useI18n()
const text = useCorrectionText()

const when = (iso: string | null) => (iso ? d(new Date(iso), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')
const sub = computed(() => {
  const pro = props.correction.professional
  return pro ? [t(`hcps.types.${pro.type}`), pro.speciality, pro.hco].filter(Boolean).join(' · ') : ''
})

const refusing = ref(false)
const reason = ref('')
const reasonError = ref('')
function refuse() {
  if (!reason.value.trim()) {
    reasonError.value = t('users.add.required')
    return
  }
  emit('refuse', reason.value.trim())
}
</script>

<template>
  <section class="flex flex-col gap-3 rounded-[20px] bg-dl-paper p-4" :aria-label="correction.professional?.name">
    <div class="flex flex-wrap items-start gap-3">
      <DlAvatar :name="avatarName(correction.professional?.name ?? '')" size="md" tone="neutral" />
      <div class="flex min-w-0 flex-1 flex-col">
        <strong class="text-[15px]">{{ correction.professional?.name }}</strong>
        <span class="text-[13px] text-dl-muted">{{ sub }}</span>
      </div>
      <DlBadge size="sm">{{ t(`hcps.corrections.reason.${correction.reason}`) }}</DlBadge>
      <DlBadge v-if="correction.state !== 'waiting'" size="sm" :tone="CORRECTION_STATE_TONE[correction.state]">{{ t(`hcps.corrections.state.${correction.state}`) }}</DlBadge>
      <span class="text-[12.5px] text-dl-muted">{{ [correction.user?.full_name, when(correction.created_at)].filter(Boolean).join(' · ') }}</span>
    </div>

    <div class="overflow-x-auto">
      <table class="w-full table-fixed border-collapse text-[13.5px]">
        <thead>
          <tr class="text-[11.5px] text-dl-muted">
            <th class="w-40 border-b border-dl-line px-2.5 py-1.5 text-start font-semibold">{{ t('hcps.corrections.columns.field') }}</th>
            <th class="w-1/3 border-b border-dl-line px-2.5 py-1.5 text-start font-semibold">{{ t('hcps.corrections.columns.before') }}</th>
            <th class="border-b border-dl-line px-2.5 py-1.5 text-start font-semibold">{{ t('hcps.corrections.columns.proposed') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(change, index) in correction.changes" :key="index" class="border-b border-dl-line-soft align-top">
            <td class="px-2.5 py-2 text-dl-muted">{{ text.label(change.field) }}</td>
            <td class="px-2.5 py-2 text-dl-muted" :class="change.field !== 'workplace_add' && 'line-through'">{{ text.before(change) }}</td>
            <td class="px-2.5 py-2">
              <span class="rounded-md bg-dl-signal-soft px-1.5 py-px font-semibold text-dl-fg">{{ text.proposed(change) }}</span>
              <span v-if="change.stale" class="mt-1 flex items-start gap-1.5 text-xs text-dl-pending">
                <DlIcon icon="tabler-alert-triangle" :size="14" class="mt-px shrink-0" />
                {{ change.current !== undefined ? t('hcps.corrections.stale', { current: text.value(change.field, change.current) }) : t('hcps.corrections.staleWorkplace') }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <p v-if="correction.state === 'waiting' && makesInactive(correction.reason)" class="flex gap-2 rounded-xl bg-dl-pending/10 px-3 py-2 text-[12.5px] text-dl-pending">
      <DlIcon icon="tabler-circle-off" :size="16" class="mt-px shrink-0" />{{ t('hcps.corrections.inactiveNote', { n: n(correction.cycles) }, correction.cycles) }}
    </p>
    <p v-if="correction.note" class="text-xs text-dl-muted">{{ t('hcps.corrections.noteLine', { note: correction.note }) }}</p>
    <p v-if="correction.state === 'refused'" class="rounded-xl bg-dl-rejected/10 px-3 py-2 text-[13px]">
      <strong class="text-dl-rejected">{{ t('hcps.corrections.refusedBy', { name: correction.decided_by?.full_name ?? '—', date: when(correction.decided_at) }) }}</strong> « {{ correction.refusal_reason }} »
    </p>
    <p v-else-if="correction.state === 'accepted'" class="text-[13px] text-dl-muted">{{ t('hcps.corrections.acceptedBy', { name: correction.decided_by?.full_name ?? '—', date: when(correction.decided_at) }) }}</p>
    <p v-else-if="correction.state === 'cancelled'" class="text-[13px] text-dl-muted">{{ t('hcps.corrections.cancelledOn', { date: when(correction.decided_at) }) }}</p>

    <form v-if="refusing" class="flex flex-col gap-2 rounded-xl border border-dl-line p-3" @submit.prevent="refuse">
      <label class="flex flex-col gap-1.5">
        <span class="text-[13px] font-semibold">{{ t('hcps.requests.reason', { name: correction.user?.full_name ?? '—' }) }}</span>
        <textarea v-model="reason" rows="2" class="rounded-xl border border-dl-line bg-dl-paper px-3.5 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-dl-cobalt" />
        <span v-if="reasonError" class="text-xs text-dl-rejected">{{ reasonError }}</span>
      </label>
      <div class="flex justify-end gap-2">
        <DlButton variant="outline" size="sm" @click="refusing = false">{{ t('common.actions.cancel') }}</DlButton>
        <DlButton type="submit" variant="danger" size="sm" :loading="busy">{{ t('hcps.requests.refuse') }}</DlButton>
      </div>
    </form>
    <div v-else class="flex flex-wrap justify-end gap-2">
      <DlButton v-if="correction.professional" variant="ghost" size="sm" icon-end="tabler-arrow-up-right" :to="{ name: 'tenant-hcp-detail', params: { id: correction.professional.id } }">{{ t('hcps.map.open') }}</DlButton>
      <DlButton v-if="correction.can.cancel" variant="outline" size="sm" :loading="busy" @click="emit('cancel')">{{ t('hcps.corrections.cancel') }}</DlButton>
      <template v-if="correction.can.decide">
        <DlButton variant="outline" size="sm" class="text-dl-rejected!" @click="refusing = true">{{ t('hcps.requests.refuseEllipsis') }}</DlButton>
        <DlButton variant="primary" size="sm" icon="tabler-check" :loading="busy" @click="emit('accept')">{{ t('hcps.corrections.accept') }}</DlButton>
      </template>
    </div>
  </section>
</template>
