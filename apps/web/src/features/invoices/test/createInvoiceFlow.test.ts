import { describe, expect, it } from 'vitest';
import { INVOICE_SETTLEMENTS, QUOTE_STAGE } from '@repo/schemas';
import es from '@/locales/es/invoices.json';
import en from '@/locales/en/invoices.json';
import {
  canCreateAndInvoice,
  canGenerateInvoice,
  effectiveCollect,
  showsCollectSwitch,
} from '../helpers';

describe('collect switch', () => {
  it('is offered only when the organization asks each time', () => {
    expect(showsCollectSwitch('ask')).toBe(true);
    expect(showsCollectSwitch('never')).toBe(false);
    expect(showsCollectSwitch('always')).toBe(false);
  });

  it('collects as the setting says, and as the switch says when asked', () => {
    expect(effectiveCollect('never', true)).toBe(false);
    expect(effectiveCollect('always', false)).toBe(true);
    expect(effectiveCollect('ask', true)).toBe(true);
    expect(effectiveCollect('ask', false)).toBe(false);
  });

  it('names every setting in both languages', () => {
    for (const mode of INVOICE_SETTLEMENTS) {
      expect(es.settings.settlement[mode], mode).toBeTruthy();
      expect(en.settings.settlement[mode], mode).toBeTruthy();
    }
  });
});

describe('generate invoice action', () => {
  const open = {
    stageId: QUOTE_STAGE.CONFIRMED,
    isArchived: false,
    hasActiveInvoice: false,
    canCreate: true,
  };

  it('shows on an approved, active quote without an invoice for who can invoice', () => {
    expect(canGenerateInvoice(open)).toBe(true);
  });

  it.each([
    ['not approved', { stageId: QUOTE_STAGE.QUOTED }],
    ['cancelled', { stageId: QUOTE_STAGE.CANCELLED }],
    ['archived', { isArchived: true }],
    ['already invoiced', { hasActiveInvoice: true }],
    ['without permission', { canCreate: false }],
  ])('hides when %s', (_name, patch) => {
    expect(canGenerateInvoice({ ...open, ...patch })).toBe(false);
  });
});

describe('create and invoice action', () => {
  it('is offered unless the setting always collects and the user cannot register payments', () => {
    expect(canCreateAndInvoice({ settlement: 'always', canCollect: false })).toBe(false);
    expect(canCreateAndInvoice({ settlement: 'always', canCollect: true })).toBe(true);
    expect(canCreateAndInvoice({ settlement: 'ask', canCollect: false })).toBe(true);
    expect(canCreateAndInvoice({ settlement: 'never', canCollect: false })).toBe(true);
    expect(canCreateAndInvoice({ settlement: undefined, canCollect: false })).toBe(true);
  });
});
