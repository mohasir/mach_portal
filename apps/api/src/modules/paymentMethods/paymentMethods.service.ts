import { TRPCError } from '@trpc/server';
import type { CreatePaymentMethodInput, UpdatePaymentMethodInput } from '@repo/schemas';
import { AppError, ErrorCodes, isPgError, PG_UNIQUE_VIOLATION } from '../../lib/errors';
import { PaymentMethodsRepository } from './paymentMethods.repository';
import { paymentMethodCollectionResource, paymentMethodResource } from './paymentMethods.resource';

const notFound = () =>
  new TRPCError({ code: 'NOT_FOUND', cause: new AppError(ErrorCodes.paymentMethod.NOT_FOUND) });
const nameTaken = () =>
  new TRPCError({ code: 'CONFLICT', cause: new AppError(ErrorCodes.paymentMethod.NAME_TAKEN) });
const badRequest = (code: 'TYPE_IMMUTABLE' | 'INVALID_ORDER') =>
  new TRPCError({ code: 'BAD_REQUEST', cause: new AppError(ErrorCodes.paymentMethod[code]) });

// A concurrent request can take the name between the lookup and the write; the unique index then
// rejects it.
const rethrowNameTaken = (error: unknown): never => {
  if (isPgError(error, PG_UNIQUE_VIOLATION, 'payment_methods_tenant_name')) throw nameTaken();
  throw error;
};

export class PaymentMethodsService {
  constructor(private repo: PaymentMethodsRepository) {}

  async list() {
    return paymentMethodCollectionResource(await this.repo.findAll());
  }

  async options({ includeInactive = false }: { includeInactive?: boolean } = {}) {
    const rows = await (includeInactive ? this.repo.findAll() : this.repo.findActive());
    return paymentMethodCollectionResource(rows);
  }

  async create(input: CreatePaymentMethodInput) {
    if (await this.repo.findByName(input.name)) throw nameTaken();
    return paymentMethodResource(await this.repo.create(input).catch(rethrowNameTaken));
  }

  async update(id: string, input: UpdatePaymentMethodInput) {
    const current = await this.repo.findById(id);
    if (!current) throw notFound();
    if (current.type !== input.type) throw badRequest('TYPE_IMMUTABLE');
    if (await this.repo.findByName(input.name, id)) throw nameTaken();
    const updated = await this.repo.updateById(id, input).catch(rethrowNameTaken);
    if (!updated) throw notFound();
    return paymentMethodResource(updated);
  }

  async disable(id: string) {
    return this.setActive(id, false);
  }

  async enable(id: string) {
    return this.setActive(id, true);
  }

  // The order is that of the whole catalog, so a partial list would leave positions repeated.
  async reorder(ids: string[]) {
    const known = new Set((await this.repo.findAll()).map((method) => method.id));
    const requested = new Set(ids);
    const complete =
      ids.length === known.size && requested.size === ids.length && ids.every((id) => known.has(id));
    if (!complete) throw badRequest('INVALID_ORDER');
    await this.repo.setOrder(ids);
  }

  private async setActive(id: string, isActive: boolean) {
    const updated = await this.repo.setActive(id, isActive);
    if (!updated) throw notFound();
    return paymentMethodResource(updated);
  }
}
