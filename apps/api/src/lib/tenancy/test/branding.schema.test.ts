import { updateBrandingSchema } from '@repo/schemas';
import { describe, expect, it } from 'vitest';

const base = {
  colorPrimary: null,
  colorOnPrimary: null,
  colorTableRowBand: null,
  colorMutedText: null,
  title: null,
  displayName: null,
  email: null,
  phone: null,
  address: null,
  legalName: null,
  taxId: null,
  social: null,
  footerTitle: null,
  footerSubtitle: null,
  footerContact: [],
  locale: 'es',
};

describe('updateBrandingSchema', () => {
  it('turns blank texts into null and drops blank footer contacts', () => {
    const parsed = updateBrandingSchema.parse({
      ...base,
      title: '  ',
      phone: ' 555 ',
      footerContact: ['b', '', ' a '],
    });
    expect(parsed).toMatchObject({ title: null, phone: '555', footerContact: ['b', 'a'] });
  });

  it.each(['', 'red', '#FFF', '#12345G'])('rejects the color %j', (colorPrimary) => {
    expect(updateBrandingSchema.safeParse({ ...base, colorPrimary }).success).toBe(false);
  });

  it.each([
    { title: 'a'.repeat(61) },
    { email: 'a'.repeat(121) },
    { legalName: 'a'.repeat(121) },
    { taxId: 'a'.repeat(121) },
    { footerTitle: 'a'.repeat(81) },
    { footerSubtitle: 'a'.repeat(81) },
    { footerContact: Array(7).fill('a') },
    { footerContact: ['a'.repeat(121)] },
    { locale: 'fr' },
  ])('rejects %j', (patch) => {
    expect(updateBrandingSchema.safeParse({ ...base, ...patch }).success).toBe(false);
  });
});
