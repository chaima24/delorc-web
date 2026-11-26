<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, fieldErrors } from '@/api/errors'
import { createVisitTour, deleteVisitTour, fetchVisitTour, updateVisitTour } from '@/api/tenant/visitBulk'
import { fetchPlanningProfessionals, type PlanningProfessional } from '@/api/tenant/visitPlanning'
import DlButton from '@/components/DlButton.vue'
import DlIconButton from '@/components/DlIconButton.vue'
import DlInput from '@/components/DlInput.vue'
import DlRecordPanel from '@/components/DlRecordPanel.vue'
import { useConfirm } from '@/composables/useConfirm'
import { useToast } from '@/composables/useToast'

// A tour: a name and the professionals of one's cycle in visiting order (docs/api/visit-bulk-planning.md). Created
// empty, from the ticked professionals, or changed; only its owner opens this panel.
// Mockup: docs/design/visits-mockups/BulkPlanning.html (frame 5)
interface Member { id: number; name: string; sub: string; color: string | null; inCycle: boolean }
const props = defineProps<{ tourId: number | null; date: string; initial?: PlanningProfessional[] }>()
const emit = defineEmits<{ saved: [] }>()
const open = defineModel<boolean>('open', { default: false })
const { t, n } = useI18n()
const toast = useToast()
const { confirm } = useConfirm()

const name = ref('')
const members = ref<Member[]>([])
const errors = ref<Record<string, string>>({})
const saving = ref(false)
const search = ref('')
const found = ref<PlanningProfessional[]>([])

const fromPro = (pro: PlanningProfessional): Member => ({
  id: pro.hcp.id, name: pro.hcp.name, sub: [pro.hcp.speciality, pro.hcp.commune].filter(Boolean).join(' · '), color: pro.segment?.color ?? null, inCycle: !pro.off_list,
})

watch(open, async (value) => {
  if (!value) return
  errors.value = {}
  search.value = ''
  found.value = []
  if (!props.tourId) {
    name.value = ''
    members.value = (props.initial ?? []).filter(pro => !pro.off_list).map(fromPro)
    return
  }
  try {
    const tour = await fetchVisitTour(props.tourId, props.date)
    name.value = tour.name
    members.value = (tour.professionals ?? []).map(pro => ({
      id: pro.id, name: pro.name, sub: [pro.speciality, pro.commune].filter(Boolean).join(' · '), color: pro.segment?.color ?? null, inCycle: pro.in_cycle,
    }))
  }
  catch {
    toast.error(t('studio.list.toast.failed'))
  }
}, { immediate: true })

// Adding: professionals of one's cycle that match, not already in the tour.
let timer: ReturnType<typeof setTimeout> | undefined
watch(search, (value) => {
  clearTimeout(timer)
  timer = setTimeout(async () => {
    if (!value.trim()) {
      found.value = []
      return
    }
    const result = await fetchPlanningProfessionals({ date: props.date, q: value.trim(), per_page: 8 }).catch(() => null)
    found.value = (result?.items ?? []).filter(pro => !pro.off_list && !members.value.some(member => member.id === pro.hcp.id))
  }, 300)
})
function add(pro: PlanningProfessional) {
  members.value = [...members.value, fromPro(pro)]
  found.value = found.value.filter(row => row.hcp.id !== pro.hcp.id)
}
function move(index: number, by: -1 | 1) {
  const list = [...members.value]
  const [item] = list.splice(index, 1)
  list.splice(index + by, 0, item!)
  members.value = list
}

async function save() {
  saving.value = true
  errors.value = {}
  try {
    const body = { name: name.value.trim(), hcp_ids: members.value.map(member => member.id) }
    if (props.tourId) await updateVisitTour(props.tourId, body, props.date)
    else await createVisitTour(body, props.date)
    toast.success(t('visits.tours.saved', { name: body.name }))
    open.value = false
    emit('saved')
  }
  catch (error) {
    errors.value = fieldErrors(error)
    if (!errors.value.name && !errors.value.hcp_ids) toast.error(errorMessage(error) ?? t('studio.list.toast.failed'))
  }
  finally {
    saving.value = false
  }
}
async function remove() {
  if (!props.tourId) return
  const ok = await confirm({ title: t('visits.tours.deleteTitle', { name: name.value }), confirmButtonText: t('common.actions.delete'), icon: 'warning' })
  if (!ok) return
  try {
    await deleteVisitTour(props.tourId)
    toast.success(t('visits.tours.deleted'))
    open.value = false
    emit('saved')
  }
  catch (error) {
    toast.error(errorMessage(error) ?? t('studio.list.toast.failed'))
  }
}
</script>

<template>
  <DlRecordPanel v-model:open="open" :title="t(tourId ? 'visits.tours.edit' : 'visits.tours.new')" :description="t('visits.tours.hint')">
    <form id="visit-tour" class="flex flex-col gap-3.5" @submit.prevent="save">
      <DlInput v-model="name" :label="t('visits.tours.name')" :placeholder="t('visits.tours.namePlaceholder')" :error="errors.name" />
      <div class="flex flex-col gap-1">
        <div class="flex items-baseline justify-between">
          <strong class="text-[13px]">{{ t('visits.tours.members', { n: n(members.length) }) }}</strong>
          <span class="text-xs text-dl-muted">{{ t('visits.tours.orderHint') }}</span>
        </div>
        <p v-if="!members.length" class="rounded-xl bg-dl-mist px-3 py-2 text-xs text-dl-muted">{{ t('visits.tours.empty') }}</p>
        <ol class="flex flex-col">
          <li v-for="(member, index) in members" :key="member.id" class="flex items-center gap-2 border-b border-dl-line-soft py-1.5 text-[13px]">
            <span class="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-dl-line-soft text-[11.5px] font-bold">{{ index + 1 }}</span>
            <i class="h-[9px] w-[9px] shrink-0 rounded-[3px]" :style="{ background: member.color ?? 'rgb(var(--dl-line))' }" />
            <span class="min-w-0 flex-1">
              <strong class="block truncate font-semibold">{{ member.name }}</strong>
              <small class="block truncate text-xs" :class="member.inCycle ? 'text-dl-muted' : 'text-dl-pending'">{{ member.inCycle ? member.sub : t('visits.tours.outOfCycle') }}</small>
            </span>
            <DlIconButton icon="tabler-arrow-up" variant="ghost" :size="28" :label="t('visits.tours.up')" :disabled="index === 0" @click="move(index, -1)" />
            <DlIconButton icon="tabler-arrow-down" variant="ghost" :size="28" :label="t('visits.tours.down')" :disabled="index === members.length - 1" @click="move(index, 1)" />
            <DlIconButton icon="tabler-x" variant="ghost" :size="28" :label="t('visits.tours.remove')" @click="members.splice(index, 1)" />
          </li>
        </ol>
        <span v-if="errors.hcp_ids" class="text-xs text-dl-rejected">{{ errors.hcp_ids }}</span>
      </div>
      <DlInput v-model="search" type="search" icon="tabler-search" :label="t('visits.tours.add')" :placeholder="t('visits.planning.list.search')" />
      <ul v-if="found.length" class="flex flex-col">
        <li v-for="pro in found" :key="pro.hcp.id">
          <button type="button" class="flex w-full items-center gap-2 border-b border-dl-line-soft py-1.5 text-start text-[13px] hover:bg-dl-mist" @click="add(pro)">
            <i class="h-[9px] w-[9px] shrink-0 rounded-[3px]" :style="{ background: pro.segment?.color ?? 'rgb(var(--dl-line))' }" />
            <span class="min-w-0 flex-1 truncate"><strong class="font-semibold">{{ pro.hcp.name }}</strong> <small class="text-xs text-dl-muted">{{ pro.hcp.speciality }}</small></span>
            <span class="text-xs font-semibold text-dl-fg">+ {{ t('visits.tours.addOne') }}</span>
          </button>
        </li>
      </ul>
    </form>
    <template #footer>
      <DlButton v-if="tourId" variant="ghost" icon="tabler-trash" class="text-dl-rejected!" @click="remove">{{ t('common.actions.delete') }}</DlButton>
      <DlButton v-else variant="ghost" @click="open = false">{{ t('common.actions.cancel') }}</DlButton>
      <DlButton type="submit" form="visit-tour" variant="primary" class="ms-auto" :loading="saving" :disabled="!name.trim() || !members.length">{{ t('common.actions.save') }}</DlButton>
    </template>
  </DlRecordPanel>
</template>
