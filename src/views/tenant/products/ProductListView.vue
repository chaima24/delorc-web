<script setup lang="ts">
import { onMountedAndFocus } from '@/composables/refreshOnFocus'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { fetchAllBrands } from '@/api/tenant/brands'
import type { ListParams } from '@/api/tenant/geography'
import { fetchProduct, fetchProducts, fetchTherapeuticAreas, type Product } from '@/api/tenant/products'
import DlBadge from '@/components/DlBadge.vue'
import DlButton from '@/components/DlButton.vue'
import ExportPanel from '@/components/ExportPanel.vue'
import ImportPanel, { type ImportColumn } from '@/components/ImportPanel.vue'
import DlDataList from '@/components/DlDataList.vue'
import DlInput from '@/components/DlInput.vue'
import DlPagination from '@/components/DlPagination.vue'
import DlSelect from '@/components/DlSelect.vue'
import { EXPORT_PAGE, exportFileName, readAllPages, type ExportColumn } from '@/composables/useExport'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { STUDIO_DEFAULT_SORT, useAddedColumn, useStudioList } from '@/views/tenant/settings/shared/useStudioList'
import ProductCreatePanel from './ProductCreatePanel.vue'
import ProductReadPanel from './ProductReadPanel.vue'
import ProductThumb from './ProductThumb.vue'
import { PRICE_FIELDS, useProductText } from './productForm'

// Studio › Products: list, reading panel, "Add a product" in 2 steps; editing on the full page.
// ?brand=<id> opens the list filtered on a brand, ?duplicate=<id> opens "Add" pre-filled.
// Mockup: docs/design/studio-mockups/Products.html
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const auth = useAuthStore()
const text = useProductText()
const brands = ref<{ id: number; name: string }[]>([])

const ALL = 'all'
type Filters = { brand: number | null; area: string; strategic: string }

function queryOf(search: string, filters: Filters): ListParams {
  return {
    'filter[q]': search || undefined,
    'filter[brand_id]': filters.brand ?? undefined,
    'filter[therapeutic_area]': filters.area === ALL ? undefined : filters.area,
    'filter[strategic]': filters.strategic === ALL ? undefined : Number(filters.strategic),
  }
}

const initialBrand = route.query.brand ? Number(route.query.brand) : null
const list = useStudioList<Product, Filters>(
  ({ page, perPage, search, sort, filters }) => fetchProducts({ page, per_page: perPage, sort, ...queryOf(search, filters) }),
  { brand: initialBrand, area: ALL, strategic: ALL },
)
const { page, perPage, search, sort, filters, items, total, loading } = list
list.reload()

const brandFilter = computed({
  get: () => filters.brand ?? ALL,
  set: value => {
    filters.brand = value === ALL || value == null ? null : Number(value)
    router.replace({ query: { ...route.query, brand: filters.brand ?? undefined } })
  },
})
const brandOptions = computed(() => [
  { value: ALL, label: t('products.filter.allBrands') },
  ...brands.value.map(brand => ({ value: brand.id, label: brand.name })).sort((a, b) => a.label.localeCompare(b.label)),
])
const areas = ref<string[]>([])
async function loadAreas() {
  try {
    areas.value = await fetchTherapeuticAreas()
  }
  catch {
    areas.value = []
  }
}
loadAreas()
const areaOptions = computed(() => [{ value: ALL, label: t('products.filter.allAreas') }, ...areas.value.map(area => ({ value: area, label: area }))])
const strategicOptions = computed(() => [
  { value: ALL, label: t('products.filter.all') },
  { value: '1', label: t('products.yes') },
  { value: '0', label: t('products.no') },
])
const filtered = computed(() => !!(search.value || filters.brand || filters.area !== ALL || filters.strategic !== ALL))

// Panel: a product (reading mode) or "Add a product" (also "Duplicate").
const open = ref(false)
const selected = ref<Product | null>(null)
const adding = ref(false)
const duplicateOf = ref<Product | null>(null)

async function show(row: Product) {
  adding.value = false
  selected.value = row
  open.value = true
  const full = await fetchProduct(row.id)
  if (selected.value?.id === row.id) selected.value = full
}
function add(from: Product | null = null) {
  selected.value = null
  duplicateOf.value = from
  adding.value = true
  open.value = true
}
async function onCreated(product: Product) {
  duplicateOf.value = null
  list.reload()
  loadAreas()
  await show(product)
}

onMountedAndFocus(async () => { brands.value = await fetchAllBrands() })
onMounted(async () => {
  const id = Number(route.query.duplicate)
  if (!id) return
  router.replace({ query: { ...route.query, duplicate: undefined } })
  try {
    add(await fetchProduct(id))
  }
  catch {
    toast.error(t('studio.list.toast.failed'))
  }
})

const added = useAddedColumn()
const columns = [
  { key: 'name', label: t('products.columns.product'), sortKey: 'name' },
  { key: 'brand', label: t('products.columns.brand') },
  { key: 'area', label: t('products.fields.area'), secondary: true },
  { key: 'price', label: t('products.fields.price'), sortKey: 'price', align: 'end' as const },
  { key: 'strategic', label: t('products.list.strategic'), secondary: true },
  { key: 'discountable', label: t('products.list.discountable'), secondary: true },
  { ...added.column, secondary: true },
]

/** Every page of the list, 100 rows at a time, with the free units. */
const readRows = readAllPages<Product>(page => fetchProducts({ page, sort: sort.value || STUDIO_DEFAULT_SORT, include: 'brand,ugs', ...queryOf(search.value.trim(), filters), ...EXPORT_PAGE }))

// Export: every product matching the filters (all pages), in the viewer's language.
// « Exporter » (docs/api/exports.md): every row matching the filters (all pages), with the columns the person chooses.
const canExport = computed(() => auth.can('products.export'))
const exportOpen = ref(false)
function startExport() {
  open.value = false
  importOpen.value = false
  exportOpen.value = true
}

// « Importer » (docs/api/lab-imports.md): the file, the check of every row, then the import.
const importOpen = ref(false)
function startImport() {
  open.value = false
  exportOpen.value = false
  importOpen.value = true
}
watch(open, (value) => { if (value) importOpen.value = false })
const importColumns: ImportColumn[] = [
  { key: 'name', required: true, example: 'Cardiozen 5 mg, 30 cp' },
  { key: 'brand', required: true, example: 'Cardiozen' },
  { key: 'description', example: '' },
  { key: 'per_box', example: 30 },
  { key: 'therapeutic_area', example: 'Cardiologie' },
  { key: 'strategic', example: 'Oui' },
  { key: 'us_discountable', example: 'Non' },
  { key: 'vat', example: 19 },
  { key: 'price', example: 350 },
  { key: 'discount_price', example: 330 },
  { key: 'distribution_price', example: 360 },
  { key: 'wholesale_price', example: 380 },
  { key: 'pharmacy_price', example: 412 },
]
// Another panel opening closes the export's.
watch(open, (value) => { if (value) exportOpen.value = false })
const exportColumns = computed<ExportColumn<Product>[]>(() => [
  { key: 'products.fields.name', label: t('products.fields.name'), value: product => product.name },
  { key: 'products.fields.brand', label: t('products.fields.brand'), value: product => product.brand?.name ?? '' },
  { key: 'products.fields.area', label: t('products.fields.area'), value: product => product.therapeutic_area ?? '' },
  { key: 'products.fields.perBox', label: t('products.fields.perBox'), value: product => product.per_box ?? '' },
  { key: 'products.fields.price', label: t('products.fields.price'), value: product => product.price == null ? '' : Number(product.price) },
  { key: 'products.fields.vat', label: t('products.fields.vat'), value: product => product.vat == null ? '' : Number(product.vat) },
  { key: 'group6', label: t('export.col.prices'), spread: product => Object.fromEntries(PRICE_FIELDS.map(key => [t(`products.fields.${key}`), product[key] == null ? '' : Number(product[key])])) },
  { key: 'products.fields.strategic', label: t('products.fields.strategic'), value: product => text.yesNo(product.strategic) },
  { key: 'products.fields.discountable', label: t('products.fields.discountable'), value: product => text.yesNo(product.us_discountable) },
  { key: 'products.fields.ugs', label: t('products.fields.ugs'), value: product => (product.ugs ?? []).join(', ') },
  { key: 'studio.list.added', label: t('studio.list.added'), value: product => product.created_at?.slice(0, 10) ?? '' },
])
</script>

<template>
  <!-- As the mockup (studio-mockups/Products.html): the panel sits beside the whole column (title + list), from the top. -->
  <div class="flex w-full items-start gap-5" :class="auth.can('products.create') && 'max-md:pb-20'">
    <div class="flex min-w-0 flex-1 flex-col gap-5">
      <div class="flex flex-wrap items-end justify-between gap-4">
        <div class="flex min-w-0 flex-col gap-1.5">
          <span class="text-sm text-dl-muted">{{ t('nav.workspaces.studio') }}</span>
          <h1 class="font-display text-[28px] font-extrabold leading-tight tracking-[-0.03em] md:text-[40px]">{{ t('products.title') }}</h1>
        </div>
        <div class="flex gap-2.5">
          <DlButton v-if="canExport" variant="outline" icon="tabler-download" :disabled="!total" @click="startExport">{{ t('export.action') }}</DlButton>
          <DlButton v-if="auth.can('products.import')" variant="outline" icon="tabler-upload" class="max-md:hidden" @click="startImport">{{ t('imports.action') }}</DlButton>
          <DlButton v-if="auth.can('products.create')" variant="primary" icon="tabler-plus" class="max-md:hidden" @click="add()">{{ t('products.add.button') }}</DlButton>
        </div>
      </div>

      <div class="flex min-w-0 flex-1 flex-col gap-3 rounded-3xl bg-dl-paper p-4 md:p-5 max-md:bg-transparent max-md:p-0">
        <div class="flex flex-wrap items-center gap-2.5">
          <DlInput
            v-model="search"
            type="search"
            icon="tabler-search"
            :label="t('products.search')"
            :placeholder="t('products.search')"
            hide-label
            class="w-full sm:max-w-xs"
          />
          <DlSelect v-model="brandFilter" :label="t('products.fields.brand')" :options="brandOptions" appearance="filter" />
          <DlSelect v-model="filters.area" :label="t('products.fields.area')" :options="areaOptions" appearance="filter" />
          <DlSelect v-model="filters.strategic" :label="t('products.list.strategic')" :options="strategicOptions" appearance="filter" />
        </div>

        <DlDataList
          v-model:sort="sort"
          :default-sort="STUDIO_DEFAULT_SORT"
          :label="t('products.title')"
          :columns="columns"
          :rows="items"
          :row-key="row => row.id"
          :selected-key="selected?.id"
          :loading="loading"
          :compact="open"
          :empty-title="filtered ? t('geo.empty.search') : t('products.empty')"
          @open="show"
        >
          <template #cell-name="{ row }">
            <span class="flex items-center gap-2.5">
              <ProductThumb :src="row.photo?.url" />
              <strong class="font-semibold">{{ row.name }}</strong>
            </span>
          </template>
          <template #cell-brand="{ row }">{{ row.brand?.name ?? '—' }}</template>
          <template #cell-area="{ row }">{{ row.therapeutic_area || '—' }}</template>
          <template #cell-price="{ row }"><span class="whitespace-nowrap tabular-nums">{{ text.money(row.price) }}</span></template>
          <template #cell-strategic="{ row }">
            <DlBadge v-if="row.strategic" size="sm" tone="ink" icon="tabler-check">{{ t('products.yes') }}</DlBadge>
            <span v-else class="text-dl-muted">{{ t('products.no') }}</span>
          </template>
          <template #cell-discountable="{ row }">
            <DlBadge v-if="row.us_discountable" size="sm" tone="ink" icon="tabler-check">{{ t('products.list.applies') }}</DlBadge>
            <span v-else class="text-dl-muted">{{ t('products.no') }}</span>
          </template>
          <template #cell-created_at="{ row }"><span class="whitespace-nowrap text-dl-muted">{{ added.format(row.created_at) }}</span></template>
          <template #card="{ row }">
            <span class="flex items-center gap-3">
              <ProductThumb :src="row.photo?.url" />
              <span class="flex min-w-0 flex-1 flex-col">
                <strong class="truncate font-semibold">{{ row.name }}</strong>
                <span class="truncate text-xs text-dl-muted">{{ row.brand?.name ?? '—' }} · {{ text.money(row.price) }}</span>
              </span>
            </span>
          </template>
        </DlDataList>

        <DlPagination v-model="page" v-model:per-page="perPage" :total="total" />
      </div>
    </div>

    <ProductCreatePanel v-if="adding" v-model:open="open" :from="duplicateOf" @created="onCreated" />
    <ProductReadPanel v-else-if="selected" v-model:open="open" :product="selected" />
    <ExportPanel
      v-model:open="exportOpen"
      list="products"
      :title="t('export.titleOf', { list: t('products.title') })"
      :columns="exportColumns"
      :read="readRows"
      :count="total"
      :file-name="exportFileName(t('products.title'))"
      :sheet-name="t('products.title')"
    />
    <ImportPanel v-model:open="importOpen" list="products" :columns="importColumns" :summary="['added', 'updated', 'unchanged', 'brands']" @imported="list.reload()" />

    <!-- Phone: "Add" sits at the bottom, in reach of the thumb -->
    <div v-if="auth.can('products.create')" class="fixed inset-x-4 bottom-24 z-800 md:hidden">
      <DlButton variant="primary" size="lg" icon="tabler-plus" block @click="add()">{{ t('products.add.button') }}</DlButton>
    </div>
  </div>
</template>
