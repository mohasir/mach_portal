import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { invoices, quotes } from '../../../db/schema';
import { settleBackgroundTasks } from '../../../lib/background';
import { addMemberWithGrants, createTestUser, resetDb, testDb } from '../../../test/db';
import { seedQuoteStages } from '../../../test/fixtures/events';
import { callerFor } from '../../../test/trpcCaller';
import { seedInvoicingTenant } from './invoices.setup';

const notFound = { code: 'NOT_FOUND' };

describe('invoice access', () => {
  beforeEach(async () => {
    await resetDb();
    await seedQuoteStages();
  });
  afterEach(() => settleBackgroundTasks());

  it('does not reach a quote or an invoice of another tenant', async () => {
    const { tenant, seed } = await seedInvoicingTenant('tenant-a');
    const { tenant: other, seed: otherSeed } = await seedInvoicingTenant('tenant-b');
    const foreign = await callerFor(other, { id: other.userId }).invoices.create({
      quoteId: otherSeed.quoteId,
    });
    const api = callerFor(tenant, { id: tenant.userId });
    await expect(api.invoices.create({ quoteId: otherSeed.quoteId })).rejects.toMatchObject(
      notFound,
    );
    await expect(api.invoices.void({ id: foreign.id, reason: 'x' })).rejects.toMatchObject(
      notFound,
    );
    expect(await testDb.select().from(invoices)).toHaveLength(1);
    expect(seed.quoteId).not.toBe(otherSeed.quoteId);
  });

  it('limits an own-scope user to the quotes they created or are assigned', async () => {
    const { tenant, seed } = await seedInvoicingTenant('tenant-a');
    const me = await createTestUser();
    await addMemberWithGrants(me.id, tenant.id, [
      [RESOURCES.QUOTE, ACTIONS.READ, 'own'],
      [RESOURCES.INVOICE, ACTIONS.CREATE, 'own'],
      [RESOURCES.INVOICE, ACTIONS.VOID, 'own'],
    ]);
    const api = callerFor(tenant, me).invoices;

    await expect(api.create({ quoteId: seed.quoteId })).rejects.toMatchObject(notFound);
    const owner = callerFor(tenant, { id: tenant.userId });
    const someoneElses = await owner.invoices.create({ quoteId: seed.quoteId });
    await expect(api.void({ id: someoneElses.id, reason: 'x' })).rejects.toMatchObject(notFound);

    await testDb.update(quotes).set({ assignedToId: me.id }).where(eq(quotes.id, seed.quote2Id));
    await expect(api.create({ quoteId: seed.quote2Id })).resolves.toMatchObject({
      number: 'INV-000002',
    });
    expect(await testDb.select().from(invoices)).toHaveLength(2);
  });
});
