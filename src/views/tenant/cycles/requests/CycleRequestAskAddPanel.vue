<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage } from '@/api/errors'
import { askCycleRequests, fetchRequestableProfessionals, type RequestableProfessional } from '@/api/tenant/cycleRequests'
import type { CycleDetail } from '@/api/tenant/cycles'
import { fetchSegmentations, fetchSpecialities, type Segmentation, type Speciality } from '@/api/tenant/customerSetup'
import DlButton from '@/components/DlButton.vue'
import DlInput from '@/components/DlInput.vue'
import DlRecordPanel from '@/components/DlRecordPanel.vue'
import DlSelect from '@/components/DlSelect.vue'
import DlTextarea from '@/components/DlTextarea.vue'
import { useToast } from '@/composables/useToast'
import { useCycleText } from '../cycleDisplay'

// "Demander un ajout": the person picks professionals of their territory who are not in their cycle, with a segment
// each (optional) and one reason (optional). Mockup: docs/design/plan-mockups/CycleRequests.html (frame 2)
const props = defineProps<{ cycle: CycleDetail }>()
const emit = defineEmits<{ sent: [] }>()
const open = defineModel<boolean>('open', { default: false })
const { t, n } = useI18n()
const text = useCycleText()
const toast = useToast()
const segments = ref<Segmentation[]>([])
const specialities = ref<Speciality[]>([])
fetchSegmentations({ per_page: 100, sort: 'position', 'filter[type]': 'cycle_target' }).then(page => { segments.value = page.items })
fetchSpecialities({ per_page: 100, sort: 'name' }).then(page => { specialities.value = page.items })

const ALL = 'all'
const NONE = 'none'
const filters = reactive({ q: '', type: ALL, speciality: ALL as string | number })
const rows = ref<RequestableProfessional[]>([])
const total = ref(0)
const territory = ref<{ id: number; name: string } | null>(null)
const loaded = ref(false)
const page = ref(1)
const loading = ref(false)
/** Professional id → the segment proposed (NONE = no segment). */
const picked = ref(new Map<number, string | number>())
const reason = ref('')
const saving = ref(false)

let request = 0
async function load(more = false) {
  const mine = ++request
  loading.value = true
  page.value = more ? page.value + 1 : 1
  try {
    const body = await fetchRequestableProfessionals({
      page: page.value,
      per_page: 20,
      q: filters.q.trim() || undefined,
      type: filters.type === ALL ? undefined : filters.type,
      speciality_id: filters.speciality === ALL ? undefined : Number(filters.speciality),
    })
    if (mine !== request) return
    rows.value = more ? [...rows.value, ...body.data] : body.data
    total.value = body.meta.total
    territory.value = body.meta.territory
    loaded.value = true
  }
  catch {
    toast.error(t('studio.list.toast.failed'))
  }
  finally {
    if (mine === request) loading.value = false
  }
}
watch(() => ({ ...filters }), () => load(), { immediate: true, deep: true })

const kindOptions = computed(() => [{ value: ALL, label: t('cycles.pros.allKinds') }, ...(props.cycle.user?.role?.visits ?? []).map(kind => ({ value: kind, label: text.kind(kind) }))])
const specialityOptions = computed(() => [{ value: ALL, label: t('cycles.add.allSpecialities') }, ...specialities.value.map(item => ({ value: item.id, label: item.name })).sort((a, b) => a.label.localeCompare(b.label))])
const segmentOptions = computed(() => [
  { value: NONE, label: t('cycles.segment.none') },
  ...[...segments.value].sort((a, b) => a.position - b.position).map(item => ({ value: item.id, label: item.name })),
])

function toggle(id: number) {
  const next = new Map(picked.value)
  if (next.has(id)) next.delete(id)
  else next.set(id, NONE)
  picked.value = next
}
function setSegment(id: number, value: string | number) {
  picked.value = new Map(picked.value).set(id, value)
}

async function send() {
  saving.value = true
  try {
    const body = await askCycleRequests({
      action: 'add',
      reason: reason.value.trim() || null,
      items: [...picked.value].map(([hcpId, segment]) => ({ hcp_id: hcpId, segmentation_id: segment === NONE ? null : Number(segment) })),
    })
    toast.success(t('cycles.requests.sent', { n: n(body.data.length) }, body.data.length))
    picked.value = new Map()
    reason.value = ''
    emit('sent')
    load()
  }
  catch (error) {
    toast.error(errorMessage(error) ?? t('studio.list.toast.failed'))
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <DlRecordPanel v-model:open="open" :title="t('cycles.requests.askAdd.title')" :description="territory ? t('cycles.requests.askAdd.from', { territory: territory.name, n: n(total) }) : undefined">
    <p v-if="loaded && !territory" class="rounded-xl bg-dl-pending/10 px-3 py-2.5 text-[13px] text-dl-pending">{{ t('cycles.requests.askAdd.noTerritory') }}</p>
    <div v-else class="flex flex-col gap-3.5">
      <DlInput v-model="filters.q" type="search" icon="tabler-search" :label="t('cycles.pros.search')" :placeholder="t('cycles.pros.search')" hide-label />
      <div class="flex gap-2">
        <DlSelect v-model="filters.type" :label="t('cycles.pros.kind')" :options="kindOptions" appearance="filter" class="flex-1" />
        <DlSelect v-model="filters.speciality" :label="t('cycles.add.speciality')" :options="specialityOptions" appearance="filter" class="flex-1" />
      </div>

      <p v-if="!loading && !rows.length" class="py-4 text-center text-sm text-dl-muted">{{ t('cycles.requests.askAdd.empty') }}</p>
      <ul v-else class="flex flex-col">
        <li v-for="row in rows" :key="row.id" class="flex items-center gap-2.5 border-b border-dl-line-soft py-2 text-[13px]" :class="picked.has(row.id) && 'bg-dl-signal-soft'">
          <label class="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
            <input type="checkbox" class="h-[18px] w-[18px] accent-dl-ink" :checked="picked.has(row.id)" @change="toggle(row.id)">
            <span class="min-w-0 flex-1">
              <strong class="block font-semibold">{{ row.name }}</strong>
              <small class="block text-xs text-dl-muted">{{ [text.kind(row.type), ...row.specialities, row.commune].filter(Boolean).join(' · ') }}</small>
            </span>
          </label>
          <span v-if="picked.has(row.id)" class="w-36 shrink-0">
            <DlSelect
              :model-value="picked.get(row.id)"
              :label="t('cycles.requests.askAdd.segmentOf', { name: row.name })"
              :options="segmentOptions"
              hide-label
              @update:model-value="value => setSegment(row.id, value as string | number)"
            />
          </span>
        </li>
      </ul>
      <DlButton v-if="rows.length < total" variant="ghost" size="sm" :loading="loading" @click="load(true)">{{ t('cycles.add.more', { n: n(total - rows.length) }) }}</DlButton>

      <template v-if="picked.size">
        <DlTextarea v-model="reason" :label="t('cycles.requests.reasonOptional')" :rows="2" />
        <p class="rounded-xl bg-dl-mist px-3 py-2 text-[12.5px] text-dl-body">{{ t('cycles.requests.askAdd.how') }}</p>
      </template>
    </div>
    <template #footer>
      <DlButton variant="ghost" @click="open = false">{{ t('common.actions.cancel') }}</DlButton>
      <DlButton variant="primary" icon="tabler-send" :disabled="!picked.size" :loading="saving" class="ms-auto" @click="send">{{ t('cycles.requests.send', { n: n(picked.size) }, picked.size) }}</DlButton>
    </template>
  </DlRecordPanel>
</template>
