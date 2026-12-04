import { describe, expect, it } from 'vitest';
import dayjs from 'dayjs';
import { canConfirmDay, monthOptions, yearOptions } from '../helpers';

describe('yearOptions', () => {
  it('lists every year of the range, newest first', () => {
    expect(yearOptions({ from: 2024, to: 2026 }).map((o) => o.value)).toEqual([2026, 2025, 2024]);
  });
});

describe('monthOptions', () => {
  it('names the twelve months in the app locale', () => {
    const options = monthOptions('es');
    expect(options.map((o) => o.value)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(options[0]!.label).toMatch(/^ene/);
  });
});

describe('canConfirmDay', () => {
  const draft = dayjs('2026-12-04');

  it('confirms the highlighted day', () => {
    expect(canConfirmDay(draft, draft, true)).toBe(true);
  });

  // Picking a year and pressing done must not save a day that is no longer on screen.
  it('blocks a day that scrolled out of view when years can be jumped', () => {
    expect(canConfirmDay(draft, draft.year(1990), true)).toBe(false);
  });

  it('keeps confirming it when only months are stepped', () => {
    expect(canConfirmDay(draft, draft.subtract(1, 'month'), false)).toBe(true);
  });
});
