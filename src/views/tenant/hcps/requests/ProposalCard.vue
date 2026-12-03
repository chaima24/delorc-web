<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, fieldErrors } from '@/api/errors'
import { approveHcoRequest, refuseHcoRequest, type Hco } from '@/api/tenant/hcos'
import { approveHcpRequest, refuseHcpRequest, type Hcp, type HcpRequestRow, type HcpRequestState, type HcpWorkplace } from '@/api/tenant/hcps'
import DlAvatar from '@/components/DlAvatar.vue'
import DlButton from '@/components/DlButton.vue'
import DlIcon from '@/components/DlIcon.vue'
import DlInput from '@/components/DlInput.vue'
import { useToast } from '@/composables/useToast'
import { useUserText } from '@/views/tenant/users/userDisplay'
import { useHcoText } from '@/views/tenant/hcos/hcoForm'
import { avatarName, useHcpText } from '../hcpForm'

// One card of Professionnels › Demandes (docs/api/hco-proposals.md): a professional's proposal (with the new establishment
// proposed with it) or an establishment proposed alone. The ids it lacks are filled here before « Valider ».
// Mockup: docs/design/customers-mockups/HcoProposals.html (frames 3, 6)
const props = defineProps<{ row: HcpRequestRow; state: HcpRequestState; ticked?: boolean; tickable?: boolean; canMerge?: boolean }>()
const emit = defineEmits<{ toggle: []; decided: [] }>()
const { t } = useI18n()
const toast = useToast()
const text = useHcpText()
const hcoText = useHcoText()
const userText = useUserText()

const isHcp = computed(() => props.row.kind === 'hcp')
const hcp = computed(() => (props.row.kind === 'hcp' ? props.row as Hcp : null))
const hco = computed(() => (props.row.kind === 'hco' ? props.row as Hco : null))
const person = (user?: { full_name: string } | null) => user?.full_name ?? '—'

/** The establishment proposed with the professional (decided with it). */
const newHco = computed(() => hcp.value?.current_workplaces?.find(workplace => workplace.hco?.proposed_with === hcp.value?.id)?.hco ?? null)
const workplace = computed<HcpWorkplace | undefined>(() => hcp.value?.current_workplaces?.[0])
const subLine = computed(() => {
  if (hco.value) return [t('hcps.requests.kindHco'), hcoText.kind(hco.value), hco.value.commune?.name].filter(Boolean).join(' · ')
  const value = hcp.value as Hcp
  const place = workplace.value?.hco ? `${workplace.value.hco.name}${newHco.value ? ` ${t('hcps.requests.newSuffix')}` : ''}` : null
  return [text.type(value.type), text.specialities(workplace.value), place, value.commune?.name].filter(Boolean).join(' · ')
})
const facts = computed(() => {
  if (hco.value) {
    return [
      { label: t('hcps.fields.oneKeyId'), value: hco.value.one_key_id || '—' },
      { label: t('hcos.fields.parent'), value: hco.value.parent?.name ?? '—' },
      { label: t('hcps.fields.address'), value: hco.value.address || '—' },
      { label: t('hcps.fields.phone'), value: hco.value.phone || '—' },
    ]
  }
  const value = hcp.value as Hcp
  return [
    { label: t('hcps.read.place'), value: text.place(value) },
    { label: t('hcps.fields.phone'), value: value.phone || '—' },
    { label: t('hcps.fields.oneKeyId'), value: value.one_key_id || '—' },
    { label: t('hcps.fields.gps'), value: value.latitude != null && value.longitude != null ? `${value.latitude}, ${value.longitude}` : '—' },
  ]
})

// The ids to fill before approving: `one_key_id`, `wkp_id`, `hcos.{id}`.
const missing = computed(() => (props.state === 'waiting' ? props.row.missing ?? [] : []))
const ids = reactive<Record<string, string>>({})
const idErrors = ref<Record<string, string>>({})
const idLabel = (key: string) => {
  if (key.startsWith('hcos.')) return t('hcps.requests.idOf', { id: t('hcps.fields.oneKeyId'), name: newHco.value?.name ?? '' })
  return t('hcps.requests.idOf', { id: t(key === 'wkp_id' ? 'hcps.fields.wkpId' : 'hcps.fields.oneKeyId'), name: props.row.name })
}
const filled = computed(() => missing.value.every(key => ids[key]?.trim()))
const usedBy = computed(() => (props.state === 'waiting' ? hco.value?.used_by ?? [] : []))

const busy = ref(false)
const refusing = ref(false)
const reason = ref('')
const reasonError = ref('')
async function approve() {
  busy.value = true
  idErrors.value = {}
  try {
    const value = (key: string) => ids[key]?.trim() || undefined
    if (hcp.value) {
      const hcos = Object.fromEntries(missing.value.filter(key => key.startsWith('hcos.')).map(key => [Number(key.slice(5)), value(key) as string]))
      await approveHcpRequest(hcp.value.id, { one_key_id: value('one_key_id'), wkp_id: value('wkp_id'), hcos })
    }
    else await approveHcoRequest(props.row.id, value('one_key_id'))
    toast.success(t(isHcp.value ? 'hcps.requests.approved' : 'hcos.proposal.approved', { name: props.row.name }))
    emit('decided')
  }
  catch (error) {
    idErrors.value = fieldErrors(error)
    toast.error(idErrors.value.status ?? errorMessage(error) ?? t('studio.list.toast.failed'))
  }
  finally {
    busy.value = false
  }
}
async function refuse() {
  if (!reason.value.trim()) {
    reasonError.value = t('users.add.required')
    return
  }
  busy.value = true
  try {
    await (hcp.value ? refuseHcpRequest(hcp.value.id, reason.value.trim()) : refuseHcoRequest(props.row.id, reason.value.trim()))
    toast.success(t('hcps.requests.refused', { name: props.row.name }))
    refusing.value = false
    emit('decided')
  }
  catch (error) {
    toast.error(errorMessage(error) ?? t('studio.list.toast.failed'))
  }
  finally {
    busy.value = false
  }
}
const pageLink = computed(() => (hcp.value ? { name: 'tenant-hcp-detail', params: { id: hcp.value.id } } : { name: 'tenant-hcos', query: { id: props.row.id } }))
</script>

<template>
  <section class="flex flex-col gap-2.5 rounded-[20px] bg-dl-paper p-4" :class="ticked && 'ring-2 ring-dl-ink dark:ring-dl-fg'" :aria-label="row.name">
    <div class="flex flex-wrap items-start gap-3">
      <input v-if="tickable" type="checkbox" class="mt-2.5 h-[18px] w-[18px] accent-dl-ink" :checked="ticked" :aria-label="row.name" @change="emit('toggle')">
      <DlAvatar v-if="isHcp" :name="avatarName(row.name)" size="md" tone="neutral" />
      <span v-else class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-dl-line-soft text-dl-body"><DlIcon icon="tabler-building-hospital" :size="18" /></span>
      <div class="flex min-w-0 flex-1 flex-col">
        <strong class="text-[15px]">{{ row.name }}</strong>
        <span class="text-[13px] text-dl-muted">{{ subLine }}</span>
      </div>
      <span class="text-[12.5px] text-dl-muted">{{ t('hcps.requests.by', { name: person(row.added_by), date: userText.dateTime(row.created_at) }) }}</span>
    </div>

    <div v-if="newHco" class="ms-0 flex flex-col gap-2 rounded-2xl border border-dashed border-dl-line p-3 md:ms-[52px]">
      <span class="inline-flex w-fit items-center gap-1.5 rounded-full bg-dl-cobalt/10 px-2.5 py-1 text-xs font-semibold text-dl-cobalt">
        <DlIcon icon="tabler-building-hospital" :size="14" />{{ t('hcps.requests.newHco') }}
      </span>
      <dl class="grid grid-cols-2 gap-2 text-[13px] md:grid-cols-4">
        <div><dt class="text-[11.5px] text-dl-muted">{{ t('hcos.fields.name') }}</dt><dd>{{ newHco.name }}</dd></div>
        <div><dt class="text-[11.5px] text-dl-muted">{{ t('hcos.fields.type') }}</dt><dd>{{ newHco.type ? t(`hcos.types.${newHco.type}`) : '—' }}</dd></div>
        <div><dt class="text-[11.5px] text-dl-muted">{{ t('hcps.fields.commune') }}</dt><dd>{{ newHco.commune?.name ?? '—' }}</dd></div>
        <div><dt class="text-[11.5px] text-dl-muted">{{ t('hcps.fields.phone') }}</dt><dd>{{ newHco.phone || '—' }}</dd></div>
      </dl>
    </div>

    <dl class="grid grid-cols-2 gap-2 text-[13px] md:ms-[52px] md:grid-cols-4">
      <div v-for="fact in facts" :key="fact.label" class="min-w-0"><dt class="text-[11.5px] text-dl-muted">{{ fact.label }}</dt><dd class="truncate">{{ fact.value }}</dd></div>
    </dl>

    <slot />

    <p v-if="usedBy.length" class="flex gap-2 rounded-xl bg-dl-mist px-3 py-2 text-[13px] text-dl-body">
      <DlIcon icon="tabler-info-circle" :size="16" class="mt-px text-dl-muted" />{{ t('hcos.proposal.usedBy', { names: usedBy.map(item => item.name).join(', ') }) }}
    </p>

    <div v-if="missing.length && !refusing" class="flex flex-col gap-2.5 rounded-2xl px-3 py-3" :class="filled ? 'bg-dl-mist' : 'bg-dl-pending/10'">
      <strong class="flex items-center gap-1.5 text-[13px]" :class="filled ? 'text-dl-fg' : 'text-dl-pending'">
        <DlIcon :icon="filled ? 'tabler-check' : 'tabler-alert-triangle'" :size="16" />{{ t(filled ? 'hcps.requests.idsFilled' : 'hcps.requests.idsToFill') }}
      </strong>
      <div class="grid gap-2.5 md:grid-cols-3">
        <DlInput v-for="key in missing" :key="key" v-model="ids[key]" :label="idLabel(key)" :error="idErrors[key]" />
      </div>
    </div>

    <p v-if="state === 'refused'" class="rounded-xl bg-dl-rejected/10 px-3 py-2 text-[13px]">
      <strong class="text-dl-rejected">{{ t('hcps.requests.refusedBy', { name: person(row.decided_by), date: text.date(row.decided_at) }) }}</strong> “{{ row.refusal_reason }}”
    </p>
    <p v-else-if="state === 'approved'" class="text-[13px] text-dl-muted">{{ t('hcps.requests.approvedBy', { name: person(row.decided_by), date: text.date(row.decided_at) }) }}</p>

    <form v-if="refusing" class="flex flex-col gap-2 rounded-xl border border-dl-line p-3" @submit.prevent="refuse">
      <label class="flex flex-col gap-1.5">
        <span class="text-[13px] font-semibold">{{ t('hcps.requests.reason', { name: person(row.added_by) }) }}</span>
        <textarea v-model="reason" rows="2" class="rounded-xl border border-dl-line bg-dl-paper px-3.5 py-2.5 text-sm outline-hidden focus:ring-2 focus:ring-dl-cobalt" />
        <span v-if="reasonError" class="text-xs text-dl-rejected">{{ reasonError }}</span>
      </label>
      <div class="flex justify-end gap-2">
        <DlButton variant="outline" size="sm" @click="refusing = false">{{ t('common.actions.cancel') }}</DlButton>
        <DlButton type="submit" variant="danger" size="sm" :loading="busy">{{ t('hcps.requests.refuse') }}</DlButton>
      </div>
    </form>
    <div v-else class="flex flex-wrap justify-end gap-2">
      <DlButton variant="ghost" size="sm" icon-end="tabler-arrow-up-right" :to="pageLink">{{ t('hcps.map.open') }}</DlButton>
      <template v-if="state === 'waiting'">
        <DlButton variant="outline" size="sm" class="text-dl-rejected!" @click="refusing = true; reason = ''; reasonError = ''">{{ t('hcps.requests.refuseEllipsis') }}</DlButton>
        <DlButton variant="primary" size="sm" :loading="busy" :disabled="!filled" @click="approve">{{ t('hcps.requests.approve') }}</DlButton>
      </template>
    </div>
  </section>
</template>
