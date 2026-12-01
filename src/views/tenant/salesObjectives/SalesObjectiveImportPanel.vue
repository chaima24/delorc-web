<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage } from '@/api/errors'
import { checkSalesImport, runSalesImport, type SalesImportResult, type SalesImportRow } from '@/api/tenant/salesObjectives'
import DlButton from '@/components/DlButton.vue'
import DlIcon from '@/components/DlIcon.vue'
import DlRecordPanel from '@/components/DlRecordPanel.vue'
import { exportToXlsx } from '@/composables/exportXlsx'
import { useToast } from '@/composables/useToast'

// « Importer des objectifs » (docs/api/sales-objectives.md): the file is read here (Email, Produit, Mois, Boîtes); the API
// checks every row first; one error saves nothing. Then a summary, then the import. Mockup frames 4 to 6.
const emit = defineEmits<{ imported: [] }>()
const open = defineModel<boolean>('open', { default: false })
const { t, n } = useI18n()
const toast = useToast()

const MAX_ROWS = 5000
const FIELDS = ['email', 'product', 'month', 'boxes'] as const
type Field = typeof FIELDS[number]
/** A header as people write it: no case, no accents, no spaces. « Boîtes » → « boites ». */
const plain = (value: unknown) => String(value ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '')
const header = (field: Field) => t(`salesObjectives.import.columns.${field}`)
const ALIASES: Record<Field, string[]> = { email: ['email', 'e-mail', 'mail'], product: ['produit', 'product'], month: ['mois', 'month'], boxes: ['boites', 'boxes', 'quantite'] }

const fileName = ref('')
const rows = ref<SalesImportRow[]>([])
const fileError = ref('')
const result = ref<SalesImportResult | null>(null)
const busy = ref(false)
const dragging = ref(false)
const state = computed(() => (!result.value ? 'file' : result.value.errors.length ? 'errors' : 'ready'))

async function readFile(file?: File | null) {
  if (!file) return
  fileError.value = ''
  result.value = null
  try {
    const XLSX = await import('xlsx')
    const book = XLSX.read(await file.arrayBuffer(), { type: 'array' })
    // raw: numbers stay numbers (an Excel date arrives as a day number, read by the API).
    const grid = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[book.SheetNames[0] ?? '']!, { header: 1, raw: true, defval: '', blankrows: false })
    const titles = (grid[0] ?? []).map(plain)
    const at = Object.fromEntries(FIELDS.map(field => [field, titles.findIndex(title => title === plain(header(field)) || ALIASES[field].includes(title))])) as Record<Field, number>
    const missing = FIELDS.filter(field => at[field] < 0)
    if (missing.length) {
      fileError.value = t('salesObjectives.import.missingColumns', { columns: missing.map(header).join(', ') })
      return
    }
    rows.value = grid.slice(1)
      .map((cells, index) => ({ row: index + 2, ...Object.fromEntries(FIELDS.map(field => [field, cells[at[field]] ?? ''])) }) as SalesImportRow)
      .filter(row => FIELDS.some(field => String(row[field] ?? '').trim() !== ''))
    if (!rows.value.length) fileError.value = t('salesObjectives.import.empty')
    else if (rows.value.length > MAX_ROWS) fileError.value = t('salesObjectives.import.tooMany', { max: n(MAX_ROWS) })
    else {
      fileName.value = file.name
      await check()
    }
  }
  catch {
    fileError.value = t('salesObjectives.import.unreadable')
  }
}
function pick(event: Event) {
  void readFile((event.target as HTMLInputElement).files?.[0])
  ;(event.target as HTMLInputElement).value = ''
}
function onDrop(event: DragEvent) {
  dragging.value = false
  void readFile(event.dataTransfer?.files?.[0])
}

async function check() {
  busy.value = true
  try {
    result.value = await checkSalesImport(rows.value)
  }
  catch (failure) {
    toast.error(errorMessage(failure) ?? t('studio.list.toast.failed'))
  }
  finally {
    busy.value = false
  }
}
async function run() {
  busy.value = true
  try {
    const done = await runSalesImport(rows.value)
    toast.success(t('salesObjectives.import.done', { added: n(done.counts.added), updated: n(done.counts.updated), removed: n(done.counts.removed) }))
    emit('imported')
    open.value = false
  }
  catch (failure) {
    // Something changed since the check: the API answers the new errors with a 422.
    const answer = (failure as { response?: { status?: number; data?: { data?: SalesImportResult } } }).response
    if (answer?.status === 422 && answer.data?.data?.errors) result.value = answer.data.data
    else toast.error(errorMessage(failure) ?? t('studio.list.toast.failed'))
  }
  finally {
    busy.value = false
  }
}
function again() {
  result.value = null
  rows.value = []
  fileName.value = ''
}
function template() {
  void exportToXlsx([{ [header('email')]: 'k.saadi@demo.dz', [header('product')]: 'Cardiozen 5 mg, 30 cp', [header('month')]: '2026-12', [header('boxes')]: 600 }], t('salesObjectives.import.templateName'), t('salesObjectives.title'))
}
</script>

<template>
  <DlRecordPanel v-model:open="open" :title="t('salesObjectives.import.title')" :description="fileName ? t('salesObjectives.import.fileRows', { file: fileName, count: n(rows.length) }, rows.length) : t('salesObjectives.import.subtitle')">
    <div v-if="state === 'file'" class="flex flex-col gap-4">
      <label
        class="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-4 py-7 text-center text-[13.5px]"
        :class="dragging ? 'border-dl-cobalt bg-dl-mist' : 'border-dl-line'"
        @dragover.prevent="dragging = true" @dragleave="dragging = false" @drop.prevent="onDrop"
      >
        <DlIcon icon="tabler-file-spreadsheet" :size="28" />
        <strong>{{ t('salesObjectives.import.drop') }}</strong>
        <span class="text-xs text-dl-muted">{{ t('salesObjectives.import.dropHint', { max: n(MAX_ROWS) }) }}</span>
        <input type="file" accept=".xlsx,.xls,.csv" class="sr-only" @change="pick">
      </label>
      <p v-if="fileError" role="alert" class="rounded-xl bg-dl-rejected/10 px-3 py-2.5 text-[13px] text-dl-rejected">{{ fileError }}</p>
      <div class="flex flex-col gap-1.5">
        <strong class="text-[13px]">{{ t('salesObjectives.import.expected') }}</strong>
        <div class="grid grid-cols-4 overflow-hidden rounded-xl border border-dl-line text-[12.5px]">
          <span v-for="field in FIELDS" :key="field" class="bg-dl-mist px-2.5 py-1.5 font-bold">{{ header(field) }}</span>
          <span class="truncate px-2.5 py-1.5">k.saadi@demo.dz</span><span class="px-2.5 py-1.5">Cardiozen 5 mg, 30 cp</span><span class="px-2.5 py-1.5">2026-12</span><span class="px-2.5 py-1.5">600</span>
        </div>
      </div>
      <button type="button" class="inline-flex items-center gap-1.5 self-start text-[13px] font-semibold text-dl-cobalt hover:underline" @click="template">
        <DlIcon icon="tabler-download" :size="16" />{{ t('salesObjectives.import.template') }}
      </button>
      <p class="rounded-xl bg-dl-mist px-3 py-2.5 text-[12.5px] text-dl-muted">{{ t('salesObjectives.import.rules') }}</p>
    </div>

    <div v-else-if="state === 'errors' && result" class="flex flex-col gap-3">
      <p role="alert" class="rounded-xl bg-dl-rejected/10 px-3 py-2.5 text-[13px] text-dl-rejected">
        <strong>{{ t('salesObjectives.import.errorsTitle', { count: n(result.errors.length) }, result.errors.length) }}</strong>
        {{ t('salesObjectives.import.errorsText') }}
      </p>
      <ul class="flex flex-col rounded-2xl border border-dl-rejected/40">
        <li v-for="(error, index) in result.errors" :key="index" class="grid grid-cols-[72px_84px_1fr] gap-2 border-b border-dl-line-soft px-3 py-2 text-[13px] last:border-b-0">
          <span>{{ t('salesObjectives.import.row', { row: error.row }) }}</span>
          <strong class="text-dl-rejected">{{ header(error.field) }}</strong>
          <span>{{ error.message }}</span>
        </li>
      </ul>
    </div>

    <div v-else-if="result" class="flex flex-col gap-3 text-sm">
      <p class="rounded-xl bg-dl-signal-soft px-3 py-2.5 text-[13px]"><strong>{{ t('salesObjectives.import.okTitle') }}</strong> {{ t('salesObjectives.import.okText') }}</p>
      <dl class="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2">
        <template v-for="key in (['added', 'updated', 'removed', 'people', 'products', 'months'] as const)" :key="key">
          <dt class="text-dl-muted">{{ t(`salesObjectives.import.counts.${key}`) }}</dt><dd class="font-bold tabular-nums">{{ n(result.counts[key]) }}</dd>
        </template>
      </dl>
    </div>

    <template #footer>
      <DlButton variant="ghost" @click="state === 'file' ? (open = false) : again()">{{ state === 'file' ? t('common.actions.cancel') : t('salesObjectives.import.other') }}</DlButton>
      <DlButton v-if="state === 'ready'" variant="dark" class="ms-auto" :loading="busy" @click="run">{{ t('salesObjectives.import.run', { count: n(rows.length) }, rows.length) }}</DlButton>
      <span v-else-if="busy" class="ms-auto text-[13px] text-dl-muted">{{ t('salesObjectives.import.checking') }}</span>
    </template>
  </DlRecordPanel>
</template>
