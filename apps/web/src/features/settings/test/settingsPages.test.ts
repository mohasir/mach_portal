import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SETTINGS_PAGES } from '../contants';
import { settingsKeyFromPathname } from '../helpers';

const pageFile = (dir: string) =>
  fileURLToPath(new URL(`../../../app${dir}/page.tsx`, import.meta.url));

describe('SETTINGS_PAGES', () => {
  it('points every entry at a page that exists', () => {
    for (const href of Object.values(SETTINGS_PAGES)) {
      // The sections that share the settings shell live in the (sections) route group.
      const routed = existsSync(pageFile(href));
      const grouped = existsSync(
        pageFile(href.replace('/admin/settings', '/admin/settings/(sections)')),
      );
      expect(routed || grouped, href).toBe(true);
    }
  });
});

describe('settingsKeyFromPathname', () => {
  it('resolves each page from its path', () => {
    for (const [key, href] of Object.entries(SETTINGS_PAGES)) {
      expect(settingsKeyFromPathname(href)).toBe(key);
    }
  });

  it('resolves nested paths to their page', () => {
    expect(settingsKeyFromPathname('/admin/settings/support/some-article')).toBe('support');
  });

  it('is undefined outside the settings pages', () => {
    expect(settingsKeyFromPathname('/admin/settings')).toBeUndefined();
    expect(settingsKeyFromPathname('/admin/clients')).toBeUndefined();
  });
});
