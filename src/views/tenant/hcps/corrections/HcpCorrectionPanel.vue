<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, fieldErrors } from '@/api/errors'
import { CORRECTION_REASONS, makesInactive, proposeHcpCorrection, type CorrectionWorkplace, type HcpCorrectionReason } from '@/api/tenant/hcpCorrections'
import type { Hcp, HcpWorkplace } from '@/api/tenant/hcps'
import DlBadge from '@/components/DlBadge.vue'
import DlButton from '@/components/DlButton.vue'
import DlCombobox from '@/components/DlCombobox.vue'
import DlDatePicker from '@/components/DlDatePicker.vue'
import DlIcon from '@/components/DlIcon.vue'
import DlRecordPanel from '@/components/DlRecordPanel.vue'
import DlSteps from '@/components/DlSteps.vue'
import DlTextarea from '@/components/DlTextarea.vue'
import { useToast } from '@/composables/useToast'
import { today } from '@/views/tenant/users/userDisplay'
import HcpFields from '../HcpFields.vue'
import DlSelect from '@/components/DlSelect.vue'
import HcpWorkplaceFields from '../HcpWorkplaceFields.vue'
import { checkPart, emptyWorkplace, toForm, toPayload, type HcpPart, type WorkplaceForm } from '../hcpForm'
import { useHcpLookups } from '../useHcpLookups'
import { useCorrectionText } from './correctionDisplay'

// « Proposer une correction », in the steps of « Ajouter un professionnel »: Pourquoi · Qui · Où · Exerce à.
// The fields start with the record's values; the API keeps what differs. With a reason that ends the practice the
// correction only proposes to make the professional inactive and is sent from the first step.
// Mockup: docs/design/customers-mockups/HcpCorrections.html (frames 2–3)
const props = defineProps<{ hcp: Hcp }>()
const emit = defineEmits<{ sent: [] }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useI18n()
const toast = useToast()
const text = useCorrectionText()
const lookups = useHcpLookups()

const reason = ref<HcpCorrectionReason | null>(null)
const note = ref('')
const form = ref(toForm(props.hcp))
/** Current workplaces: the speciality as it should be, and the day it ended when the person ends it. */
const current = ref<{ workplace: HcpWorkplace; speciality_id: number | null; second: string | number; ending: boolean; end_date: string }[]>([])
// The second speciality (docs/api/hco-proposals.md): `NONE` = none.
const NONE = 'none'
const secondOptions = (first: number | null) => [{ value: NONE, label: t('hcps.workplaces.noSecond') }, ...lookups.specialityOptions.value.filter(option => option.value !== first)]
const added = ref<WorkplaceForm[]>([])
const step = ref(0)
const errors = ref<Record<string, string>>({})
const saving = ref(false)

watch(open, (value) => {
  if (!value) return
  reason.value = null
  note.value = ''
  form.value = toForm(props.hcp)
  current.value = (props.hcp.workplaces ?? []).filter(w => !w.end_date || w.end_date >= today())
    .map(workplace => ({ workplace, speciality_id: workplace.speciality_id, second: workplace.second_speciality_id ?? NONE, ending: false, end_date: today() }))
  added.value = []
  step.value = 0
  errors.value = {}
}, { immediate: true })

const steps = computed(() => [t('hcps.corrections.steps.why'), t('hcps.add.steps.who'), t('hcps.add.steps.where'), t('hcps.add.steps.works')])
const STEP_PARTS: HcpPart[][] = [[], ['identity', 'contact'], ['place'], []]
const messages = computed(() => ({ required: t('users.add.required'), coordinates: t('hcps.fields.gpsInvalid') }))
const inactive = computed(() => makesInactive(reason.value))

function check(index: number) {
  const found: Record<string, string> = {}
  if (index === 0 && !reason.value) found.reason = messages.value.required
  for (const part of STEP_PARTS[index] ?? []) Object.assign(found, checkPart(form.value, part, messages.value))
  if (index === 3) {
    added.value.forEach((workplace, i) => {
      for (const key of ['hco_id', 'speciality_id', 'start_date'] as const)
        if (!workplace[key]) found[`added.${i}.${key}`] = messages.value.required
    })
    current.value.forEach((row, i) => { if (row.ending && !row.end_date) found[`current.${i}.end_date`] = messages.value.required })
  }
  return found
}
function next() {
  errors.value = check(step.value)
  if (!Object.keys(errors.value).length) step.value++
}

// What is sent, and what differs from the record (only a reminder: the API does the real comparison).
const FIELDS = ['name', 'gender', 'phone', 'email', 'fax', 'contacted_by', 'commune_id', 'address', 'latitude', 'longitude'] as const
const pick = (source: ReturnType<typeof toPayload>) => Object.fromEntries(FIELDS.map(key => [key, source[key] ?? null])) as Record<typeof FIELDS[number], string | number | null>
const fields = computed(() => pick(toPayload(form.value, ['identity', 'contact', 'place'])))
const original = computed(() => pick(toPayload(toForm(props.hcp), ['identity', 'contact', 'place'])))
const changedFields = computed(() => FIELDS.filter(key => fields.value[key] !== original.value[key]))
const moved = computed(() => changedFields.value.includes('commune_id') || changedFields.value.includes('address'))
const pointChanged = computed(() => changedFields.value.includes('latitude') || changedFields.value.includes('longitude'))
const workplaces = computed<CorrectionWorkplace[]>(() => [
  ...current.value.flatMap((row): CorrectionWorkplace[] => {
    if (row.ending) return [{ action: 'end', id: row.workplace.id, end_date: row.end_date }]
    const second = row.second === NONE ? null : Number(row.second)
    const changed = row.speciality_id !== row.workplace.speciality_id || second !== (row.workplace.second_speciality_id ?? null)
    return row.speciality_id && changed ? [{ action: 'speciality', id: row.workplace.id, speciality_id: row.speciality_id, second_speciality_id: second }] : []
  }),
  ...added.value.filter(w => w.hco_id && w.speciality_id && w.start_date)
    .map((w): CorrectionWorkplace => ({ action: 'add', hco_id: w.hco_id as number, speciality_id: w.speciality_id as number, second_speciality_id: w.second_speciality_id, start_date: w.start_date })),
])
/** The reminder of the last step: one line per change, with the field's name. */
const recap = computed(() => [
  ...changedFields.value.filter(key => key !== 'longitude').map(key => text.label(key === 'latitude' ? 'gps' : key)),
  ...(moved.value && !pointChanged.value && props.hcp.latitude !== null ? [t('hcps.corrections.gpsWillClear')] : []),
  ...workplaces.value.map(item => t(`hcps.corrections.field.workplace_${item.action}`)),
])

async function send() {
  errors.value = check(step.value)
  if (Object.keys(errors.value).length) return
  saving.value = true
  try {
    await proposeHcpCorrection(props.hcp.id, {
      reason: reason.value as HcpCorrectionReason,
      note: note.value.trim() || null,
      ...(inactive.value ? {} : { fields: fields.value as never, workplaces: workplaces.value }),
    })
    toast.success(t('hcps.corrections.toast.sent', { name: props.hcp.name }))
    open.value = false
    emit('sent')
  }
  catch (error) {
    // The API names the fields `fields.email`: back to the step that holds the first one.
    const found = Object.fromEntries(Object.entries(fieldErrors(error)).map(([key, message]) => [key.replace(/^fields\./, ''), message]))
    if (!Object.keys(found).length || found.reason || found.fields || Object.keys(found).some(key => key.startsWith('workplaces'))) {
      toast.error(found.reason ?? found.fields ?? Object.values(found)[0] ?? errorMessage(error) ?? t('studio.list.toast.failed'))
      return
    }
    errors.value = found
    step.value = Object.keys(found).some(key => ['name', 'gender', 'phone', 'email', 'fax', 'contacted_by'].includes(key)) ? 1 : 2
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <DlRecordPanel v-model:open="open" :title="t('hcps.corrections.propose')" :description="hcp.name">
    <form id="hcp-correction" class="flex flex-col gap-4" @submit.prevent="step < 3 && !inactive ? next() : send()">
      <DlSteps :steps="steps" :current="step" :class="inactive && 'opacity-60'" />

      <template v-if="step === 0">
        <fieldset class="flex flex-col gap-1.5">
          <legend class="mb-1.5 text-[13px] font-semibold">{{ t('hcps.corrections.columns.reason') }}</legend>
          <label
            v-for="value in CORRECTION_REASONS"
            :key="value"
            class="flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm"
            :class="reason === value ? 'border-dl-fg ring-1 ring-dl-fg' : 'border-dl-line hover:bg-dl-mist'"
          >
            <input v-model="reason" type="radio" name="correction-reason" :value="value" class="h-4 w-4 accent-dl-ink">{{ t(`hcps.corrections.reason.${value}`) }}
          </label>
          <span v-if="errors.reason" class="text-xs text-dl-rejected">{{ errors.reason }}</span>
        </fieldset>
        <p v-if="inactive" class="flex gap-2 rounded-xl bg-dl-pending/10 px-3 py-2.5 text-[12.5px] text-dl-pending">
          <DlIcon icon="tabler-circle-off" :size="16" class="mt-px shrink-0" />{{ t('hcps.corrections.inactiveHint') }}
        </p>
        <DlTextarea v-model="note" :label="t('hcps.corrections.noteOptional')" :rows="3" />
      </template>

      <template v-else-if="step === 1">
        <p class="text-xs text-dl-muted">{{ t('hcps.corrections.fieldsHint') }}</p>
        <HcpFields v-model:form="form" part="identity" fixed-type :errors="errors" />
        <HcpFields v-model:form="form" part="contact" :errors="errors" />
      </template>

      <template v-else-if="step === 2">
        <HcpFields v-model:form="form" part="place" :errors="errors" />
        <p v-if="moved && !pointChanged && hcp.latitude !== null" class="rounded-xl bg-dl-pending/10 px-3 py-2 text-[12.5px] text-dl-pending">{{ t('hcps.corrections.gpsHint') }}</p>
      </template>

      <template v-else>
        <section v-for="(row, index) in current" :key="row.workplace.id" class="flex flex-col gap-2.5 rounded-2xl border border-dl-line p-3">
          <div class="flex flex-wrap items-center gap-2">
            <strong class="text-[13px] font-semibold">{{ row.workplace.hco?.name }}</strong>
            <DlBadge v-if="row.workplace.is_main" size="sm">{{ t('hcps.corrections.main') }}</DlBadge>
            <label class="ms-auto flex cursor-pointer items-center gap-2 text-[13px] text-dl-muted">
              <input v-model="row.ending" type="checkbox" class="h-[18px] w-[18px] accent-dl-ink">{{ t('hcps.corrections.endWorkplace') }}
            </label>
          </div>
          <DlDatePicker v-if="row.ending" v-model="row.end_date" :label="t('hcps.corrections.endedOn')" :min="row.workplace.start_date ?? undefined" :error="errors[`current.${index}.end_date`]" />
          <div v-else class="grid grid-cols-2 gap-2.5">
            <DlCombobox v-model="row.speciality_id" :label="t('hcps.workplaces.speciality')" :options="lookups.specialityOptions.value" />
            <DlSelect v-model="row.second" :label="`${t('hcps.workplaces.second')} ${t('hcps.workplaces.optional')}`" :options="secondOptions(row.speciality_id)" />
          </div>
        </section>
        <section v-for="(_, index) in added" :key="`new-${index}`" class="flex flex-col gap-2 rounded-2xl border border-dl-fg p-3">
          <div class="flex items-center justify-between">
            <DlBadge size="sm" tone="info">{{ t('hcps.corrections.newWorkplace') }}</DlBadge>
            <button type="button" class="text-[13px] font-semibold text-dl-muted hover:underline" @click="added.splice(index, 1)">{{ t('hcps.workplaces.remove') }}</button>
          </div>
          <HcpWorkplaceFields
            v-model:form="added[index]!"
            :errors="{ hco_id: errors[`added.${index}.hco_id`], speciality_id: errors[`added.${index}.speciality_id`], start_date: errors[`added.${index}.start_date`] }"
          />
        </section>
        <DlButton variant="outline" size="sm" icon="tabler-plus" class="self-start" @click="added.push(emptyWorkplace())">{{ t('hcps.workplaces.add') }}</DlButton>

        <div class="flex flex-col gap-1 rounded-xl bg-dl-mist px-3 py-2.5 text-[12.5px] text-dl-body">
          <strong class="text-dl-fg">{{ t('hcps.corrections.recap', recap.length) }}</strong>
          <span v-for="line in recap" :key="line">{{ line }}</span>
        </div>
      </template>
    </form>

    <template #footer>
      <DlButton v-if="step === 0" variant="ghost" @click="open = false">{{ t('common.actions.cancel') }}</DlButton>
      <DlButton v-else variant="ghost" @click="step--">{{ t('users.add.back') }}</DlButton>
      <DlButton v-if="step < 3 && !inactive" type="submit" form="hcp-correction" variant="dark" class="ms-auto">{{ t('users.add.next') }}</DlButton>
      <DlButton v-else type="submit" form="hcp-correction" variant="primary" icon="tabler-send" class="ms-auto" :loading="saving" :disabled="!inactive && !recap.length">
        {{ t('hcps.corrections.send') }}
      </DlButton>
    </template>
  </DlRecordPanel>
</template>
