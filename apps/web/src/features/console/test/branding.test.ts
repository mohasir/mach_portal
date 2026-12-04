import { describe, expect, it } from 'vitest';
import { mergeBrandingInput, toBrandingFormValues, toBrandingInput } from '../helpers';
import type { ConsoleBranding } from '../types';

const empty: ConsoleBranding = {
  logoUrl: null,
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

describe('branding form values', () => {
  it('sends absent and blank fields as null and only the written contacts, in order', () => {
    const input = toBrandingInput('org', {
      locale: 'en',
      title: '  ',
      footerContact: ['', ' b ', undefined, 'a'],
    });
    expect(input).toMatchObject({
      organizationId: 'org',
      locale: 'en',
      colorPrimary: null,
      title: null,
      footerTitle: null,
      footerContact: ['b', 'a'],
    });
  });

  it('sends no contacts when the list was never rendered', () => {
    expect(toBrandingInput('org', { locale: 'es' }).footerContact).toEqual([]);
  });

  it('reads null as absent', () => {
    const values = toBrandingFormValues({ ...empty, footerContact: ['Uno', 'Dos'] });
    expect(values).toMatchObject({ locale: 'es', footerContact: ['Uno', 'Dos'] });
    expect(values.title).toBeUndefined();
    expect(values.colorPrimary).toBeUndefined();
  });

  it('round-trips what is stored', () => {
    const stored: ConsoleBranding = {
      ...empty,
      colorPrimary: '#112233',
      phone: '555',
      legalName: 'Acme S.A.',
      footerTitle: 'Gracias',
      footerContact: ['Uno'],
    };
    const fields: Partial<ConsoleBranding> = { ...stored };
    delete fields.logoUrl;
    expect(toBrandingInput('org', toBrandingFormValues(stored))).toEqual({
      organizationId: 'org',
      ...fields,
    });
  });
});

describe('saving one section of the branding', () => {
  const stored: ConsoleBranding = {
    ...empty,
    colorPrimary: '#112233',
    footerTitle: 'Gracias',
    footerContact: ['Uno'],
    locale: 'en',
  };

  it('keeps what the section does not edit', () => {
    expect(mergeBrandingInput('org', stored, { phone: '555' })).toMatchObject({
      phone: '555',
      colorPrimary: '#112233',
      footerTitle: 'Gracias',
      footerContact: ['Uno'],
      locale: 'en',
    });
  });

  it('clears what the section left empty', () => {
    const input = mergeBrandingInput('org', stored, { colorPrimary: undefined, footerContact: [] });
    expect(input).toMatchObject({ colorPrimary: null, footerContact: [], footerTitle: 'Gracias' });
  });
});
