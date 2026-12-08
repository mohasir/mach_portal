import { describe, expect, it } from 'vitest';
import {
  DOCUMENT_FIELDS,
  IDENTITY_FIELDS,
  toBrandingFormValues,
  toBrandingInput,
} from '../helpers';
import type { BrandingData } from '../types';

const empty: BrandingData = {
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
    const input = toBrandingInput(
      { locale: 'en', title: '  ', footerContact: ['', ' b ', undefined, 'a'] },
      DOCUMENT_FIELDS,
    );
    expect(input).toMatchObject({
      locale: 'en',
      colorPrimary: null,
      title: null,
      footerTitle: null,
      footerContact: ['b', 'a'],
    });
  });

  it('sends no contacts when the list was never rendered', () => {
    expect(toBrandingInput({ locale: 'es' }, DOCUMENT_FIELDS).footerContact).toEqual([]);
  });

  it('reads null as absent', () => {
    const values = toBrandingFormValues({ ...empty, footerContact: ['Uno', 'Dos'] });
    expect(values).toMatchObject({ locale: 'es', footerContact: ['Uno', 'Dos'] });
    expect(values.title).toBeUndefined();
    expect(values.colorPrimary).toBeUndefined();
  });

  it('round-trips what is stored, split between the two sections', () => {
    const stored: BrandingData = {
      ...empty,
      colorPrimary: '#112233',
      phone: '555',
      legalName: 'Acme S.A.',
      footerTitle: 'Gracias',
      footerContact: ['Uno'],
    };
    const fields: Partial<BrandingData> = { ...stored };
    delete fields.logoUrl;
    const values = toBrandingFormValues(stored);
    expect({
      ...toBrandingInput(values, IDENTITY_FIELDS),
      ...toBrandingInput(values, DOCUMENT_FIELDS),
    }).toEqual(fields);
  });
});

describe('saving one section of the branding', () => {
  it('sends nothing of the other section', () => {
    const identity = toBrandingInput({ locale: 'es', phone: '555' }, IDENTITY_FIELDS);
    expect(Object.keys(identity).sort()).toEqual([...IDENTITY_FIELDS].sort());
    expect(identity).not.toHaveProperty('locale');
    expect(identity).not.toHaveProperty('footerContact');

    const document = toBrandingInput({ locale: 'en' }, DOCUMENT_FIELDS);
    expect(document).not.toHaveProperty('phone');
    expect(document).not.toHaveProperty('displayName');
  });
});
