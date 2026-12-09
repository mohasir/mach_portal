export const ORGANIZATION_PAGES = {
  general: '/admin/organization',
  legal: '/admin/organization/legal',
  document: '/admin/organization/document',
  members: '/admin/organization/members',
} as const;

export type OrganizationPageKey = keyof typeof ORGANIZATION_PAGES;

// Pages with a header action (e.g. "Add"): hosted by the shell header on desktop.
export const ORGANIZATION_ACTION_PAGES: readonly OrganizationPageKey[] = ['members'];
