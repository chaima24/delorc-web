<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage, fieldErrors } from '@/api/errors'
import { fetchProducts } from '@/api/tenant/products'
import { fetchSalesPeople, saveSalesObjective } from '@/api/tenant/salesObjectives'
import DlButton from '@/components/DlButton.vue'
import DlIconButton from '@/components/DlIconButton.vue'
import DlInput from '@/components/DlInput.vue'
import DlRecordPanel from '@/components/DlRecordPanel.vue'
import DlSelect from '@/components/DlSelect.vue'
import { onMountedAndFocus } from '@/composables/refreshOnFocus'
import { useToast } from '@/composables/useToast'
import { shiftMonth } from '@/views/tenant/activities/activityDisplay'
import { useSalesText } from './salesDisplay'

// « Ajouter un objectif »: a rep, a product, a month, boxes. The same rep, product and month again replaces the boxes.
// Mockup frame 3.
const props = defineProps<{ month: string }>()
const emit = defineEmits<{ saved: [] }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useI18n()
const toast = useToast()
const text = useSalesText()

type Option = { value: number; label: string }
const people = ref<Option[]>([])
const products = ref<Option[]>([])
onMountedAndFocus(async () => {
  fetchSalesPeople().then(rows => { people.value = rows.map(row => ({ value: row.id, label: row.team ? `${row.full_name} · ${row.team}` : row.full_name })) }).catch(() => {})
  fetchProducts({ per_page: 100, sort: 'name' }).then(answer => { products.value = answer.items.map(row => ({ value: row.id, label: row.name })) }).catch(() => {})
})

const form = ref({ user_id: null as number | null, product_id: null as number | null, month: props.month, boxes: null as number | string | null })
const errors = ref<Record<string, string>>({})
const saving = ref(false)
const ready = computed(() => !!form.value.user_id && !!form.value.product_id && Number(form.value.boxes) > 0)
async function save() {
  saving.value = true
  errors.value = {}
  try {
    await saveSalesObjective({ user_id: form.value.user_id!, product_id: form.value.product_id!, month: form.value.month, boxes: Number(form.value.boxes) })
    toast.success(t('studio.list.toast.saved'))
    emit('saved')
    open.value = false
  }
  catch (failure) {
    errors.value = fieldErrors(failure)
    if (!Object.keys(errors.value).length) toast.error(errorMessage(failure) ?? t('studio.list.toast.failed'))
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <DlRecordPanel v-model:open="open" :title="t('salesObjectives.add.title')" :description="t('salesObjectives.add.subtitle')">
    <div class="flex flex-col gap-4">
      <DlSelect v-model="form.user_id" :label="t('salesObjectives.fields.rep')" :options="people" :error="errors.user_id" />
      <DlSelect v-model="form.product_id" :label="t('salesObjectives.columns.product')" :options="products" :error="errors.product_id" />
      <div class="flex flex-col gap-1.5">
        <span class="text-[13px] font-semibold">{{ t('export.month') }}</span>
        <div class="flex items-center gap-1 rounded-xl border border-dl-line px-1.5 py-1">
          <DlIconButton icon="tabler-chevron-left" variant="ghost" :size="34" :label="t('activities.month.previous')" class="rtl:-scale-x-100" @click="form.month = shiftMonth(form.month, -1)" />
          <strong class="flex-1 text-center text-sm first-letter:uppercase">{{ text.month(form.month) }}</strong>
          <DlIconButton icon="tabler-chevron-right" variant="ghost" :size="34" :label="t('activities.month.next')" class="rtl:-scale-x-100" @click="form.month = shiftMonth(form.month, 1)" />
        </div>
        <span v-if="errors.month" class="text-xs text-dl-rejected">{{ errors.month }}</span>
      </div>
      <DlInput v-model="form.boxes" type="number" :label="t('salesObjectives.fields.boxes')" :error="errors.boxes" />
      <p class="rounded-xl bg-dl-mist px-3 py-2.5 text-[12.5px] text-dl-muted">{{ t('salesObjectives.add.hint') }}</p>
    </div>
    <template #footer>
      <DlButton variant="ghost" @click="open = false">{{ t('common.actions.cancel') }}</DlButton>
      <DlButton variant="dark" class="ms-auto" :loading="saving" :disabled="!ready" @click="save">{{ t('salesObjectives.add.submit') }}</DlButton>
    </template>
  </DlRecordPanel>
</template>
