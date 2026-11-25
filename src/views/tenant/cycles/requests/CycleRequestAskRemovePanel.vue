<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage } from '@/api/errors'
import { askCycleRequests } from '@/api/tenant/cycleRequests'
import type { CycleProfessional } from '@/api/tenant/cycles'
import DlButton from '@/components/DlButton.vue'
import DlRecordPanel from '@/components/DlRecordPanel.vue'
import DlTextarea from '@/components/DlTextarea.vue'
import { useToast } from '@/composables/useToast'

// "Demander le retrait" of the professionals ticked in one's cycle: a reason, required, and a warning for those
// already visited (they stay in the running cycle). Mockup: docs/design/plan-mockups/CycleRequests.html (frame 3)
const props = defineProps<{ professionals: CycleProfessional[] }>()
const emit = defineEmits<{ sent: [] }>()
const open = defineModel<boolean>('open', { default: false })
const { t, n } = useI18n()
const toast = useToast()
const reason = ref('')
const error = ref('')
const saving = ref(false)
watch(() => props.professionals, () => { reason.value = ''; error.value = '' })

const visited = computed(() => props.professionals.filter(row => row.done + row.planned > 0))

async function send() {
  if (!reason.value.trim()) {
    error.value = t('users.add.required')
    return
  }
  saving.value = true
  try {
    const body = await askCycleRequests({ action: 'remove', reason: reason.value.trim(), items: props.professionals.map(row => ({ hcp_id: row.hcp.id })) })
    toast.success(t('cycles.requests.sent', { n: n(body.data.length) }, body.data.length))
    open.value = false
    emit('sent')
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
  <DlRecordPanel v-model:open="open" :title="t('cycles.requests.askRemove.title', { n: n(professionals.length) }, professionals.length)">
    <form id="cycle-request-remove" class="flex flex-col gap-3.5" @submit.prevent="send">
      <ul class="flex flex-col text-[13px]">
        <li v-for="row in professionals" :key="row.id" class="flex items-baseline gap-2 border-b border-dl-line-soft py-2">
          <strong class="font-semibold">{{ row.hcp.name }}</strong>
          <small v-if="row.done + row.planned" class="text-xs text-dl-pending">{{ t('cycles.requests.flags.visits', { n: n(row.done + row.planned) }, row.done + row.planned) }}</small>
        </li>
      </ul>
      <DlTextarea v-model="reason" :label="t('cycles.requests.reason')" :rows="3" :error="error" />
      <p v-if="visited.length" class="rounded-xl bg-dl-pending/10 px-3 py-2.5 text-[12.5px] text-dl-pending">{{ t('cycles.requests.askRemove.visited', visited.length) }}</p>
    </form>
    <template #footer>
      <DlButton variant="ghost" @click="open = false">{{ t('common.actions.cancel') }}</DlButton>
      <DlButton type="submit" form="cycle-request-remove" variant="primary" icon="tabler-send" :loading="saving" class="ms-auto">{{ t('cycles.requests.send', { n: n(professionals.length) }, professionals.length) }}</DlButton>
    </template>
  </DlRecordPanel>
</template>
