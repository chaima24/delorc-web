<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage } from '@/api/errors'
import { checkImport, runImport, type ImportList, type ImportResult, type ImportRow } from '@/api/tenant/imports'
import DlButton from '@/components/DlButton.vue'
import DlIcon from '@/components/DlIcon.vue'
import DlRecordPanel from '@/components/DlRecordPanel.vue'
import DlSwitch from '@/components/DlSwitch.vue'
import { exportToXlsx } from '@/composables/exportXlsx'
import { useToast } from '@/composables/useToast'
import { roleLabel } from '@/views/tenant/settings/shared/lookups'

/** One column of the file: its key for the API, whether it must be filled, and the template's example. */
export interface ImportColumn { key: string; required?: boolean; example: string | number }

/**
 * « Importer » of a lab list (docs/api/lab-imports.md, mockup studio-mockups/LabImports.html): the file is read here, the
 * API checks every row first and one error saves nothing; then a summary, then the import. Texts: `imports.{list}.*`.
 * Example: Produits, 124 rows → « 3 lignes à corriger » or « 120 ajoutés, 4 modifiés ».
 */
const props = defineProps<{
  list: ImportList
  columns: ImportColumn[]
  /** The counts shown before importing, in order (added, updated, unchanged, brands…). */
  summary: string[]
  /** Users: the « Envoyer le lien d'accès aux nouveaux » switch. */
  accessSwitch?: boolean
}>()
const emit = defineEmits<{ imported: [] }>()
const open = defineModel<boolean>('open', { default: false })
const { t, n } = useI18n()
const toast = useToast()

const MAX_ROWS = 5000
/** A header as people write it: no case, no accents, no spaces. « Téléphone » → « telephone ». */
const plain = (value: unknown) => String(value ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[\s_*]+/g, '')
const text = (key: string, params: Record<string, unknown> = {}, plural?: number) =>
  plural === undefined ? t(`imports.${props.list}.${key}`, params) : t(`imports.${props.list}.${key}`, params, plural)
const header = (key: string) => (key === 'rows' ? t('imports.file') : text(`columns.${key}`))

const fileName = ref('')
const rows = ref<ImportRow[]>([])
const fileError = ref('')
const result = ref<ImportResult | null>(null)
const busy = ref(false)
const dragging = ref(false)
const sendAccess = ref(false)
const state = computed(() => (!result.value ? 'file' : result.value.errors.length ? 'errors' : 'ready'))
const added = computed(() => Number(result.value?.counts.added ?? 0))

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
    const at = Object.fromEntries(props.columns.map(({ key }) => [key, titles.findIndex(title => title === plain(header(key)) || title === plain(key))]))
    const missing = props.columns.filter(column => column.required && at[column.key]! < 0)
    if (missing.length) {
      fileError.value = t('imports.missingColumns', { columns: missing.map(column => header(column.key)).join(', ') })
      return
    }
    rows.value = grid.slice(1)
      .map((cells, index): ImportRow => ({ row: index + 2, ...Object.fromEntries(props.columns.map(({ key }) => [key, at[key]! < 0 ? '' : cells[at[key]!] ?? ''])) }))
      .filter(row => props.columns.some(({ key }) => String(row[key] ?? '').trim() !== ''))
    if (!rows.value.length) fileError.value = t('imports.empty')
    else if (rows.value.length > MAX_ROWS) fileError.value = t('imports.tooMany', { max: n(MAX_ROWS) })
    else {
      fileName.value = file.name
      await check()
    }
  }
  catch {
    fileError.value = t('imports.unreadable')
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
    result.value = await checkImport(props.list, rows.value)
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
    const done = await runImport(props.list, rows.value, props.accessSwitch ? { send_access: sendAccess.value } : {})
    const counts = { added: n(Number(done.counts.added)), updated: n(Number(done.counts.updated)), sent: n(Number(done.counts.access_sent ?? 0)) }
    toast.success(props.accessSwitch && sendAccess.value ? t('imports.doneSent', counts) : t('imports.done', counts))
    emit('imported')
    open.value = false
    again()
  }
  catch (failure) {
    // Something changed since the check: the API answers the new errors with a 422.
    const answer = (failure as { response?: { status?: number; data?: { data?: ImportResult } } }).response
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
  sendAccess.value = false
}
function template() {
  const example = Object.fromEntries(props.columns.map(column => [header(column.key), column.example]))
  void exportToXlsx([example], text('templateName'), text('title'))
}
/** « VM 241 · Regional supervisor 38 ». */
function roles(value: unknown) {
  return Object.entries((value ?? {}) as Record<string, number>).map(([role, count]) => `${roleLabel(role)} ${n(count)}`).join(' · ')
}
</script>

<template>
  <DlRecordPanel v-model:open="open" :title="text('title')" :description="fileName ? t('imports.fileRows', { file: fileName, count: n(rows.length) }, rows.length) : text('subtitle')">
    <div v-if="state === 'file'" class="flex flex-col gap-4">
      <label
        class="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-4 py-6 text-center text-[13.5px]"
        :class="dragging ? 'border-dl-cobalt bg-dl-mist' : 'border-dl-line'"
        @dragover.prevent="dragging = true" @dragleave="dragging = false" @drop.prevent="onDrop"
      >
        <DlIcon icon="tabler-file-spreadsheet" :size="28" />
        <strong>{{ t('imports.drop') }}</strong>
        <span class="text-xs text-dl-muted">{{ t('imports.dropHint', { max: n(MAX_ROWS) }) }}</span>
        <input type="file" accept=".xlsx,.xls,.csv" class="sr-only" @change="pick">
      </label>
      <p v-if="fileError" role="alert" class="rounded-xl bg-dl-rejected/10 px-3 py-2.5 text-[13px] text-dl-rejected">{{ fileError }}</p>
      <div class="flex flex-col gap-1.5">
        <strong class="text-[13px]">{{ t('imports.expected') }} <span class="font-normal text-dl-muted">({{ t('imports.requiredHint') }})</span></strong>
        <dl class="flex flex-col overflow-hidden rounded-xl border border-dl-line text-[12.5px]">
          <div v-for="column in columns" :key="column.key" class="grid grid-cols-[130px_1fr] gap-2.5 border-b border-dl-line-soft px-2.5 py-1.5 last:border-b-0">
            <dt class="font-bold">{{ header(column.key) }}<span v-if="column.required" class="text-dl-rejected"> *</span></dt>
            <dd class="text-dl-muted">{{ text(`notes.${column.key}`) }}</dd>
          </div>
        </dl>
      </div>
      <button type="button" class="inline-flex items-center gap-1.5 self-start text-[13px] font-semibold text-dl-cobalt hover:underline" @click="template">
        <DlIcon icon="tabler-download" :size="16" />{{ t('imports.template') }}
      </button>
      <div v-if="accessSwitch" class="flex flex-col gap-1 rounded-2xl border border-dl-line p-3">
        <DlSwitch v-model="sendAccess" :label="t('imports.users.access')" />
        <p class="text-xs text-dl-muted">{{ t('imports.users.accessHint') }}</p>
      </div>
      <p class="rounded-xl bg-dl-mist px-3 py-2.5 text-[12.5px] text-dl-muted">{{ text('rules') }}</p>
    </div>

    <div v-else-if="state === 'errors' && result" class="flex flex-col gap-3">
      <p role="alert" class="rounded-xl bg-dl-rejected/10 px-3 py-2.5 text-[13px] text-dl-rejected">
        <strong>{{ t('imports.errorsTitle', { count: n(result.errors.length) }, result.errors.length) }}</strong>
        {{ t('imports.errorsText') }}
      </p>
      <ul class="flex flex-col rounded-2xl border border-dl-rejected/40">
        <li v-for="(error, index) in result.errors" :key="index" class="grid grid-cols-[64px_96px_1fr] gap-2 border-b border-dl-line-soft px-3 py-2 text-[13px] last:border-b-0">
          <span>{{ error.row ? t('imports.row', { row: error.row }) : '—' }}</span>
          <strong class="text-dl-rejected">{{ header(error.field) }}</strong>
          <span>{{ error.message }}</span>
        </li>
      </ul>
    </div>

    <div v-else-if="result" class="flex flex-col gap-3 text-sm">
      <p class="rounded-xl bg-dl-signal-soft px-3 py-2.5 text-[13px]"><strong>{{ t('imports.okTitle') }}</strong> {{ t('imports.okText') }}</p>
      <dl class="grid grid-cols-[170px_1fr] gap-x-4 gap-y-2">
        <template v-for="key in summary" :key="key">
          <dt class="text-dl-muted">{{ text(`counts.${key}`) }}</dt>
          <dd class="font-bold tabular-nums">{{ key === 'roles' ? roles(result.counts.roles) : n(Number(result.counts[key] ?? 0)) }}</dd>
        </template>
      </dl>
      <div v-if="accessSwitch" class="flex flex-col gap-1 rounded-2xl border border-dl-line p-3">
        <DlSwitch v-model="sendAccess" :label="t('imports.users.access')" />
        <p class="text-xs text-dl-muted">{{ sendAccess ? t('imports.users.willSend', { count: n(added) }, added) : t('imports.users.accessHint') }}</p>
      </div>
    </div>

    <template #footer>
      <DlButton variant="ghost" @click="state === 'file' ? (open = false) : again()">{{ state === 'file' ? t('common.actions.cancel') : t('imports.other') }}</DlButton>
      <DlButton v-if="state === 'ready'" variant="dark" class="ms-auto" :loading="busy" @click="run">{{ t('imports.run', { count: n(rows.length) }, rows.length) }}</DlButton>
      <span v-else-if="busy" class="ms-auto text-[13px] text-dl-muted">{{ t('imports.checking') }}</span>
    </template>
  </DlRecordPanel>
</template>
