import { describe, expect, it } from 'vitest';
import { hidesBottomNav } from '../hooks/useHideBottomNav';

describe('hidesBottomNav', () => {
  it('shows the bar on the tabs themselves', () => {
    for (const path of ['/admin', '/admin/products', '/admin/quotes', '/admin/options']) {
      expect(hidesBottomNav(path), path).toBe(false);
    }
  });

  it('hides it on the screens opened from the products tab', () => {
    for (const path of ['/admin/products/new', '/admin/products/p1', '/admin/products/p1/edit']) {
      expect(hidesBottomNav(path), path).toBe(true);
    }
  });

  it('hides it on the sections reached through options', () => {
    expect(hidesBottomNav('/admin/calendar')).toBe(true);
    expect(hidesBottomNav('/admin/clients/c1')).toBe(true);
  });
});
