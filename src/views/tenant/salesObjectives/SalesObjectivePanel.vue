<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, fieldErrors } from '@/api/errors'
import { deleteSalesObjective, fetchSalesObjective, updateSalesObjective, type SalesObjective } from '@/api/tenant/salesObjectives'
import DlButton from '@/components/DlButton.vue'
import DlInput from '@/components/DlInput.vue'
import DlRecordPanel from '@/components/DlRecordPanel.vue'
import DlSkeleton from '@/components/DlSkeleton.vue'
import { useConfirm } from '@/composables/useConfirm'
import { useToast } from '@/composables/useToast'
import { useSalesText } from './salesDisplay'

// A line beside the list: what was achieved, by order status; its boxes changed or the line deleted (with the right);
// its history. Mockup frame 2.
const props = defineProps<{ lineId: number }>()
const emit = defineEmits<{ changed: [] }>()
const open = defineModel<boolean>('open', { default: false })
const { t, n } = useI18n()
const toast = useToast()
const { confirm } = useConfirm()
const text = useSalesText()

const line = ref<SalesObjective | null>(null)
const boxes = ref<number | string | null>(null)
const error = ref('')
const saving = ref(false)
async function load() {
  line.value = null
  try {
    line.value = await fetchSalesObjective(props.lineId)
    boxes.value = line.value.boxes
  }
  catch (failure) {
    toast.error(errorMessage(failure) ?? t('studio.list.toast.failed'))
  }
}
watch(() => props.lineId, load, { immediate: true })

async function save() {
  if (!line.value) return
  saving.value = true
  error.value = ''
  try {
    line.value = await updateSalesObjective(line.value.id, Number(boxes.value))
    toast.success(t('studio.list.toast.saved'))
    emit('changed')
  }
  catch (failure) {
    error.value = fieldErrors(failure).boxes ?? ''
    if (!error.value) toast.error(errorMessage(failure) ?? t('studio.list.toast.failed'))
  }
  finally {
    saving.value = false
  }
}
async function remove() {
  if (!line.value) return
  const ok = await confirm({
    title: t('salesObjectives.panel.deleteTitle'),
    text: t('salesObjectives.panel.deleteText', { person: line.value.user?.full_name, product: line.value.product?.name, month: text.month(line.value.month) }),
    confirmButtonText: t('common.actions.delete'),
    icon: 'warning',
  })
  if (!ok) return
  try {
    await deleteSalesObjective(line.value.id)
    toast.success(t('studio.list.toast.deleted'))
    open.value = false
    emit('changed')
  }
  catch (failure) {
    toast.error(errorMessage(failure) ?? t('studio.list.toast.failed'))
  }
}
const historyLine = (entry: NonNullable<SalesObjective['history']>[number]) => {
  const before = entry.old?.boxes
  const after = entry.new?.boxes
  const what = before == null ? t('salesObjectives.history.set', { boxes: n(after ?? 0) })
    : after == null ? t('salesObjectives.history.removed')
      : t('salesObjectives.history.changed', { before: n(before), after: n(after) })
  return `${text.date(entry.at)} · ${entry.by ?? '—'} : ${what}${entry.event === 'imported' ? ` (${t('salesObjectives.history.import')})` : ''}`
}
</script>

<template>
  <DlRecordPanel v-model:open="open" :title="line?.product?.name ?? t('salesObjectives.title')" :description="line ? `${line.user?.full_name} · ${line.user?.team ?? ''} · ${text.month(line.month)}` : undefined">
    <div v-if="!line" class="flex flex-col gap-3"><DlSkeleton v-for="i in 4" :key="i" class="h-8 rounded-xl" /></div>
    <div v-else class="flex flex-col gap-4 text-sm">
      <dl class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2">
        <dt class="text-dl-muted">{{ t('salesObjectives.columns.target') }}</dt><dd class="font-bold tabular-nums">{{ t('salesObjectives.panel.boxes', { count: n(line.boxes) }, line.boxes) }}</dd>
        <dt class="text-dl-muted">{{ t('salesObjectives.columns.achieved') }}</dt><dd class="font-bold tabular-nums">{{ t('salesObjectives.panel.boxes', { count: n(line.achieved) }, line.achieved) }} · {{ n(line.percent) }} %</dd>
        <template v-for="part in (['validated', 'invoiced', 'in_progress'] as const)" :key="part">
          <dt class="text-dl-muted">{{ t(`salesObjectives.panel.${part}`) }}</dt>
          <dd class="tabular-nums">{{ n(line.achieved_detail?.[part].boxes ?? 0) }} ({{ t('salesObjectives.panel.orders', { count: n(line.achieved_detail?.[part].orders ?? 0) }, line.achieved_detail?.[part].orders ?? 0) }})</dd>
        </template>
      </dl>
      <DlInput v-if="line.can?.update" v-model="boxes" type="number" :label="t('salesObjectives.fields.boxes')" :error="error" />
      <section v-if="line.history?.length" class="flex flex-col gap-1.5">
        <strong class="text-[13px]">{{ t('salesObjectives.panel.history') }}</strong>
        <p v-for="(entry, index) in line.history" :key="index" class="text-xs text-dl-muted">{{ historyLine(entry) }}</p>
      </section>
    </div>
    <template v-if="line && (line.can?.update || line.can?.delete)" #footer>
      <DlButton v-if="line.can?.delete" variant="ghost" icon="tabler-trash" @click="remove">{{ t('common.actions.delete') }}</DlButton>
      <DlButton v-if="line.can?.update" variant="dark" class="ms-auto" :loading="saving" :disabled="Number(boxes) === line.boxes" @click="save">{{ t('common.actions.save') }}</DlButton>
    </template>
  </DlRecordPanel>
</template>
