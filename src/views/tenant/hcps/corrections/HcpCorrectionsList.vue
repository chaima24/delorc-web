<script setup lang="ts">
import { computed, reactive, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage } from '@/api/errors'
import {
  CORRECTION_REASONS,
  acceptHcpCorrection,
  cancelHcpCorrection,
  fetchHcpCorrections,
  refuseHcpCorrection,
  type HcpCorrection,
  type HcpCorrectionState,
} from '@/api/tenant/hcpCorrections'
import DlEmptyState from '@/components/DlEmptyState.vue'
import DlPagination from '@/components/DlPagination.vue'
import DlSelect from '@/components/DlSelect.vue'
import DlSkeleton from '@/components/DlSkeleton.vue'
import { useToast } from '@/composables/useToast'
import { useOrgTree } from '@/views/tenant/users/hierarchy/useOrgTree'
import HcpCorrectionCard from './HcpCorrectionCard.vue'

// The corrections of existing professionals, as cards: the approvers' tab of Professionnels › Demandes (every
// correction, decided here one at a time) and, with `mine`, the author's own on « Mes propositions ».
// Mockup: docs/design/customers-mockups/HcpCorrections.html (frames 4–7)
const props = defineProps<{ mine?: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const { t, n } = useI18n()
const toast = useToast()
const { people: users } = useOrgTree()

const ALL = 'all'
const STATES = computed<HcpCorrectionState[]>(() => (props.mine ? ['waiting', 'accepted', 'refused', 'cancelled'] : ['waiting', 'refused', 'accepted']))
const filters = reactive({ state: 'waiting' as HcpCorrectionState, user: ALL as string | number, reason: ALL as string })
const page = ref(1)
const perPage = ref(25)
const rows = shallowRef<HcpCorrection[]>([])
const total = ref(0)
const counts = ref<Partial<Record<HcpCorrectionState, number>>>({})
const loading = ref(true)

let request = 0
async function load() {
  const current = ++request
  loading.value = true
  try {
    const body = await fetchHcpCorrections({
      page: page.value,
      per_page: perPage.value,
      'filter[state]': filters.state,
      'filter[mine]': props.mine ? 1 : undefined,
      'filter[user_id]': filters.user === ALL ? undefined : Number(filters.user),
      'filter[reason]': filters.reason === ALL ? undefined : filters.reason,
    })
    if (current !== request) return
    rows.value = body.data
    total.value = body.meta.total
    counts.value = body.meta.counts
  }
  catch {
    toast.error(t('studio.list.toast.failed'))
  }
  finally {
    if (current === request) loading.value = false
  }
}
watch(() => ({ ...filters }), () => {
  if (page.value === 1) load()
  else page.value = 1
})
watch([page, perPage], load, { immediate: true })

const states = computed(() => STATES.value.map(value => ({ value, label: t(`hcps.corrections.states.${value}`), count: counts.value[value] ?? 0 })))
const userOptions = computed(() => [
  { value: ALL, label: t('hcps.filter.all') },
  ...users.items.value.map(user => ({ value: user.id, label: user.full_name })).sort((a, b) => a.label.localeCompare(b.label)),
])
const reasonOptions = computed(() => [{ value: ALL, label: t('hcps.filter.all') }, ...CORRECTION_REASONS.map(value => ({ value, label: t(`hcps.corrections.reason.${value}`) }))])

const busy = ref<number | null>(null)
async function decide(correction: HcpCorrection, action: () => Promise<unknown>, done: string) {
  busy.value = correction.id
  try {
    await action()
    toast.success(done)
    emit('changed')
    load()
  }
  catch (error) {
    toast.error(errorMessage(error) ?? t('studio.list.toast.failed'))
  }
  finally {
    busy.value = null
  }
}
const name = (correction: HcpCorrection) => correction.professional?.name ?? ''
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center gap-2.5">
      <div role="radiogroup" :aria-label="t('hcps.requests.state')" class="-mx-4 flex gap-1 overflow-x-auto px-4 md:mx-0 md:rounded-xl md:bg-dl-line-soft md:p-1">
        <button
          v-for="state in states"
          :key="state.value"
          type="button"
          role="radio"
          :aria-checked="filters.state === state.value"
          class="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[9px] px-3 text-[13px] font-semibold transition focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-dl-cobalt"
          :class="filters.state === state.value ? 'bg-dl-ink text-dl-on-ink dark:bg-dl-fg dark:text-dl-mist' : 'text-dl-body hover:text-dl-fg max-md:bg-dl-paper'"
          @click="filters.state = state.value"
        >
          {{ state.label }}<span class="tabular-nums opacity-70">{{ n(state.count) }}</span>
        </button>
      </div>
      <DlSelect v-if="!mine" v-model="filters.user" :label="t('hcps.requests.proposedBy')" :options="userOptions" appearance="filter" />
      <DlSelect v-model="filters.reason" :label="t('hcps.corrections.columns.reason')" :options="reasonOptions" appearance="filter" />
    </div>

    <div v-if="loading && !rows.length" class="flex flex-col gap-3" aria-hidden="true"><DlSkeleton v-for="i in 3" :key="i" class="h-40 rounded-[20px]" /></div>
    <DlEmptyState v-else-if="!rows.length" icon="tabler-inbox" :title="t(`hcps.corrections.empty.${filters.state}`)" class="rounded-3xl bg-dl-paper" />
    <HcpCorrectionCard
      v-for="correction in rows"
      :key="correction.id"
      :correction="correction"
      :busy="busy === correction.id"
      @accept="decide(correction, () => acceptHcpCorrection(correction.id), t('hcps.corrections.toast.accepted', { name: name(correction) }))"
      @refuse="reason => decide(correction, () => refuseHcpCorrection(correction.id, reason), t('hcps.corrections.toast.refused', { name: name(correction) }))"
      @cancel="decide(correction, () => cancelHcpCorrection(correction.id), t('hcps.corrections.toast.cancelled'))"
    />
    <DlPagination v-if="total > perPage" v-model="page" v-model:per-page="perPage" :total="total" />
  </div>
</template>
