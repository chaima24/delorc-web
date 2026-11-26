<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage } from '@/api/errors'
import { planBulk, previewBulk, type BulkPreview } from '@/api/tenant/visitBulk'
import DlButton from '@/components/DlButton.vue'
import DlDatePicker from '@/components/DlDatePicker.vue'
import DlIcon from '@/components/DlIcon.vue'
import DlInput from '@/components/DlInput.vue'
import DlRecordPanel from '@/components/DlRecordPanel.vue'
import DlSelect from '@/components/DlSelect.vue'
import DlSkeleton from '@/components/DlSkeleton.vue'
import { useToast } from '@/composables/useToast'
import { useVisitText } from './visitDisplay'

// « Planifier le … »: the ticked professionals or a tour onto one day (docs/api/visit-bulk-planning.md). The API
// previews (nothing written): what will be planned, warned or skipped and why, with the hours; the person unticks
// lines, then confirms once (the weekend too). Mockup: docs/design/visits-mockups/BulkPlanning.html (frames 2–4, 6)
const props = defineProps<{ userId: number | null; hcpIds?: number[]; tourId?: number | null; source: string }>()
const emit = defineEmits<{ planned: [] }>()
const open = defineModel<boolean>('open', { default: false })
const date = defineModel<string>('date', { required: true })
const { t, n } = useI18n()
const toast = useToast()
const text = useVisitText()

const STEPS = [10, 15, 20, 30, 45, 60, 90]
const stepOptions = computed(() => STEPS.map(value => ({ value, label: t('visits.bulk.minutes', { n: value }) })))
const preview = ref<BulkPreview | null>(null)
const start = ref<string>('')
const stepMinutes = ref<number | string>(30)
/** Professionals the person unticked: not sent when confirming. */
const unticked = ref(new Set<number>())
const loading = ref(false)
const saving = ref(false)
let first = true

let request = 0
async function load() {
  const current = ++request
  loading.value = true
  try {
    const body = await previewBulk({
      user_id: props.userId ?? undefined,
      date: date.value,
      ...(props.tourId ? { tour_id: props.tourId } : { hcp_ids: props.hcpIds ?? [] }),
      // The first time, the lab's values; then what the person typed (empty = no hours).
      ...(first ? {} : { start_time: start.value || null, step_minutes: Number(stepMinutes.value) }),
    })
    if (current !== request) return
    if (first) {
      start.value = body.start_time ?? ''
      stepMinutes.value = body.step_minutes
      first = false
    }
    preview.value = body
  }
  catch (error) {
    toast.error(errorMessage(error) ?? t('studio.list.toast.failed'))
  }
  finally {
    if (current === request) loading.value = false
  }
}
watch(open, (value) => {
  if (!value) return
  first = true
  preview.value = null
  unticked.value = new Set()
  load()
}, { immediate: true })
watch([date, () => props.tourId, () => props.hcpIds], () => { if (open.value) { unticked.value = new Set(); load() } })

const kept = computed(() => (preview.value?.rows ?? []).filter(row => row.state !== 'skip' && !unticked.value.has(row.hcp.id)))
/** The hours as they will be once lines are unticked: the kept ones follow each other with no gap. */
function timeOf(id: number): string | null {
  if (!start.value) return null
  const index = kept.value.findIndex(row => row.hcp.id === id)
  if (index < 0) return null
  const [h, m] = start.value.split(':').map(Number)
  const minutes = (h ?? 0) * 60 + (m ?? 0) + index * Number(stepMinutes.value)
  return minutes >= 24 * 60 ? null : `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}
function toggle(id: number) {
  const next = new Set(unticked.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  unticked.value = next
}
const reasonText = (row: BulkPreview['rows'][number]) => (row.reason ? t(`visits.bulk.reason.${row.reason}`, { left: row.left ?? 0, toDo: row.to_do ?? 0 }) : '')

async function confirm() {
  if (!preview.value) return
  saving.value = true
  try {
    const body = await planBulk({
      user_id: props.userId ?? undefined,
      date: date.value,
      hcp_ids: kept.value.map(row => row.hcp.id),
      start_time: start.value || null,
      step_minutes: Number(stepMinutes.value),
      confirm_weekend: preview.value.day.weekend,
    })
    const skipped = body.skipped.length
    toast.success(skipped
      ? t('visits.bulk.doneSkipped', { n: n(body.data.length), day: text.dayLong(date.value), skipped: n(skipped) }, body.data.length)
      : t('visits.bulk.done', { n: n(body.data.length), day: text.dayLong(date.value) }, body.data.length))
    open.value = false
    emit('planned')
  }
  catch (error) {
    toast.error(errorMessage(error) ?? t('studio.list.toast.failed'))
    load()
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <DlRecordPanel v-model:open="open" :title="t('visits.bulk.title', { day: text.dayLong(date) })" :description="source">
    <div class="flex flex-col gap-3.5">
      <DlDatePicker v-model="date" :label="t('visits.bulk.day')" />

      <DlSkeleton v-if="!preview" class="h-48 rounded-2xl" />
      <template v-else>
        <p v-if="preview.day.refused" class="flex gap-2 rounded-xl bg-dl-rejected/8 px-3 py-2.5 text-[13px] text-dl-rejected">
          <DlIcon icon="tabler-alert-triangle" :size="16" class="mt-px shrink-0" />
          <span><strong>{{ t('visits.bulk.refused') }}</strong> {{ preview.day.refused.message }}</span>
        </p>
        <template v-else>
          <div class="grid grid-cols-3 gap-2">
            <div class="flex flex-col rounded-2xl bg-dl-signal-soft px-3 py-2 text-xs"><b class="font-display text-[22px] text-dl-fg">{{ n(kept.length) }}</b>{{ t('visits.bulk.count.plan') }}</div>
            <div class="flex flex-col rounded-2xl bg-dl-pending/8 px-3 py-2 text-xs text-dl-pending"><b class="font-display text-[22px]">{{ n(preview.counts.warn) }}</b>{{ t('visits.bulk.count.warn') }}</div>
            <div class="flex flex-col rounded-2xl bg-dl-mist px-3 py-2 text-xs"><b class="font-display text-[22px] text-dl-fg">{{ n(preview.counts.skip) }}</b>{{ t('visits.bulk.count.skip') }}</div>
          </div>
          <div class="grid grid-cols-2 gap-2.5">
            <DlInput v-model="start" type="time" :label="t('visits.bulk.start')" @change="load" />
            <DlSelect v-model="stepMinutes" :label="t('visits.bulk.step')" :options="stepOptions" :disabled="!start" />
          </div>
          <p class="-mt-1.5 text-xs text-dl-muted">{{ t('visits.bulk.hoursHint') }}</p>
          <p v-if="preview.day.weekend" class="flex gap-2 rounded-xl bg-dl-pending/8 px-3 py-2.5 text-[12.5px] text-dl-pending">
            <DlIcon icon="tabler-alert-triangle" :size="16" class="mt-px shrink-0" />{{ t('visits.bulk.weekend', { day: text.dayLong(date) }) }}
          </p>
          <p v-if="preview.day.after_deadline" class="rounded-xl bg-dl-mist px-3 py-2 text-[12.5px] text-dl-body">{{ t('visits.bulk.afterDeadline') }}</p>
        </template>

        <ul class="flex flex-col" :class="loading && 'opacity-60'">
          <li v-for="(row, index) in preview.rows" :key="`${row.hcp.id}-${index}`" class="flex items-center gap-2 border-b border-dl-line-soft py-1.5 text-[13px]">
            <input
              type="checkbox"
              class="h-[18px] w-[18px] shrink-0 accent-dl-ink"
              :checked="row.state !== 'skip' && !unticked.has(row.hcp.id)"
              :disabled="row.state === 'skip'"
              :aria-label="row.hcp.name"
              @change="toggle(row.hcp.id)"
            >
            <span class="w-11 shrink-0 tabular-nums text-dl-muted">{{ row.state === 'skip' ? '—' : (timeOf(row.hcp.id) ?? '') }}</span>
            <i class="h-[9px] w-[9px] shrink-0 rounded-[3px]" :style="{ background: row.hcp.segment?.color ?? 'rgb(var(--dl-line))' }" />
            <span class="min-w-0 flex-1 truncate" :class="row.state === 'skip' && 'text-dl-muted line-through'">
              <strong class="font-semibold">{{ row.hcp.name }}</strong> <small class="text-xs text-dl-muted">{{ row.hcp.speciality ?? t(`hcps.types.${row.hcp.type}`) }}</small>
            </span>
            <span v-if="row.reason" class="shrink-0 text-[11.5px]" :class="row.state === 'skip' ? 'text-dl-rejected' : 'text-dl-pending'">{{ reasonText(row) }}</span>
          </li>
        </ul>
        <p v-if="!preview.day.refused" class="text-xs text-dl-muted">{{ t('visits.bulk.untickHint', { canal: preview.canal?.name ?? '—' }) }}</p>
      </template>
    </div>
    <template #footer>
      <DlButton variant="ghost" @click="open = false">{{ t('common.actions.cancel') }}</DlButton>
      <DlButton variant="primary" icon="tabler-check" class="ms-auto" :loading="saving" :disabled="!preview || !!preview.day.refused || !kept.length || loading" @click="confirm">
        {{ t('visits.bulk.confirm', { n: n(kept.length) }, kept.length) }}
      </DlButton>
    </template>
  </DlRecordPanel>
</template>
