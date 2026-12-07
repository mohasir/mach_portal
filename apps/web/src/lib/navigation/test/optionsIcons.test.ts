import { describe, expect, it } from 'vitest';
import { ADMIN_MENU, PRIMARY_HREFS } from '../config';
import { IconCardOptionsMap } from '../constants/icons';

describe('options screen', () => {
  it('has a card icon for every section outside the bottom bar', () => {
    const missing = ADMIN_MENU.flatMap((group) => group.items)
      .filter((item) => item.href && !PRIMARY_HREFS.has(item.href))
      .filter((item) => !IconCardOptionsMap[item.icon!])
      .map((item) => item.href);

    expect(missing).toEqual([]);
  });
});
