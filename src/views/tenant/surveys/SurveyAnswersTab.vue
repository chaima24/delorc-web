<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { fetchAllTeams } from '@/api/tenant/teams'
import { exportSurveyAnswers, type SurveyAnswerExportRow, fetchRespondents, fetchSurveyAnswers, type Survey, type SurveyAnswerRow } from '@/api/tenant/surveys'
import DlButton from '@/components/DlButton.vue'
import ExportPanel from '@/components/ExportPanel.vue'
import DlDataList from '@/components/DlDataList.vue'
import DlDateRangePicker from '@/components/DlDateRangePicker.vue'
import DlInput from '@/components/DlInput.vue'
import DlPagination from '@/components/DlPagination.vue'
import DlSelect from '@/components/DlSelect.vue'
import { exportFileName, readOnce, type ExportColumn } from '@/composables/useExport'
import { useAuthStore } from '@/stores/auth'
import { onMountedAndFocus } from '@/composables/refreshOnFocus'
import SurveyAnswerSheet from './SurveyAnswerSheet.vue'
import { useSurveyText } from './surveyDisplay'

// The « Réponses » tab (docs/api/survey-answers.md): one row per visit with answers (per professional for a « once »
// survey), filters, the Excel export with the same filters. Same scope as « Répondants ». A row opens its answers.
// Mockup: surveys-mockups/Answers.html frames 7–11.
const props = defineProps<{ survey: Survey }>()
const { t, n } = useI18n()
const text = useSurveyText()

const NONE = 0
const search = ref('')
const user = ref<number | string | null>(NONE)
const team = ref<number | string | null>(NONE)
const from = ref('')
const to = ref('')
const sort = ref('-visit_date')
const page = ref(1)
const perPage = ref(25)
const rows = ref<SurveyAnswerRow[]>([])
const total = ref(0)
const professionals = ref(0)
const loading = ref(false)

const filters = () => ({
  sort: sort.value,
  'filter[search]': search.value || undefined,
  'filter[user_id]': Number(user.value) || undefined,
  'filter[team_id]': Number(team.value) || undefined,
  'filter[from]': from.value || undefined,
  'filter[to]': to.value || undefined,
})
async function load() {
  loading.value = true
  try {
    const answer = await fetchSurveyAnswers(props.survey.id, { ...filters(), page: page.value, per_page: perPage.value })
    rows.value = answer.items
    total.value = answer.total
    professionals.value = answer.professionals
  }
  finally {
    loading.value = false
  }
}
watch([search, user, team, from, to, sort], () => { page.value = 1; load() })
watch([page, perPage], load, { immediate: true })

// The filters' lists: the people of the survey the viewer sees, and the teams.
const people = ref<{ value: number; label: string }[]>([])
const teams = ref<{ value: number; label: string }[]>([])
onMountedAndFocus(async () => {
  const [list, allTeams] = await Promise.all([fetchRespondents(props.survey.id).catch(() => null), fetchAllTeams().catch(() => [])])
  people.value = (list?.items ?? []).map(row => ({ value: row.user.id, label: row.user.full_name }))
  teams.value = allTeams.map(row => ({ value: row.id, label: row.name }))
})
const peopleOptions = computed(() => [{ value: NONE, label: t('surveys.answers.allPeople') }, ...people.value])
const teamOptions = computed(() => [{ value: NONE, label: t('surveys.respondents.allTeams') }, ...teams.value])

// An « at each visit » survey shows its first short answers as columns (one row per visit, to follow a professional).
const extra = computed(() => rows.value[0]?.columns ?? [])
const columns = computed(() => [
  { key: 'hcp', label: t('surveys.respondents.professional'), sortKey: 'hcp' },
  { key: 'where', label: t('surveys.answers.where'), secondary: true },
  { key: 'user', label: t('surveys.respondents.person'), sortKey: 'user' },
  { key: 'team', label: t('surveys.respondents.team'), secondary: true },
  { key: 'visit', label: t('surveys.answers.visit'), sortKey: 'visit_date' },
  ...extra.value.map((column, i) => ({ key: `column${i}`, label: column.number, secondary: true })),
  { key: 'answered', label: t('surveys.answers.answered'), align: 'end' as const },
])

const selected = ref<SurveyAnswerRow | null>(null)
const showing = ref(false)
function open(row: SurveyAnswerRow) {
  selected.value = row
  showing.value = true
}

// Excel: one line per professional and visit, one column per question (built here, docs/api/survey-answers.md).
const auth = useAuthStore()
// « Exporter » (docs/api/exports.md): the rows of the filters, with the columns the person chooses.
const canExport = computed(() => auth.can('surveys.export'))
const exportOpen = ref(false)
// The questions come with the rows: each one is a column, under one switch.
const questions = ref<{ id: number; number: string; question_text: string }[]>([])
const exportColumns = computed<ExportColumn<SurveyAnswerExportRow>[]>(() => [
  { key: 'user', label: t('surveys.answers.xl.user'), value: line => line.user },
  { key: 'team', label: t('surveys.answers.xl.team'), value: line => line.team },
  { key: 'hcp', label: t('surveys.answers.xl.hcp'), value: line => line.hcp },
  { key: 'type', label: t('surveys.answers.xl.type'), value: line => t(`surveys.respondents.kind.${line.hcp_type}`) },
  { key: 'speciality', label: t('surveys.answers.xl.speciality'), value: line => line.speciality },
  { key: 'segment', label: t('surveys.answers.xl.segment'), value: line => line.segment },
  { key: 'wilaya', label: t('surveys.answers.xl.wilaya'), value: line => line.wilaya },
  { key: 'visit_date', label: t('surveys.answers.xl.visitDate'), value: line => line.visit_date },
  { key: 'answers', label: t('export.col.answers'), spread: line => Object.fromEntries(questions.value.map(question => [`${question.number} ${question.question_text}`, line.answers[question.id] ?? ''])) },
])
const readRows = readOnce<SurveyAnswerExportRow>(async () => {
  const answer = await exportSurveyAnswers(props.survey.id, filters())
  questions.value = answer.questions
  return answer.rows
})
</script>

<template>
  <div class="flex items-start gap-5">
  <div class="flex min-w-0 flex-1 flex-col gap-4">
    <div class="flex flex-wrap items-end gap-2.5">
      <div class="w-56 max-md:w-full"><DlInput v-model="search" :label="t('surveys.respondents.searchHcp')" :placeholder="t('surveys.respondents.searchHcp')" icon="tabler-search" hide-label /></div>
      <DlSelect v-model="user" :label="t('surveys.respondents.person')" :options="peopleOptions" appearance="filter" />
      <DlSelect v-model="team" :label="t('surveys.respondents.team')" :options="teamOptions" appearance="filter" />
      <div class="w-64 max-md:w-full"><DlDateRangePicker v-model:start="from" v-model:end="to" :label="t('surveys.answers.period')" :placeholder="t('surveys.answers.period')" hide-label clearable /></div>
      <DlButton v-if="canExport" variant="outline" icon="tabler-download" class="ms-auto" :disabled="!total" @click="exportOpen = true">{{ t('export.action') }}</DlButton>
    </div>

    <div class="rounded-3xl bg-dl-paper p-4 md:p-5 max-md:bg-transparent max-md:p-0">
      <DlDataList
        v-model:sort="sort"
        default-sort="-visit_date"
        :label="t('surveys.answers.title')"
        :columns="columns"
        :rows="rows"
        :row-key="row => row.visit.id"
        :selected-key="showing ? selected?.visit.id : undefined"
        :loading="loading"
        :empty-title="t('surveys.answers.emptyTitle')"
        :empty-text="t('surveys.answers.emptyText')"
        @open="open"
      >
        <template #cell-hcp="{ row }"><strong class="font-semibold">{{ row.hcp.name }}</strong></template>
        <template #cell-where="{ row }"><span class="text-dl-muted">{{ [row.speciality, row.segment, row.wilaya].filter(Boolean).join(' · ') || '—' }}</span></template>
        <template #cell-user="{ row }">{{ row.user.full_name }}</template>
        <template #cell-team="{ row }">{{ row.team?.name ?? '—' }}</template>
        <template #cell-visit="{ row }">{{ text.date(row.visit.visit_date) }}</template>
        <template v-for="(column, i) in extra" :key="column.question_id" #[`cell-column${i}`]="{ row }">{{ row.columns[i]?.text ?? '—' }}</template>
        <template #cell-answered="{ row }">{{ n(row.answered_count) }} / {{ n(row.questions_count) }}</template>
        <template #card="{ row }">
          <strong class="block font-semibold">{{ row.hcp.name }}</strong>
          <span class="text-xs text-dl-muted">{{ [row.user.full_name, text.date(row.visit.visit_date), `${row.answered_count} / ${row.questions_count}`].join(' · ') }}</span>
        </template>
      </DlDataList>
    </div>
    <div class="flex flex-wrap items-center gap-3">
      <span class="text-xs text-dl-muted">{{ t(survey.is_per_visit ? 'surveys.answers.countPerVisit' : 'surveys.answers.count', { visits: n(total), professionals: n(professionals) }) }}</span>
      <DlPagination v-model="page" v-model:per-page="perPage" :total="total" class="ms-auto" />
    </div>

    <SurveyAnswerSheet v-if="selected && showing" v-model:open="showing" :survey="survey" :row="selected" />
  </div>
  <ExportPanel
    v-model:open="exportOpen"
    list="survey-answers"
    :title="t('export.titleOf', { list: survey.name })"
    :columns="exportColumns"
    :read="readRows"
    :count="total"
    :file-name="exportFileName(survey.name)"
    :sheet-name="t('surveys.answers.xl.sheet')"
  />
  </div>
</template>
