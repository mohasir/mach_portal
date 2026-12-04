import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createClientSchema, createQuoteSchema, updateClientSchema } from '@repo/schemas';
import { clients, quotes } from '../../../db/schema';
import { settleBackgroundTasks } from '../../../lib/background';
import {
  addMember,
  ALL_TOGGLEABLE_FEATURES,
  createTestTenant,
  createTestUser,
  resetDb,
  testDb,
} from '../../../test/db';
import { insertAppSettings } from '../../../lib/tenancy/baseData';
import { seedQuoteStages } from '../../../test/fixtures/events';
import { callerFor } from '../../../test/trpcCaller';

type ClientInput = Parameters<typeof createClientSchema.parse>[0] & object;

async function setup(slug: string, taxData: boolean) {
  const tenant = await createTestTenant(slug, slug, {
    features: ALL_TOGGLEABLE_FEATURES.filter((key) => taxData || key !== 'clientTaxData'),
  });
  await insertAppSettings(tenant.id, testDb);
  const owner = await createTestUser();
  await addMember(owner.id, tenant.id, 'superadmin');
  const caller = callerFor(tenant, owner);
  return {
    tenant,
    caller,
    create: (input: object) =>
      caller.clients.create(createClientSchema.parse(input as ClientInput)),
    update: (id: string, input: object) =>
      caller.clients.update({ id, data: input as ReturnType<typeof updateClientSchema.parse> }),
  };
}

const stored = async (id: string) =>
  (await testDb.select().from(clients).where(eq(clients.id, id)))[0]!;

const insertClient = async (tenantId: string, values: Partial<typeof clients.$inferInsert>) => {
  const [row] = await testDb
    .insert(clients)
    .values({ tenantId, name: 'Stored', ...values })
    .returning({ id: clients.id });
  return row!.id;
};

const notEnabled = {
  cause: { code: 'FEATURE_NOT_ENABLED', details: { feature: 'clientTaxData' } },
};
const notAllowed = { code: 'BAD_REQUEST', cause: { code: 'CLIENT_FIELD_NOT_ALLOWED' } };

describe('client data', () => {
  let on: Awaited<ReturnType<typeof setup>>;
  let off: Awaited<ReturnType<typeof setup>>;

  beforeEach(async () => {
    await resetDb();
    await seedQuoteStages();
    on = await setup('with-tax', true);
    off = await setup('without-tax', false);
  });
  afterEach(() => settleBackgroundTasks());

  describe('with the tax data add-on', () => {
    it('creates natural and legal clients with their documents', async () => {
      const ana = await on.create({
        name: 'Ana',
        lastName: 'Pérez',
        documentType: 'national_id',
        documentNumber: 'V-1',
        birthDate: '1990-05-01',
        gender: 'female',
        phoneType: 'mobile',
      });
      expect(ana).toMatchObject({ clientType: 'natural', fullName: 'Ana Pérez', gender: 'female' });
      const sol = await on.create({
        name: 'Eventos Sol C.A.',
        clientType: 'legal',
        documentType: 'tax_id',
        documentNumber: 'J-1',
      });
      expect(sol).toMatchObject({ clientType: 'legal', fullName: 'Eventos Sol C.A.' });
    });

    it('rejects data that does not belong to the client type', async () => {
      await expect(
        on.create({ name: 'Sol', clientType: 'legal', lastName: 'x' }),
      ).rejects.toMatchObject(notAllowed);
      const id = await insertClient(on.tenant.id, { clientType: 'legal' });
      await expect(on.update(id, { name: 'Sol', gender: 'male' })).rejects.toMatchObject(
        notAllowed,
      );
      await expect(on.update(id, { name: 'Sol', documentType: 'passport' })).rejects.toMatchObject(
        notAllowed,
      );
    });

    it('never changes the type of a client', async () => {
      const id = await insertClient(on.tenant.id, {});
      await expect(on.update(id, { name: 'X', clientType: 'legal' })).rejects.toMatchObject({
        code: 'BAD_REQUEST',
        cause: { code: 'CLIENT_TYPE_IMMUTABLE' },
      });
      await expect(on.update(id, { name: 'X', clientType: 'natural' })).resolves.toMatchObject({
        name: 'X',
        clientType: 'natural',
      });
    });

    it('clears a blanked field and keeps an omitted one', async () => {
      const id = await insertClient(on.tenant.id, {
        email: 'a@example.com',
        phone: '555',
        lastName: 'Pérez',
        address: 'Calle 1',
        documentType: 'passport',
        documentNumber: 'P-1',
      });
      await on.update(
        id,
        updateClientSchema.parse({ name: 'Ana', email: '', phone: null, lastName: '' }),
      );
      expect(await stored(id)).toMatchObject({
        email: null,
        phone: null,
        lastName: null,
        fullName: 'Ana',
        address: 'Calle 1',
        documentNumber: 'P-1',
      });
    });

    it('does not reach a client of another organization', async () => {
      const id = await insertClient(off.tenant.id, {});
      await expect(on.update(id, { name: 'Hijack' })).rejects.toMatchObject({
        cause: { code: 'CLIENT_NOT_FOUND' },
      });
      expect((await stored(id)).name).toBe('Stored');
    });
  });

  describe('without the tax data add-on', () => {
    it('refuses to write tax data', async () => {
      await expect(off.create({ name: 'Sol', clientType: 'legal' })).rejects.toMatchObject(
        notEnabled,
      );
      await expect(off.create({ name: 'Ana', documentNumber: 'V-1' })).rejects.toMatchObject(
        notEnabled,
      );
      const id = await insertClient(off.tenant.id, { documentNumber: 'V-1' });
      await expect(off.update(id, { name: 'Ana', documentNumber: null })).rejects.toMatchObject(
        notEnabled,
      );
      expect((await stored(id)).documentNumber).toBe('V-1');
    });

    it('creates a natural client with personal data', async () => {
      await expect(
        off.create({
          name: 'Ana',
          lastName: 'Pérez',
          birthDate: '1990-05-01',
          gender: 'female',
          phoneType: 'home',
        }),
      ).resolves.toMatchObject({ clientType: 'natural', fullName: 'Ana Pérez' });
    });

    it('keeps the stored document when the client is edited', async () => {
      const id = await insertClient(off.tenant.id, {
        documentType: 'passport',
        documentNumber: 'P-1',
      });
      await off.update(id, { name: 'Ana', phone: '555' });
      expect(await stored(id)).toMatchObject({
        name: 'Ana',
        documentType: 'passport',
        documentNumber: 'P-1',
      });
    });

    it('still edits a legal client', async () => {
      const id = await insertClient(off.tenant.id, { clientType: 'legal', documentNumber: 'J-1' });
      await off.update(id, { name: 'Sol Nuevo', phone: '555' });
      expect(await stored(id)).toMatchObject({
        clientType: 'legal',
        name: 'Sol Nuevo',
        documentNumber: 'J-1',
      });
    });

    it('does not search by document', async () => {
      await insertClient(off.tenant.id, { documentNumber: 'ZZ-99' });
      await insertClient(on.tenant.id, { documentNumber: 'ZZ-99' });
      expect((await off.caller.clients.list({ search: 'ZZ-99' })).items).toEqual([]);
      expect((await on.caller.clients.list({ search: 'ZZ-99' })).items).toHaveLength(1);
    });
  });

  describe('new client of a quote', () => {
    const quote = (newClient: object) =>
      createQuoteSchema.parse({ newClient, isDraft: true, lines: [] });

    it('writes nothing for a legal client without the add-on', async () => {
      await expect(
        off.caller.quotes.create(quote({ name: 'Sol', clientType: 'legal' })),
      ).rejects.toMatchObject(notEnabled);
      expect(await testDb.select().from(quotes)).toEqual([]);
      expect(await testDb.select().from(clients)).toEqual([]);
    });

    it('creates a legal client with the add-on', async () => {
      const created = await on.caller.quotes.create(
        quote({ name: 'Sol C.A.', clientType: 'legal' }),
      );
      expect(await stored(created.clientId)).toMatchObject({
        clientType: 'legal',
        fullName: 'Sol C.A.',
      });
    });

    it('rejects a last name on a legal client', async () => {
      await expect(
        on.caller.quotes.create(quote({ name: 'Sol', clientType: 'legal', lastName: 'x' })),
      ).rejects.toMatchObject(notAllowed);
      expect(await testDb.select().from(clients)).toEqual([]);
    });
  });
});
