<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage } from '@/api/errors'
import { fetchMoveTargets, moveProfessionals, previewMove, type CycleDetail, type CycleMoveMode, type CycleMovePlan, type CycleMoveTarget } from '@/api/tenant/cycles'
import DlButton from '@/components/DlButton.vue'
import DlCombobox from '@/components/DlCombobox.vue'
import DlIcon from '@/components/DlIcon.vue'
import DlRecordPanel from '@/components/DlRecordPanel.vue'
import DlSelect from '@/components/DlSelect.vue'
import { refreshOnFocus } from '@/composables/refreshOnFocus'
import { useToast } from '@/composables/useToast'
import { roleLabel } from '@/views/tenant/settings/shared/lookups'
import { useCycleText } from './cycleDisplay'

// « Copier / déplacer » the ticked professionals into one other cycle (docs/api/cycle-move-refresh.md, mockup
// plan-mockups/CycleMoveRefresh.html frames 2–3). A preview comes as soon as the cycle is chosen; the API works it out
// again when saving. Example: 40 ticked → « 37 arrivés chez Lina · 3 déjà dans son cycle · 2 gardés aussi chez Karim ».
const props = defineProps<{ cycle: CycleDetail; targetIds: number[] }>()
const emit = defineEmits<{ moved: [] }>()
const open = defineModel<boolean>('open', { default: false })
const { t, n } = useI18n()
const text = useCycleText()
const toast = useToast()

const mode = ref<CycleMoveMode>('move')
const MODES: CycleMoveMode[] = ['move', 'copy']
const source = computed(() => props.cycle.user?.full_name ?? '')
const count = computed(() => props.targetIds.length)

// The people (20 at most, searched on the server as you type) and the chosen one's cycles.
const people = ref<CycleMoveTarget[]>([])
const search = ref('')
const personId = ref<number | null>(null)
const cycleId = ref<number | null>(null)
async function loadPeople() {
  try {
    const found = await fetchMoveTargets(props.cycle.id, search.value.trim())
    // Keep the chosen person in the list while another name is typed.
    const chosen = people.value.find(person => person.id === personId.value)
    people.value = chosen && !found.some(person => person.id === chosen.id) ? [chosen, ...found] : found
  }
  catch {
    toast.error(t('studio.list.toast.failed'))
  }
}
let typing: ReturnType<typeof setTimeout> | undefined
watch(search, () => { clearTimeout(typing); typing = setTimeout(loadPeople, 250) })
loadPeople()
refreshOnFocus(loadPeople)

const person = computed(() => people.value.find(row => row.id === personId.value) ?? null)
const personOptions = computed(() => people.value.map(row => ({ value: row.id, label: row.full_name, hint: [roleLabel(row.role), row.team].filter(Boolean).join(' · ') })))
const cycleOptions = computed(() => (person.value?.cycles ?? []).map(row => ({ value: row.id, label: `${text.period(row.start_date, row.end_date)} · ${t(`cycles.state.${row.state}`)}` })))
// A new person: their cycle with the same dates is pre-selected, else their first one.
watch(personId, () => {
  const cycles = person.value?.cycles ?? []
  cycleId.value = (cycles.find(row => row.same_dates) ?? cycles[0])?.id ?? null
})
const others = computed(() => (person.value?.cycles ?? []).filter(row => row.id !== cycleId.value))

// The preview, asked again when the mode or the cycle changes.
const plan = ref<CycleMovePlan | null>(null)
let asked = 0
async function loadPlan() {
  const mine = ++asked
  plan.value = null
  if (!cycleId.value) return
  try {
    const result = await previewMove(props.cycle.id, { mode: mode.value, to_cycle_id: cycleId.value, target_ids: props.targetIds })
    if (mine === asked) plan.value = result
  }
  catch (failure) {
    toast.error(errorMessage(failure) ?? t('studio.list.toast.failed'))
  }
}
watch([mode, cycleId], loadPlan)

const to = computed(() => person.value?.full_name ?? '')
const lines = computed(() => {
  if (!plan.value) return []
  const rows = [
    { key: 'arrive', value: plan.value.arrive },
    { key: 'already', value: plan.value.already },
  ]
  if (mode.value === 'move') rows.push({ key: 'leave', value: plan.value.leave }, { key: 'kept', value: plan.value.kept })
  return rows
})

const saving = ref(false)
async function save() {
  if (!cycleId.value) return
  saving.value = true
  try {
    const done = await moveProfessionals(props.cycle.id, { mode: mode.value, to_cycle_id: cycleId.value, target_ids: props.targetIds })
    const parts = [
      t('cycles.move.toast.arrive', { n: n(done.arrive), to: done.to.full_name ?? '' }, done.arrive),
      done.already ? t('cycles.move.toast.already', { n: n(done.already) }, done.already) : '',
      done.kept ? t('cycles.move.toast.kept', { n: n(done.kept), from: source.value }, done.kept) : '',
    ]
    toast.success(parts.filter(Boolean).join(' · '))
    emit('moved')
    open.value = false
  }
  catch (failure) {
    toast.error(errorMessage(failure) ?? t('studio.list.toast.failed'))
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <DlRecordPanel
    v-model:open="open"
    :title="t('cycles.move.title', { n: n(count) }, count)"
    :description="t('cycles.move.from', { person: source, period: text.period(cycle.start_date, cycle.end_date) })"
  >
    <div class="flex flex-col gap-4">
      <div class="flex flex-col gap-2">
        <span class="text-[13px] font-semibold">{{ t('cycles.move.what') }}</span>
        <label
          v-for="option in MODES"
          :key="option"
          class="flex cursor-pointer items-start gap-3 rounded-2xl px-3.5 py-3 text-[13px]"
          :class="mode === option ? 'border-2 border-dl-fg bg-dl-signal-soft' : 'border border-dl-line'"
        >
          <input v-model="mode" type="radio" name="move-mode" :value="option" class="mt-0.5 h-[18px] w-[18px] accent-dl-ink">
          <span><b class="block text-sm">{{ t(`cycles.move.mode.${option}.title`) }}</b><small class="text-dl-muted">{{ t(`cycles.move.mode.${option}.text`, { person: source }) }}</small></span>
        </label>
      </div>

      <DlCombobox v-model="personId" v-model:search="search" :label="t('cycles.move.to')" :options="personOptions" :placeholder="t('cycles.move.toPlaceholder')" />
      <div v-if="person" class="flex flex-col gap-1.5">
        <DlSelect v-model="cycleId" :label="t('cycles.move.cycle')" :options="cycleOptions" />
        <small v-if="others.length" class="text-xs text-dl-muted">
          {{ t('cycles.move.alsoPossible', { list: others.map(row => `${text.period(row.start_date, row.end_date)} (${t(`cycles.state.${row.state}`)})`).join(', ') }) }}
        </small>
      </div>

      <template v-if="plan">
        <dl class="flex flex-col overflow-hidden rounded-2xl border border-dl-line text-[13px]">
          <div v-for="line in lines" :key="line.key" class="flex items-center justify-between gap-3 border-b border-dl-line-soft px-3.5 py-2.5 last:border-b-0">
            <dt>{{ t(`cycles.move.preview.${line.key}`, { to, from: source }) }}</dt>
            <dd class="font-bold tabular-nums">{{ n(line.value) }}</dd>
          </div>
        </dl>
        <p class="text-xs text-dl-muted">{{ t('cycles.move.grid', { to }) }}</p>
        <p v-if="plan.kept" role="note" class="flex gap-2 rounded-xl bg-dl-pending/10 px-3 py-2.5 text-[12.5px] text-dl-body">
          <DlIcon icon="tabler-alert-triangle" :size="16" class="mt-px shrink-0 text-dl-pending" />
          <span>{{ t('cycles.move.keptNote', { names: plan.kept_names.join(', '), from: source, to }, plan.kept) }}</span>
        </p>
      </template>
      <p v-else-if="person && !person.cycles.length" class="text-[13px] text-dl-muted">{{ t('cycles.move.noCycle') }}</p>
    </div>

    <template #footer>
      <DlButton variant="ghost" @click="open = false">{{ t('common.actions.cancel') }}</DlButton>
      <DlButton variant="dark" class="ms-auto" :icon="mode === 'move' ? 'tabler-transfer' : 'tabler-copy'" :disabled="!plan" :loading="saving" @click="save">
        {{ t(`cycles.move.run.${mode}`, { n: n(count) }, count) }}
      </DlButton>
    </template>
  </DlRecordPanel>
</template>
