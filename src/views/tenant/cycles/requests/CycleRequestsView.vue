<script setup lang="ts">
import { computed, reactive, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { errorMessage } from '@/api/errors'
import { acceptCycleRequests, fetchCycleRequests, type CycleRequest, type CycleRequestSummary } from '@/api/tenant/cycleRequests'
import DlAlert from '@/components/DlAlert.vue'
import DlButton from '@/components/DlButton.vue'
import DlEmptyState from '@/components/DlEmptyState.vue'
import DlInput from '@/components/DlInput.vue'
import DlPagination from '@/components/DlPagination.vue'
import DlSelect from '@/components/DlSelect.vue'
import DlSkeleton from '@/components/DlSkeleton.vue'
import DlTabs from '@/components/DlTabs.vue'
import { useToast } from '@/composables/useToast'
import { useOrgTree } from '@/views/tenant/users/hierarchy/useOrgTree'
import CycleRequestDecidePanel from './CycleRequestDecidePanel.vue'
import CycleRequestTable from './CycleRequestTable.vue'

// Planifier › Demandes: the requests of the people the viewer manages. Waiting ones are decided per row, in the panel
// (segment change) or ticked and decided together; the history keeps everything decided or cancelled.
// Mockup: docs/design/plan-mockups/CycleRequests.html (frames 5–7)
const { t, n } = useI18n()
const toast = useToast()
const route = useRoute()
const { people: users } = useOrgTree()

const ALL = 'all'
const tab = ref('waiting')
const filters = reactive({
  q: '',
  user: (Number(route.query.user) || ALL) as string | number,
  action: ALL,
  state: ALL,
  decidedBy: ALL as string | number,
})
const page = ref(1)
const perPage = ref(25)
const rows = shallowRef<CycleRequest[]>([])
const total = ref(0)
const waiting = ref(0)
const loading = ref(true)
const picked = ref(new Set<number>())

let request = 0
async function load() {
  const mine = ++request
  loading.value = true
  try {
    const history = tab.value === 'history'
    const body = await fetchCycleRequests({
      page: page.value,
      per_page: perPage.value,
      'filter[state]': history ? (filters.state === ALL ? 'decided' : filters.state) : 'waiting',
      'filter[q]': filters.q.trim() || undefined,
      'filter[user_id]': filters.user === ALL ? undefined : Number(filters.user),
      'filter[action]': filters.action === ALL ? undefined : filters.action,
      'filter[decided_by]': history && filters.decidedBy !== ALL ? Number(filters.decidedBy) : undefined,
    })
    if (mine !== request) return
    rows.value = body.data
    total.value = body.meta.total
    waiting.value = body.meta.waiting
  }
  catch {
    toast.error(t('studio.list.toast.failed'))
  }
  finally {
    if (mine === request) loading.value = false
  }
}
watch([tab, () => ({ ...filters })], () => {
  picked.value = new Set()
  if (page.value === 1) load()
  else page.value = 1
}, { deep: true })
watch([page, perPage], load, { immediate: true })

const tabs = computed(() => [
  { value: 'waiting', label: `${t('cycles.requests.tabs.waiting')} · ${n(waiting.value)}` },
  { value: 'history', label: t('cycles.requests.tabs.history') },
])
const people = computed(() => users.items.value.map(user => ({ value: user.id, label: user.full_name })).sort((a, b) => a.label.localeCompare(b.label)))
const userOptions = computed(() => [{ value: ALL, label: t('cycles.requests.filters.allUsers') }, ...people.value])
const deciderOptions = computed(() => [{ value: ALL, label: t('cycles.requests.filters.allDeciders') }, ...people.value])
const actionOptions = computed(() => [{ value: ALL, label: t('cycles.requests.filters.allActions') }, ...(['add', 'remove'] as const).map(value => ({ value, label: t(`cycles.requests.action.${value}`) }))])
const stateOptions = computed(() => [
  { value: ALL, label: t('cycles.requests.filters.allStates') },
  ...(['accepted', 'accepted_next', 'refused', 'cancelled'] as const).map(value => ({ value, label: t(`cycles.requests.state.${value}`) })),
])

// The panel: one request (row click), or the refusal of the ticked ones.
const open = ref(false)
const current = ref<CycleRequest | null>(null)
const refuseIds = ref<number[]>([])
function show(row: CycleRequest) {
  current.value = row
  refuseIds.value = []
  open.value = true
}
function refuse(ids: number[]) {
  current.value = null
  refuseIds.value = ids
  open.value = true
}

// What the last accepted batch did (kept in the running cycle, waiting for the next one, nothing to change).
const summary = ref<CycleRequestSummary[]>([])
const notes = computed(() => summary.value.flatMap(person => [
  ...person.kept.map(row => t('cycles.requests.summary.kept', { name: row.professional, n: n(row.visits) }, row.visits)),
  ...person.next_cycle.map(name => t('cycles.requests.summary.next', { name, user: person.user.full_name })),
  ...(person.already ? [t('cycles.requests.summary.already', { n: n(person.already), user: person.user.full_name }, person.already)] : []),
]))
function onDecided(result: CycleRequestSummary[]) {
  summary.value = result
  const done = result.reduce((sum, person) => sum + person.added + person.removed, 0)
  if (result.length) toast.success(t('cycles.requests.accepted', { n: n(done) }, done))
  picked.value = new Set()
  load()
}
const busy = ref(false)
async function accept(ids: number[]) {
  busy.value = true
  try {
    onDecided((await acceptCycleRequests({ ids })).meta.summary)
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
  <div class="flex w-full flex-col gap-5 pb-10">
    <div class="flex flex-col gap-1.5">
      <nav class="text-sm text-dl-muted" :aria-label="t('common.breadcrumb.ariaLabel')">{{ t('nav.workspaces.plan') }} › {{ t('nav.plan.requests') }}</nav>
      <h1 class="font-display text-[28px] font-extrabold leading-tight tracking-[-0.03em] md:text-[32px]">{{ t('cycles.requests.title') }}</h1>
      <p class="text-[13px] text-dl-muted">{{ t('cycles.requests.how') }}</p>
    </div>

    <div class="flex items-start gap-5">
      <div class="flex min-w-0 flex-1 flex-col gap-4">
        <DlTabs v-model="tab" :label="t('cycles.requests.title')" :items="tabs">
          <template v-for="item in tabs" :key="item.value" #[item.value]>
            <div class="flex flex-col gap-3">
              <div class="flex flex-wrap items-center gap-2.5">
                <DlInput v-model="filters.q" type="search" icon="tabler-search" :label="t('cycles.pros.search')" :placeholder="t('cycles.pros.search')" hide-label class="w-full sm:max-w-56" />
                <DlSelect v-model="filters.user" :label="t('cycles.requests.columns.user')" :options="userOptions" appearance="filter" />
                <DlSelect v-model="filters.action" :label="t('cycles.requests.columns.request')" :options="actionOptions" appearance="filter" />
                <template v-if="tab === 'history'">
                  <DlSelect v-model="filters.state" :label="t('cycles.requests.columns.state')" :options="stateOptions" appearance="filter" />
                  <DlSelect v-model="filters.decidedBy" :label="t('cycles.requests.filters.decidedBy')" :options="deciderOptions" appearance="filter" />
                </template>
              </div>

              <DlAlert v-if="notes.length" tone="success">
                <span v-for="(note, index) in notes" :key="index" class="block">{{ note }}</span>
              </DlAlert>

              <div v-if="picked.size" class="flex flex-wrap items-center gap-2.5 rounded-2xl bg-dl-signal-soft px-3.5 py-2.5 text-[13px]">
                <b>{{ t('cycles.requests.picked', { n: n(picked.size) }, picked.size) }}</b>
                <DlButton variant="outline" size="sm" icon="tabler-x" class="ms-auto" @click="refuse([...picked])">{{ t('cycles.requests.refuse') }}</DlButton>
                <DlButton variant="primary" size="sm" icon="tabler-check" :loading="busy" @click="accept([...picked])">{{ t('cycles.requests.accept') }}</DlButton>
              </div>

              <div v-if="loading && !rows.length" class="flex flex-col gap-2"><DlSkeleton v-for="i in 5" :key="i" class="h-14 rounded-xl" /></div>
              <DlEmptyState v-else-if="!rows.length" icon="tabler-inbox" :title="t(`cycles.requests.empty.${tab}`)" class="rounded-3xl bg-dl-paper" />
              <section v-else class="rounded-3xl bg-dl-paper p-4 md:p-5" :class="loading && 'opacity-60'">
                <CycleRequestTable
                  v-model:picked="picked"
                  :rows="rows"
                  show-user
                  :selectable="tab === 'waiting'"
                  :compact="open"
                  @open="show"
                  @accept="row => accept([row.id])"
                  @refuse="row => refuse([row.id])"
                />
              </section>
              <DlPagination v-if="total > perPage" v-model="page" v-model:per-page="perPage" :total="total" />
            </div>
          </template>
        </DlTabs>
      </div>

      <CycleRequestDecidePanel v-model:open="open" :request="current" :refuse-ids="refuseIds" @decided="onDecided" />
    </div>
  </div>
</template>
