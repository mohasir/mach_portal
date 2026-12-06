import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QUOTE_STAGE } from '@repo/schemas';
import { eventHistory, events, quotes } from '../../../db/schema';
import { settleBackgroundTasks } from '../../../lib/background';
import {
  addMember,
  createTestTenant,
  createTestUser,
  resetDb,
  testDb,
  ALL_TOGGLEABLE_FEATURES,
  type TestTenant,
} from '../../../test/db';
import { seedEventsTenant, seedQuoteStages, type EventsSeed } from '../../../test/fixtures/events';
import { callerFor } from '../../../test/trpcCaller';

vi.mock('../../../lib/storage', () => ({
  getStorageProvider: () => ({
    upload: async ({ key }: { key: string }) => ({ url: `http://r2/${key}` }),
    delete: async () => undefined,
  }),
}));

describe('approving again a quote that already had an event', () => {
  let tenant: TestTenant;
  let seed: EventsSeed;

  beforeEach(async () => {
    await resetDb();
    await seedQuoteStages();
    const created = await createTestTenant('tenant-a', 'tenant-a', {
      features: ALL_TOGGLEABLE_FEATURES,
    });
    const owner = await createTestUser();
    await addMember(owner.id, created.id, 'superadmin');
    tenant = { ...created, userId: owner.id };
    seed = await seedEventsTenant(tenant, 'tenant-a');
  });
  // Editing a quote regenerates its PDF in the background, which would race the next reset.
  afterEach(() => settleBackgroundTasks());

  it('updates that event from the quote and keeps its notes and history', async () => {
    const api = callerFor(tenant, { id: tenant.userId });
    await testDb.update(events).set({ notes: 'keep me' }).where(eq(events.id, seed.eventId));
    await testDb.insert(eventHistory).values({
      tenantId: tenant.id,
      eventId: seed.eventId,
      type: 'completed',
      data: {},
    });

    await api.quotes.cancel({ id: seed.quoteId });
    await testDb
      .update(quotes)
      .set({ stageId: QUOTE_STAGE.QUOTED })
      .where(eq(quotes.id, seed.quoteId));
    await api.quotes.update({
      id: seed.quoteId,
      data: {
        clientId: seed.clientId,
        eventTypeId: seed.eventTypeId,
        eventDate: '2031-03-04',
        eventTime: '20:30',
        isDraft: true,
        selectOptionsAtQuote: false,
        depositRate: 0.5,
        lines: [{ productId: seed.productId, quantity: 10, subtotal: 900, selections: [] }],
      },
    });
    await api.quotes.approve({ id: seed.quoteId });

    const rows = await testDb.select().from(events).where(eq(events.quoteId, seed.quoteId));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: seed.eventId,
      eventDate: '2031-03-04',
      eventTime: '20:30',
      totalAmount: 900,
      notes: 'keep me',
      selectionsConfirmedAt: null,
    });
    const history = await testDb
      .select()
      .from(eventHistory)
      .where(eq(eventHistory.eventId, seed.eventId));
    expect(history.map((h) => h.type)).toContain('completed');
    const [quote] = await testDb.select().from(quotes).where(eq(quotes.id, seed.quoteId));
    expect(quote!.stageId).toBe(QUOTE_STAGE.CONFIRMED);
  });
});
