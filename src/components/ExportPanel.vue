<script setup lang="ts" generic="T">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import DlButton from '@/components/DlButton.vue'
import DlIcon from '@/components/DlIcon.vue'
import DlRecordPanel from '@/components/DlRecordPanel.vue'
import DlSwitch from '@/components/DlSwitch.vue'
import { exportToXlsx } from '@/composables/exportXlsx'
import { buildRows, loadHidden, saveHidden, type ExportColumn, type ExportReader } from '@/composables/useExport'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'

// « Exporter » on a list (docs/api/exports.md): the person chooses the columns (kept per list in the browser), the
// rows are read with the list's filters, then the file downloads. Mockup: docs/design/lab-mockups/Exports.html (2–4)
const props = defineProps<{
  title: string
  /** Stable name of the list, for the remembered choice: 'orders', 'visits'… */
  list: string
  columns: ExportColumn<T>[]
  read: ExportReader<T>
  fileName: string
  sheetName: string
  /** The list's filters in one line, and its row count when the screen knows it. */
  summary?: string
  count?: number | null
  /** False while a field of the panel (the visits' month) is missing. */
  ready?: boolean
}>()
const open = defineModel<boolean>('open', { default: false })
const { t, n } = useI18n()
const toast = useToast()
const auth = useAuthStore()

const hidden = ref<string[]>([])
watch(open, (value) => {
  if (value) {
    hidden.value = loadHidden(props.list, auth.user?.id)
    state.value = 'choose'
  }
  else {
    controller?.abort()
  }
}, { immediate: true })
const isOn = (key: string) => !hidden.value.includes(key)
function toggle(key: string, on: boolean) {
  hidden.value = on ? hidden.value.filter(item => item !== key) : [...hidden.value, key]
}
const chosen = computed(() => props.columns.filter(column => isOn(column.key)).length)
function setAll(on: boolean) {
  hidden.value = on ? [] : props.columns.map(column => column.key)
}

const state = ref<'choose' | 'reading' | 'done'>('choose')
const done = ref(0)
const total = ref(0)
let controller: AbortController | null = null
async function run() {
  saveHidden(props.list, auth.user?.id, hidden.value)
  controller = new AbortController()
  state.value = 'reading'
  done.value = 0
  total.value = props.count ?? 0
  try {
    const rows = await props.read((read, all) => { done.value = read; total.value = all }, controller.signal)
    await exportToXlsx(buildRows(rows, props.columns, isOn), props.fileName, props.sheetName)
    done.value = rows.length
    state.value = 'done'
  }
  catch (error) {
    state.value = 'choose'
    if (!(error instanceof DOMException && error.name === 'AbortError')) toast.error(t('studio.list.toast.failed'))
  }
}
function stop() {
  controller?.abort()
  state.value = 'choose'
}
const percent = computed(() => (total.value ? Math.min(100, Math.round(done.value / total.value * 100)) : 0))
</script>

<template>
  <DlRecordPanel v-model:open="open" :title="title" :description="summary">
    <div v-if="state === 'choose'" class="flex flex-col gap-4">
      <slot name="fields" />
      <p v-if="count != null" class="flex items-start gap-2 rounded-xl bg-dl-mist px-3 py-2.5 text-[12.5px] text-dl-muted">
        <DlIcon icon="tabler-info-circle" :size="16" class="mt-px shrink-0" />
        <span>{{ t('export.rows', { count: n(count) }, count) }}</span>
      </p>
      <section class="rounded-2xl border border-dl-line">
        <header class="flex flex-wrap items-center gap-2 border-b border-dl-line-soft px-3 py-2.5 text-[13px]">
          <strong class="flex-1 text-sm">{{ t('export.columns') }}</strong>
          <span class="text-dl-muted">{{ t('export.chosen', { on: chosen, all: columns.length }) }}</span>
          <button type="button" class="font-semibold text-dl-cobalt hover:underline" @click="setAll(true)">{{ t('export.all') }}</button>
          <button type="button" class="font-semibold text-dl-cobalt hover:underline" @click="setAll(false)">{{ t('export.none') }}</button>
        </header>
        <ul class="flex flex-col px-3 py-1">
          <li v-for="column in columns" :key="column.key" class="flex min-h-9 items-center border-b border-dl-line-soft last:border-b-0">
            <!-- The whole row is the switch: the name first, the switch at the end. -->
            <DlSwitch
              :model-value="isOn(column.key)"
              :label="column.label"
              class="w-full flex-row-reverse justify-between py-1.5 font-normal"
              :class="isOn(column.key) ? '' : 'text-dl-muted'"
              @update:model-value="toggle(column.key, $event)"
            />
          </li>
        </ul>
      </section>
    </div>

    <div v-else-if="state === 'reading'" class="flex flex-col gap-3 py-4">
      <strong class="text-[15px]">{{ t('export.reading') }}</strong>
      <div class="h-2.5 overflow-hidden rounded-full bg-dl-line-soft" role="progressbar" :aria-valuenow="percent" aria-valuemin="0" aria-valuemax="100">
        <i class="block h-full rounded-full bg-dl-ink transition-[width]" :style="{ width: `${percent}%` }" />
      </div>
      <span class="text-[13px] text-dl-body">{{ t('export.progress', { done: n(done), total: n(total) }) }}</span>
      <p class="flex items-start gap-2 rounded-xl bg-dl-mist px-3 py-2.5 text-[12.5px] text-dl-muted">
        <DlIcon icon="tabler-info-circle" :size="16" class="mt-px shrink-0" />
        <span>{{ t('export.keepOpen') }}</span>
      </p>
    </div>

    <div v-else class="flex flex-col items-start gap-3 py-4">
      <span class="rounded-full bg-dl-signal-soft px-2.5 py-1 text-xs font-semibold text-dl-fg">{{ t('export.done') }}</span>
      <strong class="text-[15px]">{{ t('export.downloaded', { file: `${fileName}.xlsx` }) }}</strong>
      <span class="text-[13px] text-dl-muted">{{ t('export.doneHint', { count: n(done) }, done) }}</span>
    </div>

    <template #footer>
      <template v-if="state === 'choose'">
        <DlButton variant="ghost" @click="open = false">{{ t('common.actions.cancel') }}</DlButton>
        <DlButton variant="dark" icon="tabler-file-spreadsheet" class="ms-auto" :disabled="!chosen || ready === false" @click="run">
          {{ t('export.submit', { count: chosen }, chosen) }}
        </DlButton>
      </template>
      <DlButton v-else-if="state === 'reading'" variant="outline" @click="stop">{{ t('export.stop') }}</DlButton>
      <DlButton v-else variant="dark" @click="open = false">{{ t('common.actions.close') }}</DlButton>
    </template>
  </DlRecordPanel>
</template>
