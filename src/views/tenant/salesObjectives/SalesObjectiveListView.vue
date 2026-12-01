<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { fetchProducts } from '@/api/tenant/products'
import { fetchSalesObjectives, fetchSalesPeople, type SalesFigures, type SalesObjective } from '@/api/tenant/salesObjectives'
import { fetchAllTeams } from '@/api/tenant/teams'
import DlButton from '@/components/DlButton.vue'
import DlDataList from '@/components/DlDataList.vue'
import DlIconButton from '@/components/DlIconButton.vue'
import DlPagination from '@/components/DlPagination.vue'
import DlSelect from '@/components/DlSelect.vue'
import ExportPanel from '@/components/ExportPanel.vue'
import { onMountedAndFocus } from '@/composables/refreshOnFocus'
import { EXPORT_PAGE, exportFileName, readAllPages, type ExportColumn } from '@/composables/useExport'
import { useAuthStore } from '@/stores/auth'
import { shiftMonth } from '@/views/tenant/activities/activityDisplay'
import { useStudioList } from '@/views/tenant/settings/shared/useStudioList'
import SalesObjectiveAddPanel from './SalesObjectiveAddPanel.vue'
import SalesObjectiveImportPanel from './SalesObjectiveImportPanel.vue'
import SalesObjectivePanel from './SalesObjectivePanel.vue'
import { percentTone, thisMonth, useSalesText } from './salesDisplay'

// Planifier › Objectifs de vente (docs/api/sales-objectives.md): a month's targets, boxes per rep and product, with the
// boxes of validated and invoiced orders. Mockup: docs/design/plan-mockups/SalesObjectives.html
const { t, n } = useI18n()
const auth = useAuthStore()
const text = useSalesText()
const can = (action: string) => auth.can(`sales-objectives.${action}`)

const ALL = 0
type Filters = { month: string; user: number; team: number; product: number }
const filterParams = (filters: Filters) => ({
  'filter[month]': filters.month,
  'filter[user_id]': filters.user || undefined,
  'filter[team_id]': filters.team || undefined,
  'filter[product_id]': filters.product || undefined,
})
const figures = ref<SalesFigures | null>(null)
const list = useStudioList<SalesObjective, Filters>(
  async ({ page, perPage, sort, filters }) => {
    const answer = await fetchSalesObjectives({ page, per_page: perPage, sort: sort || undefined, ...filterParams(filters) })
    figures.value = answer.figures
    return answer
  },
  { month: thisMonth(), user: ALL, team: ALL, product: ALL },
  'user',
)
const { page, perPage, sort, filters, items, total, loading } = list
list.reload()

// The filters' lists, asked again on coming back to the tab.
type Option = { value: number; label: string }
const people = ref<Option[]>([])
const teams = ref<Option[]>([])
const products = ref<Option[]>([])
onMountedAndFocus(async () => {
  fetchSalesPeople().then(rows => { people.value = rows.map(row => ({ value: row.id, label: row.full_name })) }).catch(() => {})
  fetchAllTeams().then(rows => { teams.value = rows.map(row => ({ value: row.id, label: row.name })) }).catch(() => {})
  fetchProducts({ per_page: 100, sort: 'name' }).then(answer => { products.value = answer.items.map(row => ({ value: row.id, label: row.name })) }).catch(() => {})
})
const withAll = (label: string, options: Option[]) => [{ value: ALL, label }, ...options]

const columns = computed(() => [
  { key: 'user', label: t('salesObjectives.columns.person'), sortKey: 'user' },
  { key: 'product', label: t('salesObjectives.columns.product'), sortKey: 'product' },
  { key: 'boxes', label: t('salesObjectives.columns.target'), sortKey: 'boxes', align: 'end' as const },
  { key: 'achieved', label: t('salesObjectives.columns.achieved'), sortKey: 'achieved', align: 'end' as const },
  { key: 'percent', label: t('salesObjectives.columns.percent'), sortKey: 'percent' },
])

// One panel beside the list at a time: a line, adding, importing or exporting.
type Panel = 'line' | 'add' | 'import' | 'export'
const panel = ref<Panel | null>(null)
const open = computed({ get: () => panel.value !== null, set: (value) => { if (!value) panel.value = null } })
const panelOpen = (which: Panel) => computed({ get: () => panel.value === which, set: (value) => { panel.value = value ? which : null } })
const lineOpen = panelOpen('line')
const addOpen = panelOpen('add')
const importOpen = panelOpen('import')
const exportOpen = panelOpen('export')
const selectedId = ref<number | null>(null)
function show(row: SalesObjective) {
  selectedId.value = row.id
  panel.value = 'line'
}
watch(() => filters.month, () => { if (panel.value === 'line') panel.value = null })
function changed() {
  list.reload()
}

// « Exporter » (docs/api/exports.md): the month's filtered lines, the chosen columns.
const exportColumns = computed<ExportColumn<SalesObjective>[]>(() => [
  { key: 'person', label: t('salesObjectives.columns.person'), value: row => row.user?.full_name },
  { key: 'team', label: t('users.columns.team'), value: row => row.user?.team },
  { key: 'product', label: t('salesObjectives.columns.product'), value: row => row.product?.name },
  { key: 'month', label: t('export.month'), value: row => row.month },
  { key: 'target', label: t('salesObjectives.columns.target'), value: row => row.boxes },
  { key: 'achieved', label: t('salesObjectives.columns.achieved'), value: row => row.achieved },
  { key: 'percent', label: t('salesObjectives.columns.percent'), value: row => row.percent },
])
const readLines = readAllPages<SalesObjective>(p => fetchSalesObjectives({ page: p, sort: sort.value || undefined, ...filterParams(filters), ...EXPORT_PAGE }))
</script>

<template>
  <div class="flex w-full items-start gap-5">
    <div class="flex min-w-0 flex-1 flex-col gap-5">
      <div class="flex flex-wrap items-end justify-between gap-4">
        <div class="flex min-w-0 flex-col gap-1.5">
          <span class="text-sm text-dl-muted">{{ t('nav.workspaces.plan') }}</span>
          <h1 class="font-display text-[28px] font-extrabold leading-tight tracking-[-0.03em] md:text-[40px]">{{ t('salesObjectives.title') }}</h1>
          <p class="text-[13px] text-dl-muted">{{ t('salesObjectives.subtitle') }}</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <DlButton v-if="can('export')" variant="outline" icon="tabler-download" :disabled="!total" @click="panel = 'export'">{{ t('export.action') }}</DlButton>
          <DlButton v-if="can('import')" variant="outline" icon="tabler-upload" @click="panel = 'import'">{{ t('salesObjectives.import.button') }}</DlButton>
          <DlButton v-if="can('create')" variant="primary" icon="tabler-plus" @click="panel = 'add'">{{ t('salesObjectives.add.button') }}</DlButton>
        </div>
      </div>

      <div v-if="figures && !open" class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div class="flex flex-col gap-1 rounded-[20px] bg-dl-paper px-4 py-3.5">
          <span class="text-[12.5px] text-dl-muted">{{ t('salesObjectives.figures.target') }}</span>
          <strong class="font-display text-[28px] font-extrabold tracking-[-0.02em]">{{ n(figures.boxes) }}</strong>
          <small class="text-xs text-dl-muted">{{ t('salesObjectives.figures.lines', { count: n(figures.lines) }, figures.lines) }}</small>
        </div>
        <div class="flex flex-col gap-1 rounded-[20px] bg-dl-paper px-4 py-3.5">
          <span class="text-[12.5px] text-dl-muted">{{ t('salesObjectives.figures.achieved') }}</span>
          <strong class="font-display text-[28px] font-extrabold tracking-[-0.02em]">{{ n(figures.achieved) }}</strong>
          <small class="text-xs text-dl-muted">{{ t('salesObjectives.figures.achievedHint') }}</small>
        </div>
        <div class="flex flex-col gap-1 rounded-[20px] bg-dl-paper px-4 py-3.5">
          <span class="text-[12.5px] text-dl-muted">{{ t('salesObjectives.figures.percent') }}</span>
          <strong class="font-display text-[28px] font-extrabold tracking-[-0.02em]">{{ n(figures.percent) }} %</strong>
          <small class="text-xs text-dl-muted">{{ t('salesObjectives.figures.reached', { count: n(figures.reached) }, figures.reached) }}</small>
        </div>
        <div class="flex flex-col gap-1 rounded-[20px] bg-dl-paper px-4 py-3.5">
          <span class="text-[12.5px] text-dl-muted">{{ t('salesObjectives.figures.underHalf') }}</span>
          <strong class="font-display text-[28px] font-extrabold tracking-[-0.02em]" :class="figures.under_half ? 'text-dl-rejected' : ''">{{ n(figures.under_half) }}</strong>
          <small class="text-xs text-dl-muted">{{ t('salesObjectives.figures.underHalfHint') }}</small>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2.5">
        <div class="flex items-center gap-1 rounded-xl border border-dl-line bg-dl-paper px-1.5 py-1">
          <DlIconButton icon="tabler-chevron-left" variant="ghost" :size="34" :label="t('activities.month.previous')" class="rtl:-scale-x-100" @click="filters.month = shiftMonth(filters.month, -1)" />
          <strong class="min-w-36 text-center text-sm first-letter:uppercase">{{ text.month(filters.month) }}</strong>
          <DlIconButton icon="tabler-chevron-right" variant="ghost" :size="34" :label="t('activities.month.next')" class="rtl:-scale-x-100" @click="filters.month = shiftMonth(filters.month, 1)" />
        </div>
        <DlSelect v-if="people.length > 1" v-model="filters.user" :label="t('salesObjectives.columns.person')" :options="withAll(t('salesObjectives.filter.everyone'), people)" appearance="filter" />
        <DlSelect v-if="people.length > 1" v-model="filters.team" :label="t('users.columns.team')" :options="withAll(t('users.filter.allTeams'), teams)" appearance="filter" />
        <DlSelect v-model="filters.product" :label="t('salesObjectives.columns.product')" :options="withAll(t('salesObjectives.filter.allProducts'), products)" appearance="filter" />
      </div>

      <div class="flex min-w-0 flex-col gap-3 rounded-3xl bg-dl-paper p-4 md:p-5 max-md:bg-transparent max-md:p-0">
        <DlDataList
          v-model:sort="sort"
          default-sort="user"
          :label="t('salesObjectives.title')"
          :columns="columns"
          :rows="items"
          :row-key="row => row.id"
          :selected-key="lineOpen ? selectedId : undefined"
          :loading="loading"
          :compact="open"
          :empty-title="t('salesObjectives.empty.title', { month: text.month(filters.month) })"
          :empty-text="can('create') ? t('salesObjectives.empty.text') : undefined"
          @open="show"
        >
          <template #cell-user="{ row }">
            <strong class="block font-semibold">{{ row.user?.full_name }}</strong>
            <small v-if="row.user?.team" class="text-xs text-dl-muted">{{ row.user.team }}</small>
          </template>
          <template #cell-product="{ row }">{{ row.product?.name }}</template>
          <template #cell-boxes="{ row }"><span class="tabular-nums">{{ n(row.boxes) }}</span></template>
          <template #cell-achieved="{ row }"><span class="tabular-nums">{{ n(row.achieved) }}</span></template>
          <template #cell-percent="{ row }">
            <span class="flex items-center gap-2.5">
              <span class="h-2 w-24 overflow-hidden rounded-full bg-dl-line-soft"><span class="block h-full rounded-full" :class="percentTone(row.percent)" :style="{ width: `${Math.min(100, row.percent)}%` }" /></span>
              <strong class="w-12 text-end tabular-nums">{{ n(row.percent) }} %</strong>
            </span>
          </template>
          <template #card="{ row }">
            <strong class="block font-semibold">{{ row.user?.full_name }} · {{ row.product?.name }}</strong>
            <span class="text-xs text-dl-muted">{{ n(row.achieved) }} / {{ n(row.boxes) }} · {{ n(row.percent) }} %</span>
          </template>
        </DlDataList>
        <DlPagination v-model="page" v-model:per-page="perPage" :total="total" />
      </div>
    </div>

    <SalesObjectivePanel v-if="lineOpen && selectedId" v-model:open="lineOpen" :line-id="selectedId" @changed="changed" />
    <SalesObjectiveAddPanel v-if="addOpen" v-model:open="addOpen" :month="filters.month" @saved="changed" />
    <SalesObjectiveImportPanel v-if="importOpen" v-model:open="importOpen" @imported="changed" />
    <ExportPanel
      v-model:open="exportOpen"
      list="sales-objectives"
      :title="t('export.titleOf', { list: t('salesObjectives.title') })"
      :columns="exportColumns"
      :read="readLines"
      :count="total"
      :file-name="exportFileName(t('salesObjectives.title'), filters.month)"
      :sheet-name="t('salesObjectives.title')"
    />
  </div>
</template>
