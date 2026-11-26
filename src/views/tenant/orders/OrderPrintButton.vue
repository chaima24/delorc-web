<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { fetchOrderPdf } from '@/api/tenant/orders'
import DlButton from '@/components/DlButton.vue'
import { useToast } from '@/composables/useToast'

// « Imprimer »: asks the API for the order's PDF and shows it in a new tab, where the browser prints or downloads it
// (docs/api/order-pdf.md). The file needs the session's token, so it is fetched, not linked.
const props = defineProps<{ orderId: number }>()
const { t } = useI18n()
const toast = useToast()
const loading = ref(false)

async function print() {
  // The tab opens on the click itself: a browser blocks a window opened later, once the file has arrived.
  const tab = window.open('', '_blank')
  loading.value = true
  try {
    const url = URL.createObjectURL(await fetchOrderPdf(props.orderId))
    if (tab) tab.location.href = url
    else window.location.assign(url)
    // The tab has read the file long before; freeing it keeps the memory small.
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
  catch {
    tab?.close()
    toast.error(t('studio.list.toast.failed'))
  }
  finally {
    loading.value = false
  }
}
</script>

<template>
  <DlButton variant="outline" icon="tabler-printer" :loading="loading" @click="print">{{ t('orders.actions.print') }}</DlButton>
</template>
