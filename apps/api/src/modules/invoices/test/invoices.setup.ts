import { eq } from 'drizzle-orm';
import { QUOTE_STAGE, type QuoteStageId } from '@repo/schemas';
import { quotes } from '../../../db/schema';
import {
  addMember,
  createTestTenant,
  createTestUser,
  testDb,
  ALL_TOGGLEABLE_FEATURES,
  type TestTenant,
} from '../../../test/db';
import { seedEventsTenant, type EventsSeed } from '../../../test/fixtures/events';

export async function seedInvoicingTenant(slug: string, features = ALL_TOGGLEABLE_FEATURES) {
  const tenant = await createTestTenant(slug, slug, { features });
  const owner = await createTestUser();
  await addMember(owner.id, tenant.id, 'superadmin');
  const full: TestTenant = { ...tenant, userId: owner.id };
  const seed: EventsSeed = await seedEventsTenant(full, slug);
  // The fixture quote totals are zero by default; bill a known amount.
  await testDb
    .update(quotes)
    .set({ subtotal: 1000, total: 1000 })
    .where(eq(quotes.id, seed.quoteId));
  return { tenant: full, seed };
}

// Extra approved quotes of the tenant, each with a total of 500 and no event or lines.
export async function addApprovedQuotes(tenant: TestTenant, seed: EventsSeed, count: number) {
  const rows = await testDb
    .insert(quotes)
    .values(
      Array.from({ length: count }, (_, i) => ({
        tenantId: tenant.id,
        clientId: seed.clientId,
        seq: 100 + i,
        number: `QUO-9${i}`,
        stageId: QUOTE_STAGE.CONFIRMED,
        subtotal: 500,
        total: 500,
        createdById: tenant.userId,
      })),
    )
    .returning({ id: quotes.id });
  return rows.map((r) => r.id);
}

export const setStage = (quoteId: string, stageId: QuoteStageId) =>
  testDb.update(quotes).set({ stageId }).where(eq(quotes.id, quoteId));
