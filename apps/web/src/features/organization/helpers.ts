import { ORGANIZATION_PAGES, type OrganizationPageKey } from './contants';

const ROOT = ORGANIZATION_PAGES.general;

export const organizationKeyFromPathname = (pathname: string): OrganizationPageKey | undefined => {
  if (pathname === ROOT) return 'general';
  return (Object.entries(ORGANIZATION_PAGES) as [OrganizationPageKey, string][]).find(
    ([key, href]) => key !== 'general' && (pathname === href || pathname.startsWith(`${href}/`)),
  )?.[0];
};

export const usesOrganizationSidebar = (pathname: string): boolean =>
  organizationKeyFromPathname(pathname) !== undefined;
