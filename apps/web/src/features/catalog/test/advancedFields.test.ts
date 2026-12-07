import { describe, expect, it } from 'vitest';
import { hasAdvancedFieldError } from '../helpers';

describe('hasAdvancedFieldError', () => {
  it('is true when a field inside the advanced options failed', () => {
    expect(hasAdvancedFieldError([{ name: ['name'] }, { name: ['sku'] }])).toBe(true);
  });

  it('is false when only visible fields failed', () => {
    expect(hasAdvancedFieldError([{ name: ['name'] }, { name: ['price'] }])).toBe(false);
  });
});
