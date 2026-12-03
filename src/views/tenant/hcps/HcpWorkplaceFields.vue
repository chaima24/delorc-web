<script setup lang="ts">
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { HCO_TYPES } from '@/api/tenant/hcos'
import DlCombobox from '@/components/DlCombobox.vue'
import DlDatePicker from '@/components/DlDatePicker.vue'
import DlIcon from '@/components/DlIcon.vue'
import DlInput from '@/components/DlInput.vue'
import DlSelect from '@/components/DlSelect.vue'
import { emptyNewHco, type WorkplaceForm } from './hcpForm'
import { useHcpLookups } from './useHcpLookups'

// One workplace: organisation + speciality (+ an optional second one, shown only) + first day.
// With `allowNew` (« Ajouter un professionnel »), an establishment not in the list can be typed here (docs/api/hco-proposals.md).
const props = defineProps<{ errors?: Record<string, string | undefined>; allowNew?: boolean; optionalOneKey?: boolean }>()
const form = defineModel<WorkplaceForm>('form', { required: true })
const { t } = useI18n()
const lookups = useHcpLookups()

const hco = computed({
  get: () => form.value.hco_id,
  set: value => { form.value.hco_id = value == null ? null : Number(value) },
})
const speciality = computed({
  get: () => form.value.speciality_id,
  set: value => { form.value.speciality_id = value == null ? null : Number(value) },
})
const NONE = 'none'
const second = computed({
  get: () => form.value.second_speciality_id ?? NONE,
  set: value => { form.value.second_speciality_id = value == null || value === NONE ? null : Number(value) },
})
// The author's own waiting establishments are offered too, marked.
const hcoOptions = computed(() => lookups.hcoOptions.value.map(option => ({
  ...option, hint: [option.hint, option.pending ? t('hcos.proposal.waiting') : null].filter(Boolean).join(' · ') || undefined,
})))
const secondOptions = computed(() => [{ value: NONE, label: t('hcps.workplaces.noSecond') }, ...lookups.specialityOptions.value.filter(option => option.value !== form.value.speciality_id)])
const typeOptions = computed(() => HCO_TYPES.map(type => ({ value: type, label: t(`hcos.types.${type}`) })))

function proposeNew(name: string) {
  form.value.hco_id = null
  form.value.new_hco = emptyNewHco(name)
}
const newWilaya = computed({
  get: () => form.value.new_hco?.wilaya_id ?? null,
  set: value => {
    if (!form.value.new_hco) return
    form.value.new_hco.wilaya_id = value == null ? null : Number(value)
    form.value.new_hco.commune_id = null
  },
})
const newCommune = computed({
  get: () => form.value.new_hco?.commune_id ?? null,
  set: value => { if (form.value.new_hco) form.value.new_hco.commune_id = value == null ? null : Number(value) },
})
watch(newWilaya, id => lookups.loadCommunes(id), { immediate: true })
const optional = (label: string) => `${label} ${t('hcps.workplaces.optional')}`
const error = (key: string) => props.errors?.[key]
</script>

<template>
  <div class="flex flex-col gap-3">
    <div v-if="form.new_hco" class="flex flex-col gap-3 rounded-xl border border-dashed border-dl-line p-3">
      <div class="flex items-center gap-2">
        <span class="inline-flex items-center gap-1.5 rounded-full bg-dl-cobalt/10 px-2.5 py-1 text-xs font-semibold text-dl-cobalt">
          <DlIcon icon="tabler-building-hospital" :size="14" />{{ t('hcps.workplaces.newHco') }}
        </span>
        <button type="button" class="ms-auto text-[13px] font-semibold text-dl-muted underline" @click="form.new_hco = null">{{ t('hcps.workplaces.pickInList') }}</button>
      </div>
      <DlInput v-model="form.new_hco.name" :label="t('hcos.fields.name')" :error="error('hco.name')" />
      <div class="grid grid-cols-2 gap-2.5">
        <DlSelect v-model="form.new_hco.type" :label="t('hcos.fields.type')" :options="typeOptions" />
        <DlCombobox v-model="newWilaya" :label="t('hcps.fields.wilaya')" :options="lookups.wilayaOptions.value" />
      </div>
      <DlCombobox v-model="newCommune" :label="t('hcps.fields.commune')" :options="lookups.communeOptions(newWilaya)" :disabled="!newWilaya" :error="error('hco.commune_id')" />
      <DlInput v-model="form.new_hco.address" :label="optional(t('hcps.fields.address'))" />
      <div class="grid grid-cols-2 gap-2.5">
        <DlInput v-model="form.new_hco.phone" :label="optional(t('hcps.fields.phone'))" />
        <DlInput v-model="form.new_hco.one_key_id" :label="optionalOneKey ? optional(t('hcps.fields.oneKeyId')) : t('hcps.fields.oneKeyId')" :error="error('hco.one_key_id')" />
      </div>
    </div>
    <DlCombobox v-else v-model="hco" :label="t('hcps.workplaces.hco')" :options="hcoOptions" :error="error('hco_id')">
      <template v-if="allowNew" #after="{ search }">
        <button
          type="button"
          class="mt-1 flex w-full items-center gap-2 rounded-[10px] bg-dl-signal-soft px-3 py-2 text-start text-sm font-semibold text-dl-ink hover:brightness-95"
          @click="proposeNew(search)"
        >
          <DlIcon icon="tabler-plus" :size="16" />{{ search ? t('hcps.workplaces.proposeNamed', { name: search }) : t('hcps.workplaces.proposeNew') }}
        </button>
      </template>
    </DlCombobox>
    <div class="grid grid-cols-2 gap-2.5">
      <DlCombobox v-model="speciality" :label="t('hcps.workplaces.speciality')" :options="lookups.specialityOptions.value" :error="error('speciality_id')" />
      <DlSelect v-model="second" :label="optional(t('hcps.workplaces.second'))" :options="secondOptions" :error="error('second_speciality_id')" />
    </div>
    <DlDatePicker v-model="form.start_date" :label="t('hcps.workplaces.since')" :error="error('start_date')" />
  </div>
</template>
