import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SETTINGS_PAGES } from '../contants';

describe('SETTINGS_PAGES', () => {
  it('points every entry at a page that exists', () => {
    for (const href of Object.values(SETTINGS_PAGES)) {
      const page = fileURLToPath(new URL(`../../../app${href}/page.tsx`, import.meta.url));
      expect(existsSync(page), href).toBe(true);
    }
  });
});
