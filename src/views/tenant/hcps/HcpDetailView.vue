<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { errorMessage } from '@/api/errors'
import { approveHcpRequest, deleteHcp, fetchHcp, refuseHcpRequest, type Hcp } from '@/api/tenant/hcps'
import DlAvatar from '@/components/DlAvatar.vue'
import DlButton from '@/components/DlButton.vue'
import DlIcon from '@/components/DlIcon.vue'
import DlSkeleton from '@/components/DlSkeleton.vue'
import DlTabs from '@/components/DlTabs.vue'
import { useConfirm } from '@/composables/useConfirm'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import HcpBadges from './HcpBadges.vue'
import { cancelHcpCorrection } from '@/api/tenant/hcpCorrections'
import HcpCorrectionPanel from './corrections/HcpCorrectionPanel.vue'
import { useCorrectionText } from './corrections/correctionDisplay'
import { avatarName, useHcpText } from './hcpForm'
import { useHcpFigures } from './useHcpFigures'
import HcpConsentsTab from './tabs/HcpConsentsTab.vue'
import HcpCyclesTab from './tabs/HcpCyclesTab.vue'
import HcpEventsTab from './tabs/HcpEventsTab.vue'
import HcpOverviewTab from './tabs/HcpOverviewTab.vue'
import VisitMiniList from '@/views/tenant/visits/VisitMiniList.vue'

// A professional's full page: header with the 4 figures, then tabs Overview · Visits · Cycles · Consents
// (each list tab only with its own permission).
// A proposal shows its banner (Approve / Refuse for approvers). Mockup: docs/design/customers-mockups/Professionals.html (frames 6–6c)
const props = defineProps<{ id: string }>()
const { t, n } = useI18n()
const route = useRoute()
const router = useRouter()
const toast = useToast()
const { confirm } = useConfirm()
const auth = useAuthStore()
const text = useHcpText()

const hcp = ref<Hcp | null>(null)
const failed = ref(false)
async function load() {
  try {
    hcp.value = await fetchHcp(Number(props.id))
    failed.value = false
  }
  catch {
    failed.value = true
  }
}
watch(() => props.id, () => {
  hcp.value = null
  load()
}, { immediate: true })

const figures = useHcpFigures(hcp)

// Corrections (docs/api/hcp-corrections.md): propose one, see or cancel one's waiting one, and for approvers how many wait.
const correcting = ref(false)
const correctionText = useCorrectionText()
const myCorrection = computed(() => hcp.value?.corrections?.mine ?? null)
const myChanges = computed(() => [...new Set((myCorrection.value?.changes ?? []).map(change => correctionText.label(change.field)))].join(', '))
async function cancelCorrection() {
  if (!myCorrection.value) return
  try {
    await cancelHcpCorrection(myCorrection.value.id)
    toast.success(t('hcps.corrections.toast.cancelled'))
    load()
  }
  catch (error) {
    toast.error(errorMessage(error) ?? t('studio.list.toast.failed'))
  }
}

const TABS = [
  { value: 'overview', resource: null },
  { value: 'visits', resource: 'visits', count: 'visits' },
  { value: 'cycles', resource: 'cycles', count: 'cycle_targets' },
  { value: 'consents', resource: 'consents', count: 'consents' },
  { value: 'events', resource: 'events' },
] as const
const visibleTabs = computed(() => TABS.filter(tab => !tab.resource || auth.can(`${tab.resource}.show`)))
const tab = computed({
  get: () => (visibleTabs.value.some(item => item.value === route.query.tab) ? String(route.query.tab) : 'overview'),
  set: value => router.replace({ query: { ...route.query, tab: value === 'overview' ? undefined : value } }),
})
const tabs = computed(() => visibleTabs.value.map(item => {
  const count = 'count' in item ? hcp.value?.activity?.counts?.[item.count] : undefined
  return { value: item.value, label: count ? `${t(`hcps.tabs.${item.value}`)} · ${n(count)}` : t(`hcps.tabs.${item.value}`) }
}))

const addedLine = computed(() => {
  if (!hcp.value) return ''
  const by = hcp.value.added_by?.full_name ?? null
  return by ? t('hcps.page.addedBy', { date: text.date(hcp.value.created_at), name: by }) : t('hcps.page.added', { date: text.date(hcp.value.created_at) })
})

// A proposal: banner with Approve / Refuse (with a reason) for approvers.
const proposedBy = computed(() => hcp.value?.added_by?.full_name ?? '—')
const deciding = ref(false)
const refusing = ref(false)
const reason = ref('')
const reasonError = ref('')
// Ids missing (its own, or the new establishment's): they are filled on its Demandes card (docs/api/hco-proposals.md).
const needsIds = computed(() => !!hcp.value && (!hcp.value.one_key_id || !hcp.value.wkp_id
  || !!hcp.value.current_workplaces?.some(workplace => workplace.hco?.proposed_with === hcp.value?.id && !workplace.hco?.one_key_id)))
async function approve() {
  if (!hcp.value) return
  deciding.value = true
  try {
    await approveHcpRequest(hcp.value.id)
    toast.success(t('hcps.requests.approved', { name: hcp.value.name }))
    await load()
  }
  catch (error) {
    toast.error(errorMessage(error) ?? t('studio.list.toast.failed'))
  }
  finally {
    deciding.value = false
  }
}
async function refuse() {
  if (!hcp.value) return
  if (!reason.value.trim()) {
    reasonError.value = t('users.add.required')
    return
  }
  deciding.value = true
  try {
    await refuseHcpRequest(hcp.value.id, reason.value.trim())
    toast.success(t('hcps.requests.refused', { name: hcp.value.name }))
    refusing.value = false
    await load()
  }
  catch (error) {
    toast.error(errorMessage(error) ?? t('studio.list.toast.failed'))
  }
  finally {
    deciding.value = false
  }
}

async function remove() {
  if (!hcp.value) return
  const ok = await confirm({
    title: t('studio.list.delete.title', { name: hcp.value.name }),
    text: t('hcps.delete.text'),
    confirmButtonText: t('common.actions.delete'),
    icon: 'warning',
  })
  if (!ok) return
  try {
    await deleteHcp(hcp.value.id)
    toast.success(t('studio.list.toast.deleted'))
    router.push({ name: 'tenant-hcps' })
  }
  catch (error) {
    // The API says why (visits, orders… add their refusal with their modules).
    toast.error(errorMessage(error) ?? t('studio.list.toast.failed'))
  }
}
</script>

<template>
  <div class="flex w-full flex-col gap-5 pb-10">
    <nav :aria-label="t('common.breadcrumb.ariaLabel')" class="flex flex-wrap items-center gap-1.5 text-sm text-dl-muted">
      <span>{{ t('nav.workspaces.customers') }}</span>
      <DlIcon icon="tabler-chevron-right" :size="14" class="rtl:-scale-x-100" />
      <RouterLink :to="{ name: 'tenant-hcps' }" class="text-dl-muted no-underline hover:text-dl-fg">{{ t('hcps.title') }}</RouterLink>
      <template v-if="hcp">
        <DlIcon icon="tabler-chevron-right" :size="14" class="rtl:-scale-x-100" />
        <span>{{ hcp.name }}</span>
      </template>
    </nav>

    <p v-if="failed" class="rounded-3xl bg-dl-paper p-5 text-sm text-dl-rejected">{{ t('hcps.page.notFound') }}</p>
    <div v-else-if="!hcp" class="flex flex-col gap-3" aria-hidden="true">
      <DlSkeleton class="h-28 rounded-3xl" />
      <DlSkeleton class="h-64 rounded-3xl" />
    </div>

    <div v-else class="flex items-start gap-5">
    <div class="flex min-w-0 flex-1 flex-col gap-5">
      <section v-if="hcp.status === 'pending' || hcp.status === 'refused'" class="flex flex-col gap-3 rounded-[18px] px-4 py-3 text-sm" :class="hcp.status === 'pending' ? 'bg-dl-pending/10' : 'bg-dl-rejected/10'">
        <div class="flex flex-wrap items-center gap-3">
          <span class="flex-1">
            <strong :class="hcp.status === 'pending' ? 'text-dl-pending' : 'text-dl-rejected'">{{ t(`hcps.status.${hcp.status}`) }}</strong> ·
            {{ t('hcps.requests.by', { name: proposedBy, date: text.date(hcp.created_at) }) }}.
            <template v-if="hcp.status === 'pending'">{{ t('hcps.requests.bannerWaiting') }}</template>
            <template v-else>“{{ hcp.refusal_reason }}”</template>
          </span>
          <template v-if="hcp.status === 'pending' && auth.can('hcp-requests.approve') && !refusing">
            <DlButton variant="outline" size="sm" class="text-dl-rejected!" @click="refusing = true">{{ t('hcps.requests.refuseEllipsis') }}</DlButton>
            <DlButton v-if="needsIds" variant="primary" size="sm" icon-end="tabler-arrow-up-right" :to="{ name: 'tenant-hcp-requests' }">{{ t('hcps.requests.fillIds') }}</DlButton>
            <DlButton v-else variant="primary" size="sm" :loading="deciding" @click="approve">{{ t('hcps.requests.approve') }}</DlButton>
          </template>
        </div>
        <form v-if="refusing" class="flex flex-col gap-2" @submit.prevent="refuse">
          <label class="flex flex-col gap-1.5">
            <span class="text-[13px] font-semibold">{{ t('hcps.requests.reason', { name: proposedBy }) }}</span>
            <textarea v-model="reason" rows="2" class="rounded-xl border border-dl-line bg-dl-paper px-3.5 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-dl-cobalt" />
            <span v-if="reasonError" class="text-xs text-dl-rejected">{{ reasonError }}</span>
          </label>
          <div class="flex justify-end gap-2">
            <DlButton variant="outline" size="sm" @click="refusing = false">{{ t('common.actions.cancel') }}</DlButton>
            <DlButton type="submit" variant="danger" size="sm" :loading="deciding">{{ t('hcps.requests.refuse') }}</DlButton>
          </div>
        </form>
      </section>

      <section v-if="myCorrection" class="flex flex-wrap items-center gap-3 rounded-[18px] bg-dl-pending/10 px-4 py-3 text-sm">
        <DlIcon icon="tabler-clock" :size="17" class="text-dl-pending" />
        <span class="min-w-0 flex-1"><strong class="text-dl-pending">{{ t('hcps.corrections.mineWaiting') }}</strong> · {{ text.date(myCorrection.created_at) }} · {{ myChanges }}</span>
        <DlButton variant="outline" size="sm" @click="cancelCorrection">{{ t('hcps.corrections.cancel') }}</DlButton>
      </section>
      <section v-if="hcp.corrections?.waiting" class="flex flex-wrap items-center gap-3 rounded-[18px] bg-dl-mist px-4 py-3 text-sm">
        <span class="flex-1">{{ t('hcps.corrections.waitingHere', { n: n(hcp.corrections.waiting) }, hcp.corrections.waiting) }}</span>
        <DlButton variant="dark" size="sm" :to="{ name: 'tenant-hcp-requests', query: { tab: 'corrections' } }">{{ t('hcps.corrections.see') }}</DlButton>
      </section>

      <header class="flex flex-col gap-5 rounded-3xl bg-dl-paper p-5 md:p-6">
        <div class="flex flex-wrap items-center gap-4 md:gap-5">
          <DlAvatar :name="avatarName(hcp.name)" size="xl" tone="signal" />
          <div class="flex min-w-0 flex-1 flex-col gap-2">
            <h1 class="font-display text-[24px] font-extrabold leading-tight tracking-[-0.03em] md:text-[30px]">{{ hcp.name }}</h1>
            <div class="flex flex-wrap items-center gap-1.5">
              <HcpBadges :hcp="hcp" />
              <span class="text-xs text-dl-muted">· {{ text.code(hcp) }} · {{ addedLine }}</span>
            </div>
          </div>
          <DlButton v-if="hcp.can?.correct && !auth.can('hcps.update')" variant="outline" icon="tabler-pencil" class="max-sm:w-full" @click="correcting = true">{{ t('hcps.corrections.propose') }}</DlButton>
          <DlButton v-if="auth.can('hcps.delete')" variant="danger" icon="tabler-trash" class="max-sm:w-full" @click="remove">{{ t('common.actions.delete') }}</DlButton>
        </div>

        <dl v-if="figures.length" class="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <div v-for="figure in figures" :key="figure.key" class="flex min-w-0 flex-col gap-0.5 rounded-2xl bg-dl-mist px-4 py-3">
            <dt class="text-xs text-dl-muted">{{ figure.label }}</dt>
            <dd class="truncate font-display text-[20px] font-extrabold tabular-nums md:text-[22px]" :class="figure.tone">{{ figure.value }}</dd>
            <dd class="truncate text-[11.5px] text-dl-muted">{{ figure.note }}</dd>
          </div>
        </dl>
      </header>

      <DlTabs v-model="tab" :label="hcp.name" :items="tabs">
        <template #overview><HcpOverviewTab :hcp="hcp" @changed="load" /></template>
        <template #consents><HcpConsentsTab :hcp="hcp" @changed="load" /></template>
        <template #cycles><HcpCyclesTab :hcp="hcp" /></template>
        <template #events><HcpEventsTab :hcp="hcp" /></template>
        <template #visits><VisitMiniList :filter="{ 'filter[hcp_id]': hcp.id }" /></template>
      </DlTabs>
    </div>
      <HcpCorrectionPanel v-model:open="correcting" :hcp="hcp" @sent="load" />
    </div>
  </div>
</template>
