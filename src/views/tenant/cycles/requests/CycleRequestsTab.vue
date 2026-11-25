<script setup lang="ts">
import { ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage } from '@/api/errors'
import { cancelCycleRequest, fetchCycleRequests, type CycleRequest } from '@/api/tenant/cycleRequests'
import type { CycleDetail } from '@/api/tenant/cycles'
import DlButton from '@/components/DlButton.vue'
import DlPagination from '@/components/DlPagination.vue'
import DlSkeleton from '@/components/DlSkeleton.vue'
import { useToast } from '@/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import CycleRequestTable from './CycleRequestTable.vue'

// A cycle's Demandes tab: the requests its person sent from this cycle, with their state. The person cancels a
// waiting one here; a manager decides them in Planifier › Demandes.
// Mockup: docs/design/plan-mockups/CycleRequests.html (frame 4)
const props = defineProps<{ cycle: CycleDetail }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toast = useToast()
const auth = useAuthStore()

const rows = shallowRef<CycleRequest[]>([])
const total = ref(0)
const page = ref(1)
const perPage = ref(25)
const loading = ref(true)

async function load() {
  loading.value = true
  try {
    const body = await fetchCycleRequests({ page: page.value, per_page: perPage.value, 'filter[cycle_id]': props.cycle.id })
    rows.value = body.data
    total.value = body.meta.total
  }
  catch {
    toast.error(t('studio.list.toast.failed'))
  }
  finally {
    loading.value = false
  }
}
watch([() => props.cycle.id, page, perPage], load, { immediate: true })
defineExpose({ reload: load })

async function cancel(row: CycleRequest) {
  try {
    await cancelCycleRequest(row.id)
    toast.success(t('cycles.requests.cancelled'))
    await load()
    emit('changed')
  }
  catch (error) {
    toast.error(errorMessage(error) ?? t('studio.list.toast.failed'))
  }
}
</script>

<template>
  <section class="flex flex-col gap-3 rounded-3xl bg-dl-paper p-4 md:p-5">
    <div v-if="auth.can('cycles.update') && rows.some(row => row.can.decide)" class="flex flex-wrap items-center gap-2.5 rounded-2xl bg-dl-mist px-3.5 py-2.5 text-[13px]">
      <span class="flex-1">{{ t('cycles.requests.tab.decideHint') }}</span>
      <DlButton variant="dark" size="sm" :to="{ name: 'tenant-cycle-requests', query: { user: String(cycle.user?.id ?? '') } }">{{ t('cycles.requests.tab.decide') }}</DlButton>
    </div>
    <div v-if="loading && !rows.length" class="flex flex-col gap-2"><DlSkeleton v-for="i in 3" :key="i" class="h-12 rounded-xl" /></div>
    <p v-else-if="!rows.length" class="py-8 text-center text-sm text-dl-muted">{{ t('cycles.requests.tab.empty') }}</p>
    <CycleRequestTable v-else :rows="rows" :class="loading && 'opacity-60'" @cancel="cancel" />
    <DlPagination v-if="total > perPage" v-model="page" v-model:per-page="perPage" :total="total" />
  </section>
</template>
