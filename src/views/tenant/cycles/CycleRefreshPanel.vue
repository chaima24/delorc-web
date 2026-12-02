<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { errorMessage } from '@/api/errors'
import { previewTerritoryRefresh, refreshTerritories, type CycleRefreshPreview } from '@/api/tenant/cycles'
import DlButton from '@/components/DlButton.vue'
import DlIcon from '@/components/DlIcon.vue'
import DlRecordPanel from '@/components/DlRecordPanel.vue'
import DlSelect from '@/components/DlSelect.vue'
import DlSkeleton from '@/components/DlSkeleton.vue'
import { useToast } from '@/composables/useToast'
import { useRolesAndTeams, useTeamOptions } from '@/views/tenant/settings/shared/lookups'
import { today } from '@/views/tenant/users/userDisplay'
import { shiftMonth, useCycleText } from './cycleDisplay'

// « Vérifier les territoires » (docs/api/cycle-move-refresh.md, mockup plan-mockups/CycleMoveRefresh.html frames 4–5):
// the one-cycle territory check run on every cycle of the month that has not ended. One line per person to change,
// each can be unticked; added with no segment. Example: November → « Ajouter 23 professionnels à 5 cycles ».
const props = defineProps<{ month: string }>()
const emit = defineEmits<{ added: [] }>()
const open = defineModel<boolean>('open', { default: false })
const { t, n } = useI18n()
const text = useCycleText()
const toast = useToast()
const { roles } = useRolesAndTeams()
const { teams } = useTeamOptions()

const ALL = 'all'
// Ended cycles are never checked: the months offered are this one and the next, plus the one on screen if later.
const thisMonth = today().slice(0, 7)
const months = computed(() => [...new Set([thisMonth, shiftMonth(thisMonth, 1), props.month])].filter(value => value >= thisMonth).sort())
const month = ref(props.month >= thisMonth ? props.month : thisMonth)
const team = ref<string | number>(ALL)
const role = ref<string | number>(ALL)
const monthOptions = computed(() => months.value.map(value => ({ value, label: text.month(value) })))
const teamOptions = computed(() => [{ value: ALL, label: t('users.filter.allTeams') }, ...teams.value])
const roleOptions = computed(() => [{ value: ALL, label: t('users.filter.allRoles') }, ...roles.value])

const preview = ref<CycleRefreshPreview | null>(null)
const unticked = ref(new Set<number>())
const loading = ref(false)
let asked = 0
async function load() {
  const mine = ++asked
  loading.value = true
  try {
    const result = await previewTerritoryRefresh({
      month: month.value,
      team_ids: team.value === ALL ? undefined : [Number(team.value)],
      role_ids: role.value === ALL ? undefined : [Number(role.value)],
    })
    if (mine !== asked) return
    preview.value = result
    unticked.value = new Set()
  }
  catch (failure) {
    toast.error(errorMessage(failure) ?? t('studio.list.toast.failed'))
  }
  finally {
    if (mine === asked) loading.value = false
  }
}
watch([month, team, role], load, { immediate: true })

function toggle(cycleId: number) {
  const next = new Set(unticked.value)
  if (next.has(cycleId)) next.delete(cycleId)
  else next.add(cycleId)
  unticked.value = next
}
const ticked = computed(() => (preview.value?.lines ?? []).filter(line => !unticked.value.has(line.cycle_id)))
const toAdd = computed(() => ticked.value.reduce((sum, line) => sum + line.count, 0))

const saving = ref(false)
async function save() {
  saving.value = true
  try {
    const done = await refreshTerritories({ month: month.value, cycle_ids: ticked.value.map(line => line.cycle_id) })
    toast.success(t('cycles.refresh.done', { n: n(done.added), cycles: t('cycles.refresh.cycles', { n: n(done.cycles) }, done.cycles) }, done.added))
    emit('added')
    open.value = false
  }
  catch (failure) {
    toast.error(errorMessage(failure) ?? t('studio.list.toast.failed'))
    load()
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <DlRecordPanel
    v-model:open="open"
    :title="t('cycles.refresh.title')"
    :description="preview ? t('cycles.refresh.subtitle', { n: n(preview.cycles + preview.up_to_date + preview.no_territory), month: text.month(month) }, preview.cycles + preview.up_to_date + preview.no_territory) : text.month(month)"
  >
    <div class="flex flex-col gap-4">
      <DlSelect v-model="month" :label="t('cycles.refresh.month')" :options="monthOptions" />
      <div class="grid grid-cols-2 gap-2.5">
        <DlSelect v-model="team" :label="t('cycles.refresh.teams')" :options="teamOptions" />
        <DlSelect v-model="role" :label="t('cycles.refresh.roles')" :options="roleOptions" />
      </div>

      <div v-if="loading && !preview" class="flex flex-col gap-2"><DlSkeleton v-for="i in 4" :key="i" class="h-14 rounded-xl" /></div>
      <template v-else-if="preview">
        <section class="flex flex-col gap-1.5" :class="loading && 'opacity-60'">
          <h3 class="text-[13px] font-semibold">{{ t('cycles.refresh.joined') }}</h3>
          <p v-if="!preview.lines.length" class="rounded-xl bg-dl-mist px-3 py-2.5 text-[13px] text-dl-muted">{{ t('cycles.refresh.none') }}</p>
          <ul v-else class="flex flex-col overflow-hidden rounded-2xl border border-dl-line">
            <li v-for="line in preview.lines" :key="line.cycle_id" class="border-b border-dl-line-soft last:border-b-0">
              <label class="flex cursor-pointer items-start gap-3 px-3.5 py-2.5 text-[13px]">
                <input type="checkbox" class="mt-0.5 h-[18px] w-[18px] accent-dl-ink" :checked="!unticked.has(line.cycle_id)" @change="toggle(line.cycle_id)">
                <span class="min-w-0 flex-1">
                  <strong class="block font-semibold">{{ line.user?.full_name }}</strong>
                  <small class="block text-xs text-dl-muted">{{ [text.roleTeam(line.user), line.territory].filter(Boolean).join(' · ') }}</small>
                  <small class="block truncate text-xs text-dl-body">{{ line.names.join(', ') }}<template v-if="line.count > line.names.length">…</template></small>
                </span>
                <b class="tabular-nums">+{{ n(line.count) }}</b>
              </label>
            </li>
          </ul>
          <p v-if="preview.up_to_date || preview.no_territory" class="text-xs text-dl-muted">
            {{ [
              preview.up_to_date ? t('cycles.refresh.upToDate', { n: n(preview.up_to_date) }, preview.up_to_date) : '',
              preview.no_territory ? t('cycles.refresh.noTerritory', { n: n(preview.no_territory) }, preview.no_territory) : '',
            ].filter(Boolean).join(' · ') }}
          </p>
        </section>
        <p v-if="preview.lines.length" role="note" class="flex gap-2 rounded-xl bg-dl-mist px-3 py-2.5 text-[12.5px] text-dl-body">
          <DlIcon icon="tabler-info-circle" :size="16" class="mt-px shrink-0" />
          <span>{{ t('cycles.refresh.note') }}</span>
        </p>
      </template>
    </div>

    <template #footer>
      <DlButton variant="ghost" @click="open = false">{{ t('common.actions.cancel') }}</DlButton>
      <DlButton variant="dark" class="ms-auto" icon="tabler-plus" :disabled="!ticked.length" :loading="saving" @click="save">
        {{ t('cycles.refresh.run', { n: n(toAdd), cycles: t('cycles.refresh.cycles', { n: n(ticked.length) }, ticked.length) }, toAdd) }}
      </DlButton>
    </template>
  </DlRecordPanel>
</template>
