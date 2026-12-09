import { describe, expect, it } from 'vitest';
import { isPeriodStart } from '@repo/schemas';
import { pickedPeriodStart } from '../periodHelpers';

describe('pickedPeriodStart', () => {
  it.each([
    ['week', '2027-03-04', '2027-03-01'],
    ['month', '2027-03-20', '2027-03-01'],
    ['quarter', '2027-05-15', '2027-04-01'],
    ['year', '2027-11-30', '2027-01-01'],
  ] as const)('snaps a %s pick to the start of its period', (type, picked, expected) => {
    const start = pickedPeriodStart(type, picked);
    expect(start).toBe(expected);
    expect(isPeriodStart(type, start)).toBe(true);
  });

  it('turns a month and a half into the biweekly start', () => {
    expect(pickedPeriodStart('biweekly', '2027-03-20', 1)).toBe('2027-03-01');
    expect(pickedPeriodStart('biweekly', '2027-03-05', 2)).toBe('2027-03-16');
    expect(isPeriodStart('biweekly', pickedPeriodStart('biweekly', '2027-03-05', 2))).toBe(true);
  });

  it('defaults the half to the first when none is chosen', () => {
    expect(pickedPeriodStart('biweekly', '2027-03-20')).toBe('2027-03-01');
  });
});
