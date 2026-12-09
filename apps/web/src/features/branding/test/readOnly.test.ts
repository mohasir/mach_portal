import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { BrandingPanel } from '../components/BrandingPanel';
import { DocumentForm } from '../components/DocumentForm';
import { LegalForm } from '../components/LegalForm';
import type { BrandingAdapter, BrandingData } from '../types';

// It loads the user's preferences through tRPC, which these renders have no provider for.
vi.mock('@/components/shared/Inputs/PhoneInput', () => ({ PhoneInput: () => null }));

const branding: BrandingData = {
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

const adapter: BrandingAdapter = {
  useSave: () => ({ save: async () => branding, isSaving: false }),
  logo: {
    uploadUrl: '/logo',
    onUploaded: () => {},
    onUploadError: () => {},
    remove: async () => {},
    isRemoving: false,
  },
};

const panel = (readOnly: boolean) =>
  renderToString(
    createElement(BrandingPanel, {
      branding,
      adapter,
      namePlaceholder: 'Acme',
      readOnly,
    }),
  );
const document = (readOnly: boolean) =>
  renderToString(createElement(DocumentForm, { branding, adapter, readOnly }));

const legal = (readOnly: boolean) =>
  renderToString(createElement(LegalForm, { branding, adapter, defaultCountry: null, readOnly }));

describe('branding forms without permission to edit', () => {
  it('shows the save and upload buttons when editable', () => {
    expect(panel(false)).toContain('type="submit"');
    expect(panel(false)).toContain('logo.upload');
    expect(document(false)).toContain('type="submit"');
    expect(legal(false)).toContain('type="submit"');
  });

  it('shows neither when read only', () => {
    expect(panel(true)).not.toContain('type="submit"');
    expect(panel(true)).not.toContain('logo.upload');
    expect(document(true)).not.toContain('type="submit"');
    expect(legal(true)).not.toContain('type="submit"');
  });
});
