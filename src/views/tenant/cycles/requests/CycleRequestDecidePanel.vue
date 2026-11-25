<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage } from '@/api/errors'
import { acceptCycleRequests, fetchCycleRequest, refuseCycleRequests, type CycleRequest, type CycleRequestSummary } from '@/api/tenant/cycleRequests'
import { fetchSegmentations, type Segmentation } from '@/api/tenant/customerSetup'
import DlButton from '@/components/DlButton.vue'
import DlRecordPanel from '@/components/DlRecordPanel.vue'
import DlSelect from '@/components/DlSelect.vue'
import DlSkeleton from '@/components/DlSkeleton.vue'
import DlTextarea from '@/components/DlTextarea.vue'
import { useToast } from '@/composables/useToast'
import { useCycleText } from '../cycleDisplay'

// The manager's panel. One request: its details, the segment (changeable on a request to add), accept or refuse.
// Several requests (`refuseIds`): the reason of the refusal, one for all.
// Mockup: docs/design/plan-mockups/CycleRequests.html (frame 6)
const props = defineProps<{ request?: CycleRequest | null; refuseIds?: number[] }>()
const emit = defineEmits<{ decided: [summary: CycleRequestSummary[]] }>()
const open = defineModel<boolean>('open', { default: false })
const { t, n } = useI18n()
const text = useCycleText()
const toast = useToast()
const segments = ref<Segmentation[]>([])
fetchSegmentations({ per_page: 100, sort: 'position', 'filter[type]': 'cycle_target' }).then(page => { segments.value = page.items })

const NONE = 'none'
const detail = ref<CycleRequest | null>(null)
const segment = ref<string | number>(NONE)
const refusing = ref(false)
const reason = ref('')
const reasonError = ref('')
const busy = ref(false)

watch(() => [props.request?.id, props.refuseIds] as const, async () => {
  detail.value = null
  reason.value = ''
  reasonError.value = ''
  refusing.value = !props.request
  if (!props.request) return
  try {
    const id = props.request.id
    const loaded = await fetchCycleRequest(id)
    if (props.request?.id !== id) return
    detail.value = loaded
    segment.value = loaded.segment?.id ?? NONE
  }
  catch {
    toast.error(t('studio.list.toast.failed'))
  }
}, { immediate: true })

const ids = computed(() => (props.request ? [props.request.id] : props.refuseIds ?? []))
const adding = computed(() => detail.value?.action === 'add')
const segmentOptions = computed(() => [
  { value: NONE, label: t('cycles.segment.none') },
  ...[...segments.value].sort((a, b) => a.position - b.position).map(item => ({ value: item.id, label: item.name })),
])
const toDo = computed(() => (segment.value === NONE ? 0 : detail.value?.to_do_by_segment?.find(row => row.segmentation_id === Number(segment.value))?.to_do ?? 0))
const title = computed(() => (props.request ? t(`cycles.requests.panel.title.${props.request.action}`) : t('cycles.requests.refuseTitle', { n: n(ids.value.length) }, ids.value.length)))

async function accept() {
  busy.value = true
  try {
    const chosen = segment.value === NONE ? null : Number(segment.value)
    const changed = adding.value && chosen !== (detail.value?.segment?.id ?? null)
    const body = await acceptCycleRequests({ ids: ids.value, ...(changed ? { segmentation_id: chosen } : {}) })
    open.value = false
    emit('decided', body.meta.summary)
  }
  catch (error) {
    toast.error(errorMessage(error) ?? t('studio.list.toast.failed'))
  }
  finally {
    busy.value = false
  }
}
async function refuse() {
  if (!reason.value.trim()) {
    reasonError.value = t('users.add.required')
    return
  }
  busy.value = true
  try {
    const body = await refuseCycleRequests({ ids: ids.value, reason: reason.value.trim() })
    toast.success(t('cycles.requests.refused', { n: n(body.meta.decided) }, body.meta.decided))
    open.value = false
    emit('decided', [])
  }
  catch (error) {
    toast.error(errorMessage(error) ?? t('studio.list.toast.failed'))
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <DlRecordPanel v-model:open="open" :title="title" :description="request?.user?.full_name">
    <div class="flex flex-col gap-3.5">
      <template v-if="request">
        <DlSkeleton v-if="!detail" class="h-40 rounded-2xl" />
        <template v-else>
          <dl class="grid grid-cols-[110px_1fr] gap-x-2.5 gap-y-2 text-[13px]">
            <dt class="text-dl-muted">{{ t('cycles.pros.professional') }}</dt>
            <dd>
              <strong class="font-semibold">{{ detail.professional?.name }}</strong>
              <small class="block text-xs text-dl-muted">{{ [detail.professional ? text.kind(detail.professional.type) : null, detail.professional?.commune].filter(Boolean).join(' · ') }}</small>
            </dd>
            <template v-if="detail.reason"><dt class="text-dl-muted">{{ t('cycles.requests.columns.reason') }}</dt><dd>{{ detail.reason }}</dd></template>
            <dt class="text-dl-muted">{{ t('cycles.title') }}</dt>
            <dd>{{ (detail.cycles ?? []).map(cycle => text.period(cycle.start_date, cycle.end_date)).join(' · ') || '—' }}</dd>
          </dl>
          <div v-if="adding" class="flex flex-col gap-1.5">
            <DlSelect v-model="segment" :label="t('cycles.pros.segment')" :options="segmentOptions" :disabled="refusing" />
            <span class="text-xs text-dl-muted">
              {{ t('cycles.requests.panel.toDo', { n: n(toDo) }, toDo) }}
              <template v-if="(detail.segment?.id ?? NONE) !== segment"> · {{ t('cycles.requests.panel.proposed', { segment: detail.segment?.name ?? t('cycles.segment.none') }) }}</template>
            </span>
          </div>
          <p v-if="adding && detail.in_territory === false" class="rounded-xl bg-dl-pending/10 px-3 py-2 text-[12.5px] text-dl-pending">{{ t('cycles.requests.flags.leftTerritory') }}</p>
          <p v-if="detail.visits" class="rounded-xl px-3 py-2 text-[12.5px]" :class="adding ? 'bg-dl-mist text-dl-body' : 'bg-dl-pending/10 text-dl-pending'">
            {{ t(`cycles.requests.panel.visits.${detail.action}`, { n: n(detail.visits) }, detail.visits) }}
          </p>
        </template>
      </template>
      <form v-if="refusing" id="cycle-request-refuse" class="flex flex-col gap-1.5" @submit.prevent="refuse">
        <DlTextarea v-model="reason" :label="t('cycles.requests.refuseReason')" :rows="3" :error="reasonError" />
        <span class="text-xs text-dl-muted">{{ t('cycles.requests.refuseHint') }}</span>
      </form>
    </div>
    <template #footer>
      <template v-if="refusing">
        <DlButton variant="ghost" @click="request ? refusing = false : open = false">{{ t('common.actions.cancel') }}</DlButton>
        <DlButton type="submit" form="cycle-request-refuse" variant="danger" class="ms-auto" :loading="busy">{{ t('cycles.requests.refuse') }}</DlButton>
      </template>
      <template v-else>
        <DlButton variant="outline" icon="tabler-x" :disabled="!detail" @click="refusing = true">{{ t('cycles.requests.refuse') }}</DlButton>
        <DlButton variant="primary" icon="tabler-check" class="ms-auto" :disabled="!detail" :loading="busy" @click="accept">{{ t('cycles.requests.accept') }}</DlButton>
      </template>
    </template>
  </DlRecordPanel>
</template>
