import { createRouter, createWebHistory } from 'vue-router'
import { installGuards } from '@/router/guards'
import { space } from '@/space'

const centralRoutes = [
  {
    path: '/',
    component: () => import('@/layouts/CentralLayout.vue'),
    children: [
      { path: 'labs', name: 'central-labs', component: () => import('@/views/central/labs/LabsView.vue'), meta: { permission: 'labs.show' } },
      { path: 'labs/new', name: 'central-lab-new', component: () => import('@/views/central/labs/NewLabView.vue'), meta: { permission: 'labs.create' } },
      { path: 'labs/:id', name: 'central-lab', component: () => import('@/views/central/labs/LabView.vue'), meta: { permission: 'labs.show' } },
      { path: 'usage', name: 'central-usage', component: () => import('@/views/central/usage/UsageView.vue'), meta: { permission: 'usage.show' } },
      // Tickets (docs/api/e-tickets.md): every lab's tickets, answered by Delorc support; tab « Settings ».
      { path: 'tickets', name: 'central-tickets', component: () => import('@/views/central/tickets/TicketsView.vue'), meta: { permission: 'tickets.show' } },
      { path: 'tickets/:id(\\d+)', name: 'central-ticket', component: () => import('@/views/central/tickets/TicketView.vue'), props: true, meta: { permission: 'tickets.show' } },
      { path: 'users', name: 'central-users', component: () => import('@/views/central/users/UsersView.vue'), meta: { permission: 'users.show' } },
      { path: 'roles', name: 'central-roles', component: () => import('@/views/central/roles/RolesView.vue'), meta: { permission: 'roles.show' } },
      { path: 'roles/:id/access', name: 'central-role-access', component: () => import('@/views/central/roles/RoleAccessView.vue'), meta: { permission: 'roles.update' } },
      { path: 'activity', name: 'central-activity', component: () => import('@/views/central/activity/ActivityLogView.vue'), meta: { permission: 'activity-log.show' } },
      { path: 'translations', name: 'central-translations', component: () => import('@/views/central/translations/TextsView.vue'), meta: { permission: 'translations.show' } },
      { path: 'geography', name: 'central-countries', component: () => import('@/views/central/geography/CountriesView.vue'), meta: { permission: 'geography.show' } },
      { path: 'geography/:code', name: 'central-country', component: () => import('@/views/central/geography/PlacesView.vue'), meta: { permission: 'geography.show' } },
      { path: 'plans', name: 'central-plans', component: () => import('@/views/central/plans/PlansView.vue'), meta: { permission: 'plans.show' } },
      { path: 'settings', name: 'central-settings', component: () => import('@/views/central/settings/SettingsView.vue'), meta: { permission: 'settings.show' } },
      { path: 'profile', name: 'central-profile', component: () => import('@/views/central/profile/ProfileView.vue') },
      { path: 'languages', name: 'central-languages', component: () => import('@/views/central/translations/LanguagesView.vue'), meta: { permission: 'languages.show' } },
    ],
  },
]

/** A lab: its layout, the welcome page (until the dashboard) and my profile. Each module adds its pages here. */
const labRoutes = [
  {
    path: '/',
    component: () => import('@/layouts/LabLayout.vue'),
    children: [
      { path: '', name: 'home', component: () => import('@/views/tenant/HomeView.vue') },
      { path: 'profile', name: 'tenant-profile', component: () => import('@/views/tenant/ProfileView.vue') },
      // Studio › Paramètres, then its sections (Géographie, Accès)
      { path: 'countries', name: 'tenant-countries', component: () => import('@/views/tenant/countries/CountryListView.vue'), meta: { permission: 'countries.show' } },
      { path: 'regions', name: 'tenant-regions', component: () => import('@/views/tenant/regions/RegionListView.vue'), meta: { permission: 'regions.show' } },
      { path: 'wilayas', name: 'tenant-wilayas', component: () => import('@/views/tenant/wilayas/WilayaListView.vue'), meta: { permission: 'wilayas.show' } },
      { path: 'communes', name: 'tenant-communes', component: () => import('@/views/tenant/communes/CommuneListView.vue'), meta: { permission: 'communes.show' } },
      { path: 'specialities', name: 'tenant-specialities', component: () => import('@/views/tenant/specialities/SpecialityListView.vue'), meta: { permission: 'specialities.show' } },
      { path: 'segmentations', name: 'tenant-segmentations', component: () => import('@/views/tenant/segmentations/SegmentationListView.vue'), meta: { permission: 'segmentations.show' } },
      { path: 'priorities', name: 'tenant-priorities', component: () => import('@/views/tenant/priorities/PriorityListView.vue'), meta: { permission: 'priorities.show' } },
      { path: 'activity-types', name: 'tenant-activity-types', component: () => import('@/views/tenant/activity-types/ActivityTypeListView.vue'), meta: { permission: 'activity-types.show' } },
      { path: 'event-types', name: 'tenant-event-types', component: () => import('@/views/tenant/event-types/EventTypeListView.vue'), meta: { permission: 'event-types.show' } },
      { path: 'canals', name: 'tenant-canals', component: () => import('@/views/tenant/canals/CanalListView.vue'), meta: { permission: 'canals.show' } },
      { path: 'survey-question-categories', name: 'tenant-survey-question-categories', component: () => import('@/views/tenant/survey-question-categories/SurveyQuestionCategoryListView.vue'), meta: { permission: 'survey-question-categories.show' } },
      { path: 'cancel-reasons', name: 'tenant-cancel-reasons', component: () => import('@/views/tenant/cancel-reasons/CancelReasonListView.vue'), meta: { permission: 'cancel-reasons.show' } },
      { path: 'visit-settings', name: 'tenant-visit-settings', component: () => import('@/views/tenant/visits/VisitSettingsView.vue'), meta: { permission: 'calendar.show' } },
      { path: 'notification-settings', name: 'tenant-notification-settings', component: () => import('@/views/tenant/notifications/NotificationSettingsView.vue'), meta: { permission: 'notification-settings.show' } },
      { path: 'materiels', name: 'tenant-materiels', component: () => import('@/views/tenant/materiels/MaterielListView.vue'), meta: { permission: 'materiels.show' } },
      { path: 'expense-types', name: 'tenant-expense-types', component: () => import('@/views/tenant/expense-types/ExpenseTypeListView.vue'), meta: { permission: 'expense-types.show', feature: 'module.expenses' } },
      { path: 'expense-settings', name: 'tenant-expense-settings', component: () => import('@/views/tenant/expense-settings/ExpenseSettingListView.vue'), meta: { permission: 'expense-settings.show', feature: 'module.expenses' } },
      { path: 'holidays', name: 'tenant-holidays', component: () => import('@/views/tenant/holidays/HolidayListView.vue'), meta: { permission: 'holidays.show' } },
      { path: 'hcps', name: 'tenant-hcps', component: () => import('@/views/tenant/hcps/HcpListView.vue'), meta: { permission: 'hcps.show' } },
      { path: 'hcps/duplicates', name: 'tenant-hcp-duplicates', component: () => import('@/views/tenant/hcps/duplicates/HcpDuplicatesView.vue'), meta: { permission: 'hcps.show' } },
      { path: 'hcps/merge/:keep/:other', name: 'tenant-hcp-merge', component: () => import('@/views/tenant/hcps/duplicates/HcpMergeView.vue'), props: true, meta: { permission: 'hcps.merge' } },
      { path: 'hcps/requests', name: 'tenant-hcp-requests', component: () => import('@/views/tenant/hcps/requests/HcpRequestsView.vue'), meta: { permission: 'hcp-requests.approve' } },
      { path: 'hcps/proposals', name: 'tenant-hcp-proposals', component: () => import('@/views/tenant/hcps/requests/HcpProposalsView.vue'), meta: { permission: 'hcp-requests.show' } },
      { path: 'hcps/import', name: 'tenant-hcp-import', component: () => import('@/views/tenant/hcps/import/HcpImportView.vue'), meta: { permission: 'hcps.import' } },
      { path: 'hcps/:id', name: 'tenant-hcp-detail', component: () => import('@/views/tenant/hcps/HcpDetailView.vue'), props: true, meta: { permission: 'hcps.show' } },
      { path: 'hcos', name: 'tenant-hcos', component: () => import('@/views/tenant/hcos/HcoListView.vue'), meta: { permission: 'hcos.show' } },
      { path: 'planning-rules', name: 'tenant-planning-rules', component: () => import('@/views/tenant/planning-rules/PlanningRuleListView.vue'), meta: { permission: 'planning-rules.show' } },
      { path: 'visit-fields', name: 'tenant-visit-fields', component: () => import('@/views/tenant/visit-fields/VisitFieldRulesView.vue'), meta: { permission: 'validation-rules.show' } },
      { path: 'validation-rules', name: 'tenant-validation-rules', component: () => import('@/views/tenant/validation-rules/ValidationRuleListView.vue'), meta: { permission: 'validation-rules.show' } },
      { path: 'languages', name: 'tenant-languages', component: () => import('@/views/tenant/languages/LanguageListView.vue'), meta: { permission: 'languages.show' } },
      { path: 'sub-wilaya-zones', name: 'tenant-sub-wilaya-zones', component: () => import('@/views/tenant/sub-wilaya-zones/SubWilayaZoneListView.vue'), meta: { permission: 'sub-wilaya-zones.show' } },
      { path: 'rule-types', name: 'tenant-rule-types', component: () => import('@/views/tenant/rule-types/RuleTypeListView.vue'), meta: { permission: 'rule-types.show' } },
      // Professionnels › Consentements (docs/api/consents.md).
      { path: 'consents', name: 'tenant-consents', component: () => import('@/views/tenant/consents/ConsentListView.vue'), meta: { permission: 'consents.show' } },
      // Planifier › Territoires (docs/api/territories.md).
      { path: 'territories', name: 'tenant-territories', component: () => import('@/views/tenant/territories/TerritoryListView.vue'), meta: { permission: 'territories.show' } },
      { path: 'territories/new', name: 'tenant-territory-new', component: () => import('@/views/tenant/territories/TerritoryCreateView.vue'), meta: { permission: 'territories.create' } },
      { path: 'territories/:id(\\d+)/covers', name: 'tenant-territory-covers', component: () => import('@/views/tenant/territories/TerritoryCoversEditView.vue'), props: true, meta: { permission: 'territories.update' } },
      { path: 'territories/:id(\\d+)', name: 'tenant-territory-detail', component: () => import('@/views/tenant/territories/TerritoryDetailView.vue'), props: true, meta: { permission: 'territories.show' } },
      // Planifier › Cycles (docs/api/cycles.md).
      { path: 'cycles', name: 'tenant-cycles', component: () => import('@/views/tenant/cycles/CycleListView.vue'), meta: { permission: 'cycles.show' } },
      { path: 'cycles/requests', name: 'tenant-cycle-requests', component: () => import('@/views/tenant/cycles/requests/CycleRequestsView.vue'), meta: { permission: 'cycles.update' } },
      { path: 'cycles/new', name: 'tenant-cycle-create', component: () => import('@/views/tenant/cycles/CycleCreateView.vue'), meta: { permission: 'cycles.create' } },
      { path: 'cycles/:id(\\d+)', name: 'tenant-cycle-detail', component: () => import('@/views/tenant/cycles/CycleDetailView.vue'), props: true, meta: { permission: 'cycles.show' } },
      // Visites (docs/api/visits.md): the list, a visit's page, the add page (also "Saisir le compte rendu").
      { path: 'visits', name: 'tenant-visits', component: () => import('@/views/tenant/visits/VisitListView.vue'), meta: { permission: 'visits.show' } },
      { path: 'visits/planning', name: 'tenant-visit-planning', component: () => import('@/views/tenant/visits/VisitPlanningView.vue'), meta: { permission: 'visits.show' } },
      { path: 'visits/plans', name: 'tenant-visit-plans', component: () => import('@/views/tenant/visits/VisitPlanListView.vue'), meta: { permission: 'visits.validate' } },
      { path: 'visits/new', name: 'tenant-visit-new', component: () => import('@/views/tenant/visits/VisitFormView.vue'), meta: { permission: 'visits.create' } },
      { path: 'visits/:id(\\d+)', name: 'tenant-visit-detail', component: () => import('@/views/tenant/visits/VisitDetailView.vue'), props: true, meta: { permission: 'visits.show' } },
      { path: 'visits/:id(\\d+)/report', name: 'tenant-visit-report', component: () => import('@/views/tenant/visits/VisitFormView.vue'), props: true, meta: { permission: 'visits.update' } },
      // Coaching › Séances, Réglages (docs/api/coaching-sessions.md).
      { path: 'coaching-sessions', name: 'tenant-coaching-sessions', component: () => import('@/views/tenant/coaching/CoachingSessionListView.vue'), meta: { permission: 'coaching-sessions.show' } },
      { path: 'coaching-sessions/:id(\\d+)', name: 'tenant-coaching-session', component: () => import('@/views/tenant/coaching/CoachingSessionView.vue'), props: true, meta: { permission: 'coaching-sessions.show' } },
      { path: 'coaching-sessions/:id(\\d+)/fill', name: 'tenant-coaching-session-fill', component: () => import('@/views/tenant/coaching/CoachingSessionFillView.vue'), props: true, meta: { permission: 'coaching-sessions.update' } },
      { path: 'coaching-settings', name: 'tenant-coaching-settings', component: () => import('@/views/tenant/coaching/CoachingSettingsView.vue'), meta: { permission: 'coaching-setup.show' } },
      // Commandes › Offres commerciales, Packs de commande, Réglages (docs/api/orders-setup.md).
      { path: 'packs', name: 'tenant-packs', component: () => import('@/views/tenant/orders/PackListView.vue'), meta: { permission: 'orders-setup.show' } },
      { path: 'packs/:id(\\d+)', name: 'tenant-pack', component: () => import('@/views/tenant/orders/PackDetailView.vue'), props: true, meta: { permission: 'orders-setup.show' } },
      { path: 'pack-commandes', name: 'tenant-pack-commandes', component: () => import('@/views/tenant/orders/PackCommandeListView.vue'), meta: { permission: 'orders-setup.show' } },
      { path: 'pack-commandes/:id(\\d+)', name: 'tenant-pack-commande', component: () => import('@/views/tenant/orders/PackCommandeDetailView.vue'), props: true, meta: { permission: 'orders-setup.show' } },
      { path: 'orders', name: 'tenant-orders', component: () => import('@/views/tenant/orders/OrderListView.vue'), meta: { permission: 'orders.show' } },
      { path: 'orders/new', name: 'tenant-order-new', component: () => import('@/views/tenant/orders/OrderFormView.vue'), meta: { permission: 'orders.create' } },
      { path: 'orders/:id(\\d+)', name: 'tenant-order', component: () => import('@/views/tenant/orders/OrderDetailView.vue'), props: true, meta: { permission: 'orders.show' } },
      { path: 'order-settings', name: 'tenant-order-settings', component: () => import('@/views/tenant/orders/OrderSettingsView.vue'), meta: { permission: 'orders-setup.show' } },
      // Réclamations (docs/api/complaints.md): Mes réclamations for everyone; À traiter and Réglages with complaints.handle.
      { path: 'complaints', name: 'tenant-complaints', component: () => import('@/views/tenant/complaints/ComplaintListView.vue') },
      { path: 'complaints/inbox', name: 'tenant-complaints-inbox', component: () => import('@/views/tenant/complaints/ComplaintListView.vue'), props: { inbox: true }, meta: { permission: 'complaints.handle' } },
      { path: 'complaints/:id(\\d+)', name: 'tenant-complaint', component: () => import('@/views/tenant/complaints/ComplaintView.vue'), props: true },
      { path: 'complaint-settings', name: 'tenant-complaint-settings', component: () => import('@/views/tenant/complaints/ComplaintSettingsView.vue'), meta: { permission: 'complaints.handle' } },
      // Aide › Mes tickets (docs/api/e-tickets.md): every lab user, opened from « ? » in the top bar.
      // The bell's « Tout voir » (delorc-api docs/api/notifications.md): every lab user, only their own lines.
      { path: 'notifications', name: 'tenant-notifications', component: () => import('@/views/tenant/notifications/NotificationListView.vue') },
      { path: 'help', name: 'tenant-help', component: () => import('@/views/tenant/help/HelpListView.vue') },
      { path: 'help/:id(\\d+)', name: 'tenant-help-ticket', component: () => import('@/views/tenant/help/HelpTicketView.vue'), props: true },
      // Enquêtes › Enquêtes (docs/api/surveys.md).
      { path: 'surveys', name: 'tenant-surveys', component: () => import('@/views/tenant/surveys/SurveyListView.vue'), meta: { permission: 'surveys.show' } },
      { path: 'my-surveys', name: 'tenant-my-surveys', component: () => import('@/views/tenant/surveys/MySurveysView.vue'), meta: { permission: 'surveys.show' } },
      { path: 'surveys/:id(\\d+)', name: 'tenant-survey', component: () => import('@/views/tenant/surveys/SurveyDetailView.vue'), props: true, meta: { permission: 'surveys.show' } },
      // Veille concurrentielle › Notes, Réglages (docs/api/competitive-informations.md).
      { path: 'competitive-informations', name: 'tenant-competitive-informations', component: () => import('@/views/tenant/competitive/CompetitiveListView.vue'), meta: { permission: 'competitive-informations.show' } },
      { path: 'competitive-informations/:id(\\d+)', name: 'tenant-competitive-information', component: () => import('@/views/tenant/competitive/CompetitiveDetailView.vue'), props: true, meta: { permission: 'competitive-informations.show' } },
      { path: 'competitive-settings', name: 'tenant-competitive-settings', component: () => import('@/views/tenant/competitive/CompetitiveSettingsView.vue'), meta: { permission: 'competitive-types.show' } },
      // Coaching › Programmes, Grille d'évaluation (docs/api/coaching-setup.md).
      { path: 'coachings', name: 'tenant-coachings', component: () => import('@/views/tenant/coaching/CoachingListView.vue'), meta: { permission: 'coaching-setup.show' } },
      { path: 'coachings/:id(\\d+)', name: 'tenant-coaching-detail', component: () => import('@/views/tenant/coaching/CoachingDetailView.vue'), props: true, meta: { permission: 'coaching-setup.show' } },
      { path: 'coaching-grid', name: 'tenant-coaching-grid', component: () => import('@/views/tenant/coaching/CoachingGridView.vue'), meta: { permission: 'coaching-setup.show' } },
      // Engager › Aides de visite (docs/api/advs.md).
      { path: 'advs', name: 'tenant-advs', component: () => import('@/views/tenant/advs/AdvListView.vue'), meta: { permission: 'advs.show' } },
      // Engager › Campagnes (docs/api/campaigns.md).
      { path: 'campaigns', name: 'tenant-campaigns', component: () => import('@/views/tenant/campaigns/CampaignListView.vue'), meta: { permission: 'campaigns.show' } },
      { path: 'campaigns/:id(\\d+)', name: 'tenant-campaign', component: () => import('@/views/tenant/campaigns/CampaignDetailView.vue'), props: true, meta: { permission: 'campaigns.show' } },
      // A campaign's emails and SMS, and the lab's templates (docs/api/campaign-messages.md). The API checks who writes and who approves.
      { path: 'campaigns/:id(\\d+)/messages/:messageId(\\d+)', name: 'tenant-campaign-message', component: () => import('@/views/tenant/campaigns/messages/CampaignMessageView.vue'), props: true, meta: { permission: 'campaigns.show' } },
      // A campaign's sendings (docs/api/campaign-sendings.md).
      { path: 'campaigns/:id(\\d+)/sendings/new', name: 'tenant-campaign-sending-new', component: () => import('@/views/tenant/campaigns/sendings/CampaignSendingNewView.vue'), props: true, meta: { permission: 'campaigns.update' } },
      { path: 'campaigns/:id(\\d+)/sendings/:sendingId(\\d+)', name: 'tenant-campaign-sending', component: () => import('@/views/tenant/campaigns/sendings/CampaignSendingView.vue'), props: true, meta: { permission: 'campaigns.show' } },
      // Materials: a distribution's page and Engager › Matériels (docs/api/materials.md).
      { path: 'campaigns/:id(\\d+)/materials/:distributionId(\\d+)', name: 'tenant-campaign-material', component: () => import('@/views/tenant/campaigns/materials/MaterialDistributionView.vue'), props: true, meta: { permission: 'campaigns.update' } },
      { path: 'material-stocks', name: 'tenant-material-stocks', component: () => import('@/views/tenant/materials/MaterialStockListView.vue'), meta: { permission: 'campaigns.show' } },
      // Marketing actions: an action's page and Engager › Actions marketing (docs/api/marketing-actions.md).
      { path: 'campaigns/:id(\\d+)/actions/:actionId(\\d+)', name: 'tenant-marketing-action', component: () => import('@/views/tenant/marketingActions/ActionMarketingView.vue'), props: true, meta: { permission: 'campaigns.show' } },
      { path: 'marketing-actions', name: 'tenant-marketing-actions', component: () => import('@/views/tenant/marketingActions/ActionMarketingProgressView.vue'), meta: { permission: 'campaigns.show' } },
      // Engager › Événements (docs/api/events.md). The API checks who may change, decide or fill a part.
      { path: 'events', name: 'tenant-events', component: () => import('@/views/tenant/events/EventListView.vue'), meta: { permission: 'events.show' } },
      { path: 'events/:id(\\d+)', name: 'tenant-event', component: () => import('@/views/tenant/events/EventDetailView.vue'), props: true, meta: { permission: 'events.show' } },
      { path: 'mail-templates', name: 'tenant-mail-templates', component: () => import('@/views/tenant/campaigns/templates/MailTemplateListView.vue'), meta: { permission: 'mail-templates.show' } },
      { path: 'mail-templates/:id(\\d+)', name: 'tenant-mail-template', component: () => import('@/views/tenant/campaigns/templates/MailTemplateView.vue'), props: true, meta: { permission: 'mail-templates.show' } },
      // Équipe › Frais (docs/api/expenses.md): the board for approvers, else the person's own month.
      { path: 'expenses', name: 'tenant-expenses', component: () => import('@/views/tenant/expenses/ExpenseBoardView.vue'), meta: { permission: 'expenses.show', feature: 'module.expenses' } },
      { path: 'expenses/me', name: 'tenant-expense-mine', component: () => import('@/views/tenant/expenses/ExpenseMonthView.vue'), meta: { permission: 'expenses.show', feature: 'module.expenses' } },
      { path: 'expenses/new', name: 'tenant-expense-new', component: () => import('@/views/tenant/expenses/ExpenseDayFormView.vue'), meta: { permission: 'expenses.create', feature: 'module.expenses' } },
      { path: 'expenses/day/:id(\\d+)', name: 'tenant-expense-edit', component: () => import('@/views/tenant/expenses/ExpenseDayFormView.vue'), props: true, meta: { permission: 'expenses.update', feature: 'module.expenses' } },
      { path: 'expenses/:userId(\\d+)', name: 'tenant-expense-month', component: () => import('@/views/tenant/expenses/ExpenseMonthView.vue'), props: true, meta: { permission: 'expenses.show', feature: 'module.expenses' } },
      // Planifier › Activités (docs/api/activities.md).
      { path: 'activities', name: 'tenant-activities', component: () => import('@/views/tenant/activities/ActivityListView.vue'), meta: { permission: 'activities.show' } },
      // Planifier › Objectifs, Fréquences (docs/api/objectives-frequencies.md).
      { path: 'objectives', name: 'tenant-objectives', component: () => import('@/views/tenant/objectives/ObjectiveListView.vue'), meta: { permission: 'objectives.show' } },
      // Planifier › Objectifs de vente (docs/api/sales-objectives.md): achieved comes from the orders.
      { path: 'sales-objectives', name: 'tenant-sales-objectives', component: () => import('@/views/tenant/salesObjectives/SalesObjectiveListView.vue'), meta: { permission: 'sales-objectives.show', feature: 'module.orders' } },
      { path: 'frequencies', name: 'tenant-frequencies', component: () => import('@/views/tenant/frequencies/FrequencyListView.vue'), meta: { permission: 'frequencies.show' } },
      { path: 'settings', name: 'tenant-settings', component: () => import('@/views/tenant/settings/SettingsHubView.vue') },
      { path: 'roles', name: 'tenant-roles', component: () => import('@/views/tenant/roles/RoleListView.vue'), meta: { permission: 'roles.show' } },
      { path: 'roles/:id/access', name: 'tenant-role-access', component: () => import('@/views/tenant/roles/RoleAccessView.vue'), props: true, meta: { permission: 'roles.show' } },
      { path: 'users', name: 'tenant-users', component: () => import('@/views/tenant/users/UserListView.vue'), meta: { permission: 'users.show' } },
      { path: 'users/:id', name: 'tenant-user-detail', component: () => import('@/views/tenant/users/UserDetailView.vue'), props: true, meta: { permission: 'users.show' } },
      { path: 'teams', name: 'tenant-teams', component: () => import('@/views/tenant/teams/TeamListView.vue'), meta: { permission: 'teams.show' } },
      { path: 'brands', name: 'tenant-brands', component: () => import('@/views/tenant/brands/BrandListView.vue'), meta: { permission: 'brands.show' } },
      { path: 'products', name: 'tenant-products', component: () => import('@/views/tenant/products/ProductListView.vue'), meta: { permission: 'products.show' } },
      { path: 'products/:id', name: 'tenant-product-detail', component: () => import('@/views/tenant/products/ProductDetailView.vue'), props: true, meta: { permission: 'products.show' } },
      { path: 'logs', name: 'tenant-logs', component: () => import('@/views/tenant/logs/ActivityLogListView.vue'), meta: { permission: 'activity-log.show' } },
      { path: 'permissions', name: 'tenant-permissions', component: () => import('@/views/tenant/permissions/PermissionListView.vue'), meta: { permission: 'roles.show' } },
    ],
  },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    // Central: `home` sends to the first page the person may see (guards). A lab: `home` is the welcome page.
    ...(space.isCentral ? [{ path: '/', name: 'home', component: () => import('@/views/HomeView.vue') }, ...centralRoutes] : labRoutes),
    // A lab's public page: a professional answers a consent from its link or QR code. No sign-in, no app shell.
    ...(space.isCentral ? [] : [{ path: '/consent/:token', name: 'public-consent', component: () => import('@/views/public/ConsentSignView.vue'), props: true, meta: { public: true } }]),
    // A lab's public page: a professional stops receiving campaign emails from the link in one (docs/api/campaign-sendings.md).
    ...(space.isCentral ? [] : [{ path: '/unsubscribe/:token', name: 'public-unsubscribe', component: () => import('@/views/public/UnsubscribeView.vue'), props: true, meta: { public: true } }]),
    ...(space.isCentral ? [] : [{ path: '/join/:token', name: 'public-join', component: () => import('@/views/public/JoinEventView.vue'), props: true, meta: { public: true } }]),
    {
      path: '/',
      component: () => import('@/layouts/SignInLayout.vue'),
      meta: { public: true },
      children: [
        { path: 'login', name: 'login', component: () => import('@/views/auth/LoginView.vue') },
        { path: 'forgot-password', name: 'forgot-password', component: () => import('@/views/auth/ForgotPasswordView.vue') },
        { path: 'set-password', name: 'set-password', component: () => import('@/views/auth/SetPasswordView.vue') },
        // Central only for now: lab users get My profile with the lab modules.
        ...(space.isCentral ? [{ path: 'email/confirm', name: 'confirm-email', component: () => import('@/views/auth/ConfirmEmailView.vue') }] : []),
        { path: 'lab-unavailable', name: 'lab-unavailable', component: () => import('@/views/auth/LabUnavailableView.vue') },
      ],
    },
  ],
})

installGuards(router)

export default router
