// ISO 4217 code
export const CURRENCY_OPTIONS = [
  { value: 'USD', label: 'USD — US Dollar' },
  { value: 'EUR', label: 'EUR — Euro' },
  { value: 'MXN', label: 'MXN — Peso mexicano' },
  { value: 'ARS', label: 'ARS — Peso argentino' },
  { value: 'COP', label: 'COP — Peso colombiano' },
  { value: 'CAD', label: 'CAD — Canadian Dollar' },
];

export const TAG_COLOR_PRESETS = [
  {
    label: 'Tag',
    colors: [
      '#f5222d',
      '#fa541c',
      '#fa8c16',
      '#faad14',
      '#a0d911',
      '#52c41a',
      '#13c2c2',
      '#1677ff',
      '#2f54eb',
      '#722ed1',
      '#eb2f96',
    ],
  },
];

// Every settings menu entry is a routed page of its own.
export const SETTINGS_PAGES = {
  profile: '/admin/settings/profile',
  userPreferences: '/admin/settings/user-preferences',
  security: '/admin/settings/security',
  members: '/admin/settings/members',
  roles: '/admin/settings/roles',
  permissions: '/admin/settings/permissions',
  organizationBranding: '/admin/settings/organization-branding',
  organizationDocument: '/admin/settings/organization-document',
  general: '/admin/settings/general',
  preferences: '/admin/settings/preferences',
  quotePdfTemplate: '/admin/settings/quote-pdf-template',
  support: '/admin/settings/support',
  about: '/admin/settings/about',
} as const;

export type SettingsPageKey = keyof typeof SETTINGS_PAGES;

// Pages with a header action (e.g. "Add"): on desktop the shell header hosts it, on mobile the
// page draws its own header.
export const SETTINGS_ACTION_PAGES: readonly SettingsPageKey[] = ['members', 'roles'];
