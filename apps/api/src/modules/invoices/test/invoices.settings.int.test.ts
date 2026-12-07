import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { settleBackgroundTasks } from '../../../lib/background';
import { addMemberWithGrants, createTestUser, resetDb } from '../../../test/db';
import { seedQuoteStages } from '../../../test/fixtures/events';
import { callerFor } from '../../../test/trpcCaller';
import { seedInvoicingTenant } from './invoices.setup';

describe('invoicing settings', () => {
  beforeEach(async () => {
    await resetDb();
    await seedQuoteStages();
  });
  afterEach(() => settleBackgroundTasks());

  it('defaults to the INV prefix and asking whether to charge', async () => {
    const { tenant } = await seedInvoicingTenant('tenant-a');
    expect(await callerFor(tenant, { id: tenant.userId }).invoices.settings()).toEqual({
      prefix: 'INV',
      settlement: 'ask',
      notes: '',
      signatureUrl: null,
      signatureName: '',
      signatureTitle: '',
    });
  });

  it('saves the settings and numbers the next invoice with the new prefix, keeping the old ones', async () => {
    const { tenant, seed } = await seedInvoicingTenant('tenant-a');
    const api = callerFor(tenant, { id: tenant.userId });
    const first = await api.invoices.create({ quoteId: seed.quoteId });

    await api.invoices.updateSettings({ prefix: 'FAC', settlement: 'always' });
    expect(await api.invoices.settings()).toEqual({
      prefix: 'FAC',
      settlement: 'always',
      notes: '',
      signatureUrl: null,
      signatureName: '',
      signatureTitle: '',
    });
    expect(await api.invoices.createOptions()).toEqual({ settlement: 'always' });

    await api.invoices.void({ id: first.id, reason: 'x' });
    const second = await api.invoices.create({ quoteId: seed.quoteId });
    expect(second.number).toBe('FAC-000002');
    expect((await api.invoices.getById({ id: first.id })).number).toBe('INV-000001');
  });

  it('saves the invoice notes and clears them when emptied', async () => {
    const { tenant } = await seedInvoicingTenant('tenant-a');
    const api = callerFor(tenant, { id: tenant.userId });
    await api.invoices.updateSettings({
      prefix: 'INV',
      settlement: 'ask',
      notes: 'Not a tax document',
    });
    expect((await api.invoices.settings()).notes).toBe('Not a tax document');
    await api.invoices.updateSettings({ prefix: 'INV', settlement: 'ask', notes: '   ' });
    expect((await api.invoices.settings()).notes).toBe('');
  });

  it('works before any invoice exists and keeps the numbering at one', async () => {
    const { tenant, seed } = await seedInvoicingTenant('tenant-a');
    const api = callerFor(tenant, { id: tenant.userId });
    await api.invoices.updateSettings({ prefix: 'A1', settlement: 'never' });
    expect((await api.invoices.create({ quoteId: seed.quoteId })).number).toBe('A1-000001');
  });

  it('keeps the settings of each organization apart', async () => {
    const { tenant } = await seedInvoicingTenant('tenant-a');
    const { tenant: other } = await seedInvoicingTenant('tenant-b');
    await callerFor(tenant, { id: tenant.userId }).invoices.updateSettings({
      prefix: 'AAA',
      settlement: 'never',
    });
    expect(await callerFor(other, { id: other.userId }).invoices.settings()).toEqual({
      prefix: 'INV',
      settlement: 'ask',
      notes: '',
      signatureUrl: null,
      signatureName: '',
      signatureTitle: '',
    });
  });

  it('needs invoice_settings to read or change them, and invoice.create for the options', async () => {
    const { tenant } = await seedInvoicingTenant('tenant-a');
    const me = await createTestUser();
    await addMemberWithGrants(me.id, tenant.id, [[RESOURCES.INVOICE, ACTIONS.CREATE, 'all']]);
    const api = callerFor(tenant, me).invoices;
    await expect(api.settings()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(api.updateSettings({ prefix: 'X', settlement: 'never' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    expect(await api.createOptions()).toEqual({ settlement: 'ask' });
    // The invoice carries a payment method, so who invoices can list them.
    await expect(callerFor(tenant, me).paymentMethods.options()).resolves.toBeInstanceOf(Array);
  });
});
