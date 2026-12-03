<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import type { ListParams } from '@/api/tenant/geography'
import { HCO_TYPES, fetchHco, fetchHcoTypeCounts, fetchHcos, type Hco, type HcoType } from '@/api/tenant/hcos'
import DlBadge from '@/components/DlBadge.vue'
import DlButton from '@/components/DlButton.vue'
import ExportPanel from '@/components/ExportPanel.vue'
import DlDataList from '@/components/DlDataList.vue'
import DlIcon from '@/components/DlIcon.vue'
import DlInput from '@/components/DlInput.vue'
import DlPagination from '@/components/DlPagination.vue'
import DlSelect from '@/components/DlSelect.vue'
import { EXPORT_PAGE, exportFileName, readAllPages, type ExportColumn } from '@/composables/useExport'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { useHcpLookups } from '@/views/tenant/hcps/useHcpLookups'
import { STUDIO_DEFAULT_SORT, useAddedColumn, useStudioList } from '@/views/tenant/settings/shared/useStudioList'
import { today } from '@/views/tenant/users/userDisplay'
import HcoCreatePanel from './HcoCreatePanel.vue'
import HcoPanel from './HcoPanel.vue'
import { useHcoText } from './hcoForm'
import DlDateRangePicker from '@/components/DlDateRangePicker.vue'
import DlDatePicker from '@/components/DlDatePicker.vue'

// Professionals › Organisations (hospitals, clinics; departments are organisations with a parent).
// Type tabs with counts, search + filters, side panel to read and edit, 2-step add. ?type= opens a tab.
// Mockup: docs/design/customers-mockups/Organisations.html
const { t, n } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const auth = useAuthStore()
// Proposers add as a proposal (docs/api/hco-proposals.md): « Proposer un établissement ».
const canAdd = computed(() => auth.can('hcos.create') || auth.can('hcp-requests.create'))
const addLabel = computed(() => t(auth.can('hcp-requests.approve') ? 'hcos.add.button' : 'hcos.proposal.button'))
const text = useHcoText()
const lookups = useHcpLookups()

const ALL = 'all'
type Filters = { type: string; level: string; wilaya: string | number; added: string; from: string; to: string }

function addedDates(f: Filters): { from?: string; to?: string } {
  if (f.added === 'day' && f.from) return { from: f.from, to: f.from }
  if (f.added === 'range' && (f.from || f.to)) {
    const [from, to] = [f.from, f.to].sort((a, b) => (a && b ? a.localeCompare(b) : 0))
    return { from: from || undefined, to: to || undefined }
  }
  return {}
}
function baseQuery(search: string, f: Filters): ListParams {
  const { from, to } = addedDates(f)
  return {
    'filter[q]': search || undefined,
    'filter[level]': f.level === 'main' ? 'main' : undefined,
    'filter[wilaya_id]': f.wilaya === ALL ? undefined : Number(f.wilaya),
    'filter[created_from]': from,
    'filter[created_to]': to,
  }
}
const queryOf = (search: string, f: Filters): ListParams => ({ ...baseQuery(search, f), 'filter[type]': f.type === ALL ? undefined : f.type })

const list = useStudioList<Hco, Filters>(
  ({ page, perPage, search, sort, filters }) => fetchHcos({ page, per_page: perPage, sort, ...queryOf(search, filters) }),
  { type: HCO_TYPES.includes(route.query.type as HcoType) ? String(route.query.type) : ALL, level: 'main', wilaya: ALL, added: ALL, from: '', to: '' },
)
const { page, perPage, search, sort, filters, items, total, loading } = list
list.reload()

// Type tabs, counted with the other filters.
const counts = ref<Record<string, number> | null>(null)
let countTimer: ReturnType<typeof setTimeout> | undefined
watch(() => JSON.stringify(baseQuery(search.value.trim(), filters)), () => {
  clearTimeout(countTimer)
  countTimer = setTimeout(async () => {
    try {
      counts.value = await fetchHcoTypeCounts(baseQuery(search.value.trim(), filters))
    }
    catch {
      counts.value = null
    }
  }, 250)
}, { immediate: true })
const typeTabs = computed(() => [ALL, ...HCO_TYPES].map(value => ({
  value,
  label: value === ALL ? t('hcps.filter.allTypes') : t(`hcos.typesPlural.${value}`),
  count: counts.value?.[value],
})))
function setType(value: string) {
  filters.type = value
  router.replace({ query: { ...route.query, type: value === ALL ? undefined : value } })
}

const wilayaOptions = computed(() => [{ value: ALL, label: t('hcps.filter.all') }, ...lookups.wilayaOptions.value])
const levelOptions = computed(() => [{ value: 'main', label: t('hcos.filter.main') }, { value: ALL, label: t('hcos.filter.withDepartments') }])
const addedFilter = computed({
  get: () => filters.added,
  set: value => {
    const added = String(value ?? ALL)
    if (added === 'day') Object.assign(filters, { added, from: today(), to: '' })
    else if (added === 'range') Object.assign(filters, { added, from: new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10), to: today() })
    else Object.assign(filters, { added, from: '', to: '' })
  },
})
const addedOptions = computed(() => [
  { value: ALL, label: t('users.filter.anyDate') },
  { value: 'day', label: t('access.log.filter.oneDay') },
  { value: 'range', label: t('access.log.filter.range') },
])
const filtered = computed(() => !!search.value || filters.type !== ALL || filters.wilaya !== ALL || filters.added !== ALL)

// Panel: an organisation (reading, edit by section) or "Add" (optionally a department of `parentId`).
const open = ref(false)
const selected = ref<Hco | null>(null)
// « Ouvrir la fiche » from Demandes (docs/api/hco-proposals.md): ?id= opens its panel.
if (route.query.id) void show(Number(route.query.id))
const adding = ref(false)
const parentId = ref<number | null>(null)

async function show(id: number) {
  try {
    const full = await fetchHco(id)
    adding.value = false
    selected.value = full
    open.value = true
  }
  catch {
    toast.error(t('studio.list.toast.failed'))
  }
}
function add(parent: number | null = null) {
  selected.value = null
  parentId.value = parent
  adding.value = true
  open.value = true
}
async function onCreated(hco: Hco) {
  list.reload()
  await show(hco.id)
}
async function onChanged() {
  list.reload()
  if (selected.value) await show(selected.value.id)
}
function onDeleted() {
  open.value = false
  selected.value = null
  list.reload()
}

const added = useAddedColumn()
const columns = [
  { key: 'name', label: t('hcos.columns.organisation'), sortKey: 'name' },
  { key: 'commune', label: t('hcps.fields.commune') },
  { key: 'hcps', label: t('hcos.columns.professionals'), align: 'end' as const },
  { ...added.column, secondary: true },
]

/** Every page of the list, 100 rows at a time. */
const readRows = readAllPages<Hco>(page => fetchHcos({ page, sort: sort.value || STUDIO_DEFAULT_SORT, ...queryOf(search.value.trim(), filters), ...EXPORT_PAGE }))

// « Exporter » (docs/api/exports.md): every row matching the filters (all pages), with the columns the person chooses.
const canExport = computed(() => auth.can('hcos.export'))
const exportOpen = ref(false)
function startExport() {
  open.value = false
  exportOpen.value = true
}
// Another panel opening closes the export's.
watch(open, (value) => { if (value) exportOpen.value = false })
const exportColumns = computed<ExportColumn<Hco>[]>(() => [
  { key: 'hcos.fields.name', label: t('hcos.fields.name'), value: hco => hco.name },
  { key: 'hcos.fields.type', label: t('hcos.fields.type'), value: hco => t(`hcos.types.${hco.type}`) },
  { key: 'hcos.fields.parent', label: t('hcos.fields.parent'), value: hco => hco.parent?.name ?? '' },
  { key: 'hcps.fields.phone', label: t('hcps.fields.phone'), value: hco => hco.phone ?? '' },
  { key: 'hcps.fields.address', label: t('hcps.fields.address'), value: hco => hco.address ?? '' },
  { key: 'hcps.fields.commune', label: t('hcps.fields.commune'), value: hco => hco.commune?.name ?? '' },
  { key: 'hcps.fields.wilaya', label: t('hcps.fields.wilaya'), value: hco => hco.commune?.wilaya?.name ?? '' },
  { key: 'hcps.fields.latitude', label: t('hcps.fields.latitude'), value: hco => hco.latitude ?? '' },
  { key: 'hcps.fields.longitude', label: t('hcps.fields.longitude'), value: hco => hco.longitude ?? '' },
  { key: 'hcps.fields.oneKeyId', label: t('hcps.fields.oneKeyId'), value: hco => hco.one_key_id },
  { key: 'hcos.columns.professionals', label: t('hcos.columns.professionals'), value: hco => hco.hcps_count ?? 0 },
  { key: 'hcos.figures.departments', label: t('hcos.figures.departments'), value: hco => hco.children_count ?? 0 },
  { key: 'studio.list.added', label: t('studio.list.added'), value: hco => hco.created_at?.slice(0, 10) ?? '' },
])
</script>

<template>
  <!-- As the mockup: the panel sits beside the whole column (title, tabs, list), from the top. -->
  <div class="flex w-full items-start gap-5" :class="canAdd && 'max-md:pb-20'">
    <div class="flex min-w-0 flex-1 flex-col gap-5">
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div class="flex min-w-0 flex-col gap-1.5">
        <span class="text-sm text-dl-muted">{{ t('nav.workspaces.customers') }}</span>
        <h1 class="font-display text-[28px] font-extrabold leading-tight tracking-[-0.03em] md:text-[40px]">{{ t('hcos.title') }}</h1>
      </div>
      <div class="flex gap-2.5">
        <DlButton v-if="canExport" variant="outline" icon="tabler-download" :disabled="!total" @click="startExport">{{ t('export.action') }}</DlButton>
        <DlButton v-if="canAdd" variant="primary" icon="tabler-plus" class="max-md:hidden" @click="add()">{{ addLabel }}</DlButton>
      </div>
    </div>

    <div role="tablist" :aria-label="t('hcos.fields.type')" class="-mx-4 flex gap-1 overflow-x-auto px-4 md:mx-0 md:self-start md:rounded-2xl md:bg-dl-paper md:p-1">
      <button
        v-for="tab in typeTabs"
        :key="tab.value"
        type="button"
        role="tab"
        :aria-selected="filters.type === tab.value"
        class="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] px-3 text-[13px] font-semibold transition focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-dl-cobalt"
        :class="filters.type === tab.value ? 'bg-dl-ink text-dl-on-ink dark:bg-dl-fg dark:text-dl-mist' : 'text-dl-body hover:text-dl-fg max-md:bg-dl-paper'"
        @click="setType(tab.value)"
      >
        {{ tab.label }}<span v-if="tab.count !== undefined" class="text-[11.5px] tabular-nums opacity-70">{{ n(tab.count) }}</span>
      </button>
    </div>

      <div class="flex min-w-0 flex-1 flex-col gap-3 rounded-3xl bg-dl-paper p-4 md:p-5 max-md:bg-transparent max-md:p-0">
        <div class="flex flex-wrap items-center gap-2.5">
          <DlInput v-model="search" type="search" icon="tabler-search" :label="t('hcos.search')" :placeholder="t('hcos.search')" hide-label class="w-full sm:max-w-xs" />
          <DlSelect v-model="filters.wilaya" :label="t('hcps.fields.wilaya')" :options="wilayaOptions" appearance="filter" />
          <DlSelect v-model="filters.level" :label="t('hcos.filter.show')" :options="levelOptions" appearance="filter" />
          <DlSelect v-model="addedFilter" :label="t('studio.list.added')" :options="addedOptions" appearance="filter" />
          <DlDatePicker v-if="filters.added === 'day'" v-model="filters.from" :max="today()" :label="t('access.log.filter.day')" hide-label class="w-44" />
          <template v-if="filters.added === 'range'">
            <DlDateRangePicker v-model:start="filters.from" v-model:end="filters.to" :max="today()" :label="t('common.dates.period')" hide-label class="w-72" />
          </template>
        </div>

        <DlDataList
          v-model:sort="sort"
          :default-sort="STUDIO_DEFAULT_SORT"
          :label="t('hcos.title')"
          :columns="columns"
          :rows="items"
          :row-key="row => row.id"
          :selected-key="open ? selected?.id : null"
          :loading="loading"
          :compact="open"
          :empty-title="filtered ? t('geo.empty.search') : t('hcos.empty')"
          @open="row => show(row.id)"
        >
          <template #cell-name="{ row }">
            <span class="flex items-center gap-2.5">
              <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-dl-line-soft text-dl-body"><DlIcon :icon="row.type === 'clinic' ? 'tabler-building-hospital' : 'tabler-hospital'" :size="18" /></span>
              <span class="flex min-w-0 flex-col">
                <strong class="flex items-center gap-2 font-semibold">{{ row.name }}<DlBadge v-if="row.status === 'pending'" tone="warning" size="sm">{{ t('hcos.proposal.waiting') }}</DlBadge></strong>
                <span class="truncate text-xs text-dl-muted">{{ text.kind(row) }}</span>
              </span>
            </span>
          </template>
          <template #cell-commune="{ row }">{{ text.place(row) }}</template>
          <template #cell-hcps="{ row }"><span class="tabular-nums">{{ row.hcps_count ? n(row.hcps_count) : '—' }}</span></template>
          <template #cell-created_at="{ row }"><span class="whitespace-nowrap text-dl-muted">{{ added.format(row.created_at) }}</span></template>
          <template #card="{ row }">
            <span class="flex items-center gap-3">
              <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-dl-line-soft text-dl-body"><DlIcon :icon="row.type === 'clinic' ? 'tabler-building-hospital' : 'tabler-hospital'" :size="18" /></span>
              <span class="flex min-w-0 flex-1 flex-col">
                <strong class="truncate font-semibold">{{ row.name }}</strong>
                <span class="truncate text-xs text-dl-muted">{{ [text.kind(row), row.commune?.name, row.status === 'pending' ? t('hcos.proposal.waiting') : null].filter(Boolean).join(' · ') }}</span>
              </span>
              <span v-if="row.hcps_count" class="text-xs tabular-nums text-dl-muted">{{ n(row.hcps_count) }}</span>
            </span>
          </template>
        </DlDataList>

        <DlPagination v-model="page" v-model:per-page="perPage" :total="total" />
      </div>
    </div>

      <HcoCreatePanel v-if="adding" v-model:open="open" :parent-id="parentId" @created="onCreated" />
      <HcoPanel v-else-if="selected" v-model:open="open" :hco="selected" @changed="onChanged" @deleted="onDeleted" @open="show" @add-department="add" />
      <ExportPanel
        v-model:open="exportOpen"
        list="hcos"
        :title="t('export.titleOf', { list: t('hcos.title') })"
        :columns="exportColumns"
        :read="readRows"
        :count="total"
        :file-name="exportFileName(t('hcos.title'))"
        :sheet-name="t('hcos.title')"
      />

    <div v-if="canAdd" class="fixed inset-x-4 bottom-24 z-800 md:hidden">
      <DlButton variant="primary" size="lg" icon="tabler-plus" block @click="add()">{{ addLabel }}</DlButton>
    </div>
  </div>
</template>
