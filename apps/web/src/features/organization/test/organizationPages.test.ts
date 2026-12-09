import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ORGANIZATION_PAGES } from '../contants';
import { organizationKeyFromPathname, usesOrganizationSidebar } from '../helpers';

describe('ORGANIZATION_PAGES', () => {
  it('points every entry at a page that exists', () => {
    for (const href of Object.values(ORGANIZATION_PAGES)) {
      const page = fileURLToPath(new URL(`../../../app${href}/page.tsx`, import.meta.url));
      expect(existsSync(page), href).toBe(true);
    }
  });
});

describe('organizationKeyFromPathname', () => {
  it('resolves each page from its path', () => {
    for (const [key, href] of Object.entries(ORGANIZATION_PAGES)) {
      expect(organizationKeyFromPathname(href)).toBe(key);
    }
  });

  it('maps the root to General without swallowing the other pages', () => {
    expect(organizationKeyFromPathname('/admin/organization')).toBe('general');
    expect(organizationKeyFromPathname('/admin/organization/legal')).toBe('legal');
  });

  it('is undefined outside the organization pages', () => {
    expect(organizationKeyFromPathname('/admin/settings/security')).toBeUndefined();
  });
});

describe('usesOrganizationSidebar', () => {
  it('is on for the root and every section, off elsewhere', () => {
    expect(usesOrganizationSidebar('/admin/organization')).toBe(true);
    expect(usesOrganizationSidebar('/admin/organization/members')).toBe(true);
    expect(usesOrganizationSidebar('/admin/organizations')).toBe(false);
    expect(usesOrganizationSidebar('/admin/settings/security')).toBe(false);
    expect(usesOrganizationSidebar('/admin/quotes')).toBe(false);
  });
});
