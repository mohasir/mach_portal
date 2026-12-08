import { router } from './trpc';
import { dashboardRouter } from '../../modules/dashboard/dashboard.router';
import { usersRouter } from '../../modules/users/users.router';
import { userPreferencesRouter } from '../../modules/userPreferences/userPreferences.router';
import { clientsRouter } from '../../modules/clients/clients.router';
import { staffRouter } from '../../modules/staff/staff.router';
import { productsRouter } from '../../modules/products/products.router';
import { eventTypesRouter } from '../../modules/eventTypes/eventTypes.router';
import { unitsOfMeasureRouter } from '../../modules/unitsOfMeasure/unitsOfMeasure.router';
import { productCategoriesRouter } from '../../modules/productCategories/productCategories.router';
import { chargeTypesRouter } from '../../modules/chargeTypes/chargeTypes.router';
import { paymentMethodsRouter } from '../../modules/paymentMethods/paymentMethods.router';
import { rescheduleReasonsRouter } from '../../modules/rescheduleReasons/rescheduleReasons.router';
import { configRouter } from '../../modules/config/config.router';
import { locationSettingsRouter } from '../../modules/locationSettings/locationSettings.router';
import { quotesRouter } from '../../modules/quotes/quotes.router';
import { eventsRouter } from '../../modules/events/events.router';
import { paymentsRouter } from '../../modules/payments/payments.router';
import { invoicesRouter } from '../../modules/invoices/invoices.router';
import { templatesRouter } from '../../modules/templates/templates.router';
import { notificationsRouter } from '../../modules/notifications/notifications.router';
import { tenantRouter } from '../../modules/tenant/tenant.router';
import { organizationProfileRouter } from '../../modules/organizationProfile/organizationProfile.router';
import { rolesRouter } from '../../modules/roles/roles.router';
import { featuresRouter } from '../../modules/features/features.router';
import { consoleRouter } from '../../modules/console/console.router';

export const appRouter = router({
  tenant: tenantRouter,
  organizationProfile: organizationProfileRouter,
  roles: rolesRouter,
  features: featuresRouter,
  dashboard: dashboardRouter,
  users: usersRouter,
  userPreferences: userPreferencesRouter,
  clients: clientsRouter,
  staff: staffRouter,
  products: productsRouter,
  unitsOfMeasure: unitsOfMeasureRouter,
  productCategories: productCategoriesRouter,
  chargeTypes: chargeTypesRouter,
  paymentMethods: paymentMethodsRouter,
  eventTypes: eventTypesRouter,
  rescheduleReasons: rescheduleReasonsRouter,
  config: configRouter,
  locationSettings: locationSettingsRouter,
  quotes: quotesRouter,
  events: eventsRouter,
  payments: paymentsRouter,
  invoices: invoicesRouter,
  templates: templatesRouter,
  notifications: notificationsRouter,
  console: consoleRouter,
});

export type AppRouter = typeof appRouter;
