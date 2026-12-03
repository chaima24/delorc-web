<script setup lang="ts">
import { computed, reactive, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute } from 'vue-router'
import { DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from 'reka-ui'
import { errorMessage } from '@/api/errors'
import {
  HCP_TYPES, approveProposals, fetchHcpRequestCount, fetchHcpRequests, refuseProposals,
  type Hcp, type HcpRequestRow, type HcpRequestState, type HcpRequestsResponse, type ProposalBulkResult, type ProposalItem,
} from '@/api/tenant/hcps'
import DlButton from '@/components/DlButton.vue'
import DlEmptyState from '@/components/DlEmptyState.vue'
import DlIcon from '@/components/DlIcon.vue'
import DlPagination from '@/components/DlPagination.vue'
import DlSelect from '@/components/DlSelect.vue'
import DlSkeleton from '@/components/DlSkeleton.vue'
import DlTabs from '@/components/DlTabs.vue'
import DlTextarea from '@/components/DlTextarea.vue'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { useOrgTree } from '@/views/tenant/users/hierarchy/useOrgTree'
import { useHcpText } from '../hcpForm'
import HcpCorrectionsList from '../corrections/HcpCorrectionsList.vue'
import ProposalCard from './ProposalCard.vue'

// Requests (approvers): proposals of professionals and establishments (docs/api/hco-proposals.md) made by people who can't add them
// directly. Waiting / Refused / Approved; approve (after filling missing ids), refuse with a reason, merge into a look-alike;
// on « En attente », tick several and approve or refuse them at once.
// Mockups: docs/design/customers-mockups/HcpRequests.html (frames 3–4), HcoProposals.html (frames 3–6)
const { t, n } = useI18n()
const toast = useToast()
const auth = useAuthStore()
const text = useHcpText()
// Who proposed: everyone of the lab (the hierarchy's shared list).
const { people: users } = useOrgTree()

// Two kinds of requests: new professionals and establishments, and corrections of existing professionals (docs/api/hcp-corrections.md).
const kind = ref(useRoute().query.tab === 'corrections' ? 'corrections' : 'new')
const waitingCorrections = ref(0)
const countCorrections = () => fetchHcpRequestCount().then((count) => { waitingCorrections.value = count.corrections }).catch(() => {})
countCorrections()
const kinds = computed(() => [
  { value: 'new', label: `${t('hcps.corrections.tabs.new')} · ${n(meta.value?.counts.waiting ?? 0)}` },
  { value: 'corrections', label: `${t('hcps.corrections.tabs.corrections')} · ${n(waitingCorrections.value)}` },
])

const ALL = 'all'
const filters = reactive({ state: 'waiting' as HcpRequestState, addedBy: ALL as string | number, type: ALL })
const page = ref(1)
const perPage = ref(25)
const rows = shallowRef<HcpRequestRow[]>([])
const meta = ref<HcpRequestsResponse['meta'] | null>(null)
const loading = ref(true)

let request = 0
async function load() {
  const current = ++request
  loading.value = true
  try {
    const data = await fetchHcpRequests({
      page: page.value,
      per_page: perPage.value,
      'filter[state]': filters.state,
      'filter[added_by]': filters.addedBy === ALL ? undefined : Number(filters.addedBy),
      'filter[type]': filters.type === ALL ? undefined : filters.type,
    })
    if (current !== request) return
    rows.value = data.data
    meta.value = data.meta
  }
  catch {
    toast.error(t('studio.list.toast.failed'))
  }
  finally {
    if (current === request) loading.value = false
  }
}
watch(() => ({ ...filters }), () => {
  ticked.value = new Map()
  if (page.value === 1) load()
  else page.value = 1
})
watch([page, perPage], load, { immediate: true })

const states = computed(() => (['waiting', 'refused', 'approved'] as const).map(value => ({ value, label: t(`hcps.requests.states.${value}`), count: meta.value?.counts[value] })))
const userOptions = computed(() => [
  { value: ALL, label: t('hcps.filter.all') },
  ...users.items.value.map(user => ({ value: user.id, label: user.full_name })).sort((a, b) => a.label.localeCompare(b.label)),
])
// Establishments are a type of their own here.
const typeOptions = computed(() => [
  { value: ALL, label: t('hcps.filter.all') },
  ...HCP_TYPES.map(type => ({ value: type, label: t(`hcps.types.${type}`) })),
  { value: 'hco', label: t('hcps.requests.kindHco') },
])

const key = (row: { kind: string; id: number }) => `${row.kind}:${row.id}`
const lookalikes = (row: HcpRequestRow) => (row.kind === 'hcp' ? (row as Hcp).lookalikes ?? [] : [])
// Merging has its own right (decided 2026-11-10).
const canMerge = computed(() => auth.can('hcps.merge'))

// ── Several at once (approvers, « En attente »): the ticked rows stay ticked across pages until decided. ──
const tickable = computed(() => filters.state === 'waiting' && !!meta.value && auth.can('hcp-requests.approve'))
const ticked = ref(new Map<string, ProposalItem & { name: string }>())
function toggle(row: HcpRequestRow) {
  const next = new Map(ticked.value)
  if (next.has(key(row))) next.delete(key(row))
  else next.set(key(row), { kind: row.kind, id: row.id, name: row.name })
  ticked.value = next
}
const allTicked = computed(() => rows.value.length > 0 && rows.value.every(row => ticked.value.has(key(row))))
function toggleAll() {
  const next = new Map(ticked.value)
  for (const row of rows.value) {
    if (allTicked.value) next.delete(key(row))
    else next.set(key(row), { kind: row.kind, id: row.id, name: row.name })
  }
  ticked.value = next
}
const items = () => [...ticked.value.values()].map(({ kind, id }) => ({ kind, id }))

const bulkBusy = ref(false)
const summary = ref<{ result: ProposalBulkResult; refused: boolean } | null>(null)
const refusing = ref(false)
const reason = ref('')
const reasonError = ref('')
async function run(refuse: boolean) {
  if (refuse && !reason.value.trim()) {
    reasonError.value = t('users.add.required')
    return
  }
  bulkBusy.value = true
  try {
    const result = refuse ? await refuseProposals(items(), reason.value.trim()) : await approveProposals(items())
    refusing.value = false
    // Those left out stay ticked when they still wait; the others are done.
    const left = new Set(result.left.filter(row => row.reason !== 'decided').map(key))
    ticked.value = new Map([...ticked.value].filter(([id]) => left.has(id)))
    if (result.left.length) summary.value = { result, refused: refuse }
    else toast.success(t(refuse ? 'hcps.requests.bulk.refusedAll' : 'hcps.requests.bulk.approvedAll', result.approved.length))
    load()
  }
  catch (error) {
    toast.error(errorMessage(error) ?? t('studio.list.toast.failed'))
  }
  finally {
    bulkBusy.value = false
  }
}
function startRefuse() {
  reason.value = ''
  reasonError.value = ''
  refusing.value = true
}
/** « Dr Lina Kaci et Clinique El Azhar : ID à remplir sur leur carte. » */
const leftText = (row: ProposalBulkResult['left'][number]) =>
  t(`hcps.requests.bulk.left.${row.reason}`, { name: row.with ? t('hcps.requests.bulk.withHco', { name: row.name, hco: row.with }) : row.name })
</script>

<template>
  <div class="flex w-full flex-col gap-5 pb-10">
    <nav :aria-label="t('common.breadcrumb.ariaLabel')" class="flex flex-wrap items-center gap-1.5 text-sm text-dl-muted">
      <span>{{ t('nav.workspaces.customers') }}</span>
      <DlIcon icon="tabler-chevron-right" :size="14" class="rtl:-scale-x-100" />
      <RouterLink :to="{ name: 'tenant-hcps' }" class="text-dl-muted no-underline hover:text-dl-fg">{{ t('hcps.title') }}</RouterLink>
      <DlIcon icon="tabler-chevron-right" :size="14" class="rtl:-scale-x-100" />
      <span>{{ t('hcps.requests.title') }}</span>
    </nav>
    <div class="flex flex-wrap items-end justify-between gap-3">
      <h1 class="font-display text-[28px] font-extrabold leading-tight tracking-[-0.03em] md:text-[34px]">{{ t('hcps.requests.title') }}</h1>
      <span class="text-xs text-dl-muted">{{ t('hcps.requests.how') }}</span>
    </div>

    <DlTabs v-model="kind" :label="t('hcps.requests.title')" :items="kinds">
      <template #corrections><HcpCorrectionsList @changed="countCorrections" /></template>
      <template #new>
        <div class="flex flex-col gap-5">
          <div class="flex flex-wrap items-center gap-2.5">
            <div role="radiogroup" :aria-label="t('hcps.requests.state')" class="-mx-4 flex gap-1 overflow-x-auto px-4 md:mx-0 md:rounded-xl md:bg-dl-line-soft md:p-1">
              <button
                v-for="state in states"
                :key="state.value"
                type="button"
                role="radio"
                :aria-checked="filters.state === state.value"
                class="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[9px] px-3 text-[13px] font-semibold transition focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-dl-cobalt"
                :class="filters.state === state.value ? 'bg-dl-ink text-dl-on-ink dark:bg-dl-fg dark:text-dl-mist' : 'text-dl-body hover:text-dl-fg max-md:bg-dl-paper'"
                @click="filters.state = state.value"
              >
                {{ state.label }}<span v-if="state.count !== undefined" class="tabular-nums opacity-70">{{ n(state.count) }}</span>
              </button>
            </div>
            <DlSelect v-model="filters.addedBy" :label="t('hcps.requests.proposedBy')" :options="userOptions" appearance="filter" />
            <DlSelect v-model="filters.type" :label="t('hcps.fields.type')" :options="typeOptions" appearance="filter" />
          </div>

          <!-- The bar of the ticked proposals (mockup frame 4). -->
          <div v-if="tickable && ticked.size" class="sticky top-2 z-10 flex flex-wrap items-center gap-2.5 rounded-2xl bg-dl-ink px-3.5 py-2.5 text-[13.5px] text-dl-on-ink dark:bg-dl-fg dark:text-dl-mist">
            <DlIcon icon="tabler-checks" :size="18" />
            <b>{{ t('hcps.requests.bulk.ticked', ticked.size) }}</b>
            <span class="opacity-70">{{ t('hcps.requests.bulk.of', { n: n(meta?.counts.waiting ?? 0) }) }}</span>
            <button type="button" class="ms-auto rounded-xl border border-white/30 px-3 py-1.5 text-[13px] font-semibold hover:bg-white/10" @click="ticked = new Map()">{{ t('hcps.requests.bulk.untick') }}</button>
            <button type="button" class="rounded-xl border border-white/30 px-3 py-1.5 text-[13px] font-semibold text-[#FFB4A8] hover:bg-white/10" @click="startRefuse">{{ t('hcps.requests.refuseEllipsis') }}</button>
            <DlButton variant="primary" size="sm" icon="tabler-check" :loading="bulkBusy && !refusing" @click="run(false)">{{ t('hcps.requests.bulk.approve', { n: n(ticked.size) }, ticked.size) }}</DlButton>
          </div>
          <label v-if="tickable && rows.length" class="flex w-fit cursor-pointer items-center gap-2.5 px-1 text-[13.5px]">
            <input type="checkbox" class="h-[18px] w-[18px] accent-dl-ink" :checked="allTicked" @change="toggleAll">{{ t('hcps.requests.bulk.all', { n: n(rows.length) }) }}
          </label>

          <div v-if="loading && !rows.length" class="flex flex-col gap-3" aria-hidden="true">
            <DlSkeleton v-for="i in 3" :key="i" class="h-36 rounded-[20px]" />
          </div>
          <DlEmptyState v-else-if="!rows.length" icon="tabler-inbox" :title="t(`hcps.requests.empty.${filters.state}`)" class="rounded-3xl bg-dl-paper" />

          <ProposalCard
            v-for="row in rows"
            :key="key(row)"
            :row="row"
            :state="filters.state"
            :tickable="tickable"
            :ticked="ticked.has(key(row))"
            @toggle="toggle(row)"
            @decided="ticked.delete(key(row)); load()"
          >
            <div v-for="alike in lookalikes(row)" :key="alike.id" class="flex flex-wrap items-center gap-2.5 rounded-2xl bg-dl-pending/10 px-3 py-2.5 text-[13px]">
              <DlIcon icon="tabler-alert-triangle" :size="16" class="text-dl-pending" />
              <span class="min-w-0 flex-1">
                <strong class="text-dl-pending">{{ t('hcps.requests.lookalike', { name: alike.name }) }}</strong>
                ({{ [text.code(alike), text.mainWorkplace(alike).speciality, alike.commune?.name, (alike.match ?? []).map(m => t(`hcps.add.match.${m}`)).join(', ')].filter(Boolean).join(' · ') }}).
                {{ t('hcps.requests.lookalikeHint') }}
              </span>
              <DlButton v-if="canMerge" variant="outline" size="sm" :to="{ name: 'tenant-hcp-merge', params: { keep: alike.id, other: row.id } }">
                {{ t('hcps.requests.mergeInto', { code: text.code(alike) }) }}
              </DlButton>
            </div>
          </ProposalCard>

          <DlPagination v-if="(meta?.total ?? 0) > perPage" v-model="page" v-model:per-page="perPage" :total="meta?.total ?? 0" />
        </div>
      </template>
    </DlTabs>

    <!-- Refusing the ticked ones: one reason, sent to each author (mockup frame 4). -->
    <DialogRoot v-model:open="refusing">
      <DialogPortal>
        <DialogOverlay class="dl-overlay fixed inset-0 z-2100 bg-dl-ink/40" />
        <DialogContent class="dl-pop fixed left-1/2 top-1/2 z-2200 flex w-[calc(100%-32px)] max-w-[500px] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-3xl bg-dl-paper p-6 text-dl-fg shadow-[0_24px_64px_-24px_rgba(15,31,28,0.45)] focus:outline-hidden">
          <DialogTitle class="font-display text-xl font-extrabold leading-tight">{{ t('hcps.requests.bulk.refuseTitle', { n: n(ticked.size) }, ticked.size) }}</DialogTitle>
          <DialogDescription class="text-[13px] text-dl-muted">{{ [...ticked.values()].map(item => item.name).join(', ') }}</DialogDescription>
          <DlTextarea v-model="reason" :label="t('hcps.requests.bulk.reason')" :error="reasonError" :rows="3" />
          <div class="flex justify-end gap-2">
            <DlButton variant="outline" @click="refusing = false">{{ t('common.actions.cancel') }}</DlButton>
            <DlButton variant="danger" :loading="bulkBusy" @click="run(true)">{{ t('hcps.requests.bulk.refuse', { n: n(ticked.size) }, ticked.size) }}</DlButton>
          </div>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>

    <!-- What a bulk decision did, when some were left out (mockup frame 5). -->
    <DialogRoot :open="!!summary" @update:open="open => { if (!open) summary = null }">
      <DialogPortal>
        <DialogOverlay class="dl-overlay fixed inset-0 z-2100 bg-dl-ink/40" />
        <DialogContent v-if="summary" class="dl-pop fixed left-1/2 top-1/2 z-2200 flex w-[calc(100%-32px)] max-w-[500px] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-3xl bg-dl-paper p-6 text-dl-fg shadow-[0_24px_64px_-24px_rgba(15,31,28,0.45)] focus:outline-hidden">
          <DialogTitle class="flex items-center gap-2 font-display text-xl font-extrabold leading-tight">
            <DlIcon icon="tabler-check" :size="20" />
            {{ t(summary.refused ? 'hcps.requests.bulk.summaryRefused' : 'hcps.requests.bulk.summaryApproved', { done: n(summary.result.approved.length), left: n(summary.result.left.length) }) }}
          </DialogTitle>
          <DialogDescription as="div" class="flex flex-col gap-1.5 rounded-2xl bg-dl-pending/10 px-3.5 py-3 text-[13px] text-dl-body">
            <span v-for="row in summary.result.left" :key="key(row)">{{ leftText(row) }}</span>
          </DialogDescription>
          <span class="text-xs text-dl-muted">{{ t('hcps.requests.bulk.stayTicked') }}</span>
          <div class="flex justify-end"><DlButton variant="dark" @click="summary = null">{{ t('common.actions.close') }}</DlButton></div>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>
  </div>
</template>
