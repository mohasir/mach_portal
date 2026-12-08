import i18n from 'i18next';
import { LOCALES, type AppLocale } from '@repo/schemas';
import { initReactI18next } from 'react-i18next';

import esCommon from '@/locales/es/common.json';
import esApi from '@/locales/es/api.json';
import esAuth from '@/locales/es/auth.json';
import esAdmin from '@/locales/es/admin.json';
import esDashboard from '@/locales/es/dashboard.json';
import esUsers from '@/locales/es/users.json';
import esClients from '@/locales/es/clients.json';
import esStaff from '@/locales/es/staff.json';
import esCatalog from '@/locales/es/catalog.json';
import esEventTypes from '@/locales/es/eventTypes.json';
import esRescheduleReasons from '@/locales/es/rescheduleReasons.json';
import esSettings from '@/locales/es/settings.json';
import esQuotes from '@/locales/es/quotes.json';
import esEvents from '@/locales/es/events.json';
import esPayments from '@/locales/es/payments.json';
import esInvoices from '@/locales/es/invoices.json';
import esNotifications from '@/locales/es/notifications.json';
import esSupport from '@/locales/es/support.json';
import esTenant from '@/locales/es/tenant.json';
import esRoles from '@/locales/es/roles.json';
import esVocabulary from '@/locales/es/vocabulary.json';
import esUnitsOfMeasure from '@/locales/es/unitsOfMeasure.json';
import esChargeTypes from '@/locales/es/chargeTypes.json';
import esPaymentMethods from '@/locales/es/paymentMethods.json';
import esProductCategories from '@/locales/es/productCategories.json';
import esConsole from '@/locales/es/console.json';
import esBranding from '@/locales/es/branding.json';
import enCommon from '@/locales/en/common.json';
import enApi from '@/locales/en/api.json';
import enAuth from '@/locales/en/auth.json';
import enAdmin from '@/locales/en/admin.json';
import enDashboard from '@/locales/en/dashboard.json';
import enUsers from '@/locales/en/users.json';
import enClients from '@/locales/en/clients.json';
import enStaff from '@/locales/en/staff.json';
import enCatalog from '@/locales/en/catalog.json';
import enEventTypes from '@/locales/en/eventTypes.json';
import enRescheduleReasons from '@/locales/en/rescheduleReasons.json';
import enSettings from '@/locales/en/settings.json';
import enQuotes from '@/locales/en/quotes.json';
import enEvents from '@/locales/en/events.json';
import enPayments from '@/locales/en/payments.json';
import enInvoices from '@/locales/en/invoices.json';
import enNotifications from '@/locales/en/notifications.json';
import enSupport from '@/locales/en/support.json';
import enTenant from '@/locales/en/tenant.json';
import enRoles from '@/locales/en/roles.json';
import enVocabulary from '@/locales/en/vocabulary.json';
import enUnitsOfMeasure from '@/locales/en/unitsOfMeasure.json';
import enChargeTypes from '@/locales/en/chargeTypes.json';
import enPaymentMethods from '@/locales/en/paymentMethods.json';
import enProductCategories from '@/locales/en/productCategories.json';
import enConsole from '@/locales/en/console.json';
import enBranding from '@/locales/en/branding.json';

export const locales = LOCALES;
export type Locale = AppLocale;
export const defaultLocale: Locale = 'es';

i18n.use(initReactI18next).init({
  resources: {
    es: {
      common: esCommon,
      api: esApi,
      auth: esAuth,
      admin: esAdmin,
      dashboard: esDashboard,
      users: esUsers,
      clients: esClients,
      staff: esStaff,
      catalog: esCatalog,
      eventTypes: esEventTypes,
      rescheduleReasons: esRescheduleReasons,
      settings: esSettings,
      quotes: esQuotes,
      events: esEvents,
      payments: esPayments,
      invoices: esInvoices,
      notifications: esNotifications,
      support: esSupport,
      tenant: esTenant,
      roles: esRoles,
      vocabulary: esVocabulary,
      unitsOfMeasure: esUnitsOfMeasure,
      chargeTypes: esChargeTypes,
      paymentMethods: esPaymentMethods,
      productCategories: esProductCategories,
      console: esConsole,
      branding: esBranding,
    },
    en: {
      common: enCommon,
      api: enApi,
      auth: enAuth,
      admin: enAdmin,
      dashboard: enDashboard,
      users: enUsers,
      clients: enClients,
      staff: enStaff,
      catalog: enCatalog,
      eventTypes: enEventTypes,
      rescheduleReasons: enRescheduleReasons,
      settings: enSettings,
      quotes: enQuotes,
      events: enEvents,
      payments: enPayments,
      invoices: enInvoices,
      notifications: enNotifications,
      support: enSupport,
      tenant: enTenant,
      roles: enRoles,
      vocabulary: enVocabulary,
      unitsOfMeasure: enUnitsOfMeasure,
      chargeTypes: enChargeTypes,
      paymentMethods: enPaymentMethods,
      productCategories: enProductCategories,
      console: enConsole,
      branding: enBranding,
    },
  },
  lng: defaultLocale,
  fallbackLng: defaultLocale,
  ns: [
    'common',
    'api',
    'auth',
    'admin',
    'dashboard',
    'users',
    'clients',
    'staff',
    'catalog',
    'eventTypes',
    'rescheduleReasons',
    'settings',
    'quotes',
    'events',
    'payments',
    'invoices',
    'notifications',
    'support',
    'tenant',
    'roles',
    'vocabulary',
    'unitsOfMeasure',
    'chargeTypes',
    'paymentMethods',
    'productCategories',
    'console',
    'branding',
  ],
  defaultNS: 'common',
  interpolation: { escapeValue: false },
});

export default i18n;
