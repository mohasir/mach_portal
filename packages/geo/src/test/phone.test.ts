import { describe, expect, it } from 'vitest';
import { formatPhone, isDialCodeOnly, toE164 } from '../phone';

describe('formatPhone', () => {
  it('formats a number of a supported country by its own prefix', () => {
    expect(formatPhone('+12125550100')).toBe('+1 (212) 555-0100');
    expect(formatPhone('+50588881234')).toBe('+505 8888-1234');
  });

  it('leaves anything else as it was written', () => {
    for (const value of ['555', '(212) 555-0100', '+525512345678', '+1 212 ext. 4', '']) {
      expect(formatPhone(value)).toBe(value);
    }
  });
});

describe('toE164', () => {
  it('completes a free-text number with the prefix of the country', () => {
    expect(toE164('(212) 555-0100', 'US')).toBe('+12125550100');
    expect(toE164('1 212 555 0100', 'US')).toBe('+12125550100');
    expect(toE164('8888-1234', 'NI')).toBe('+50588881234');
    expect(toE164('+505 8888 1234', 'US')).toBe('+50588881234');
  });

  it('does not guess when the number does not fit', () => {
    for (const value of ['555', '212 555 0100 ext 4', '+52 55 1234 5678', '']) {
      expect(toE164(value, 'US')).toBe(value);
    }
  });
});

describe('isDialCodeOnly', () => {
  it('is true for a bare prefix of a supported country', () => {
    expect(isDialCodeOnly('+1')).toBe(true);
    expect(isDialCodeOnly('+505')).toBe(true);
    expect(isDialCodeOnly('+50588881234')).toBe(false);
  });
});
