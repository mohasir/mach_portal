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

// Entries of the settings menu that open their own routed page instead of an inline panel.
export const SETTINGS_PAGES = {
  users: '/admin/settings/access/users',
  roles: '/admin/settings/access/roles',
  support: '/admin/settings/support',
} as const;

export type SettingsPageKey = keyof typeof SETTINGS_PAGES;
