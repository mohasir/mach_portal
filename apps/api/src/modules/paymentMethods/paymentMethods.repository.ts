import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm';
import type { CreatePaymentMethodInput, UpdatePaymentMethodInput } from '@repo/schemas';
import type { Executor } from '../../db';
import { paymentMethods } from '../../db/schema';
import { tenantEq } from '../../lib/tenancy/tenantEq';
import { publicPaymentMethodColumns } from './paymentMethods.resource';

const editableValues = (data: UpdatePaymentMethodInput) => ({
  name: data.name,
  details: data.details,
  notes: data.notes ?? null,
});

export class PaymentMethodsRepository {
  constructor(
    private db: Executor,
    private tenantId: string,
  ) {}

  findAll() {
    return this.select(tenantEq(paymentMethods, this.tenantId));
  }

  findActive() {
    return this.select(
      and(tenantEq(paymentMethods, this.tenantId), eq(paymentMethods.isActive, true)),
    );
  }

  findById(id: string) {
    return this.select(
      and(eq(paymentMethods.id, id), tenantEq(paymentMethods, this.tenantId)),
    ).then((r) => r[0]);
  }

  // Active or not: the caller decides what an inactive method means for it.
  findByIds(ids: readonly string[]) {
    const uniqueIds = [...new Set(ids)];
    if (uniqueIds.length === 0) return Promise.resolve([]);
    return this.select(
      and(inArray(paymentMethods.id, uniqueIds), tenantEq(paymentMethods, this.tenantId)),
    );
  }

  // Case-insensitive, like the unique index on (tenant_id, lower(name)).
  findByName(name: string, excludeId?: string): Promise<{ id: string } | undefined> {
    return this.db
      .select({ id: paymentMethods.id })
      .from(paymentMethods)
      .where(
        and(
          sql`lower(${paymentMethods.name}) = lower(${name})`,
          tenantEq(paymentMethods, this.tenantId),
          excludeId ? ne(paymentMethods.id, excludeId) : undefined,
        ),
      )
      .limit(1)
      .then((r) => r[0]);
  }

  async create(data: CreatePaymentMethodInput) {
    const [last] = await this.db
      .select({ value: sql<number>`coalesce(max(${paymentMethods.sortOrder}), -1)::int` })
      .from(paymentMethods)
      .where(tenantEq(paymentMethods, this.tenantId));
    const [row] = await this.db
      .insert(paymentMethods)
      .values({
        ...editableValues(data),
        type: data.type,
        sortOrder: (last?.value ?? -1) + 1,
        tenantId: this.tenantId,
      })
      .returning(publicPaymentMethodColumns);
    return row!;
  }

  updateById(id: string, data: UpdatePaymentMethodInput) {
    return this.db
      .update(paymentMethods)
      .set(editableValues(data))
      .where(and(eq(paymentMethods.id, id), tenantEq(paymentMethods, this.tenantId)))
      .returning(publicPaymentMethodColumns)
      .then((r) => r[0]);
  }

  setActive(id: string, isActive: boolean) {
    return this.db
      .update(paymentMethods)
      .set({ isActive })
      .where(and(eq(paymentMethods.id, id), tenantEq(paymentMethods, this.tenantId)))
      .returning(publicPaymentMethodColumns)
      .then((r) => r[0]);
  }

  async setOrder(ids: readonly string[]) {
    await this.db.transaction(async (tx) => {
      for (const [index, id] of ids.entries())
        await tx
          .update(paymentMethods)
          .set({ sortOrder: index })
          .where(and(eq(paymentMethods.id, id), tenantEq(paymentMethods, this.tenantId)));
    });
  }

  private select(where: ReturnType<typeof and>) {
    return this.db
      .select(publicPaymentMethodColumns)
      .from(paymentMethods)
      .where(where)
      .orderBy(asc(paymentMethods.sortOrder), asc(paymentMethods.name));
  }
}
