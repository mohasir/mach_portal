import { TRPCError } from '@trpc/server';
import {
  paginationMeta,
  QUOTE_STAGE,
  type CreateAndInvoiceInput,
  type CreateInvoiceInput,
  type InvoicesListQuery,
  type UpdateInvoiceSettingsInput,
  type VoidInvoiceInput,
} from '@repo/schemas';
import { AppError, ErrorCodes, type ErrorCode } from '../../lib/errors';
import type { NotificationActor } from '../notifications/notifications.resource';
import type { PaymentsService } from '../payments/payments.service';
import type { QuotesService } from '../quotes/quotes.service';
import type { InvoicesRepository } from './invoices.repository';
import { invoiceDetailResource, invoiceListItemResource } from './invoices.resource';

function notFound(code: ErrorCode) {
  return new TRPCError({ code: 'NOT_FOUND', cause: new AppError(code) });
}
function badRequest(code: ErrorCode) {
  return new TRPCError({ code: 'BAD_REQUEST', cause: new AppError(code) });
}

function forbidden() {
  return new TRPCError({ code: 'FORBIDDEN' });
}

// Who is acting and what each step of `createAndInvoice` may reach.
export type CreateAndInvoiceAccess = {
  userId: string;
  actor: NotificationActor;
  canManagePricing: boolean;
  canCollect: boolean;
  quoteOwnerId?: string;
  invoiceOwnerId?: string;
  paymentOwnerId?: string;
};

export class InvoicesService {
  constructor(
    private repo: InvoicesRepository,
    private clientTaxDataActive: boolean,
    private quotes: QuotesService,
    private payments: PaymentsService,
  ) {}

  // Runs inside the request transaction: any failure rolls back the quote, its event, the invoice,
  // the number it consumed and the payment together.
  async createAndInvoice(input: CreateAndInvoiceInput, access: CreateAndInvoiceAccess) {
    const { settlement } = await this.repo.findSettings();
    // The server settles the collection for `never` and `always`; only `ask` leaves it to the caller.
    const collect = settlement === 'always' || (settlement === 'ask' && input.collect);
    if (collect && !access.canCollect) throw forbidden();

    const method = await this.repo.paymentMethodState(input.paymentMethodId);
    if (method === 'not-found') throw notFound(ErrorCodes.paymentMethod.NOT_FOUND);
    if (method === 'inactive') throw badRequest(ErrorCodes.paymentMethod.INACTIVE);

    const quote = input.quoteId
      ? await this.quotes.update(
          input.quoteId,
          { ...input.data, isDraft: false },
          access.canManagePricing,
          access.quoteOwnerId,
        )
      : await this.quotes.create(
          { ...input.data, isDraft: false },
          access.userId,
          access.canManagePricing,
        );
    await this.quotes.updateStage(quote.id, QUOTE_STAGE.QUOTED, access.userId, access.quoteOwnerId);
    const approved = await this.quotes.approve(
      quote.id,
      access.userId,
      access.actor,
      access.quoteOwnerId,
    );
    const invoice = await this.create(
      { quoteId: quote.id, paymentMethodId: input.paymentMethodId },
      access.userId,
      access.invoiceOwnerId,
    );
    if (collect && approved.total > 0) {
      await this.payments.register(
        quote.id,
        {
          paymentMethodId: input.paymentMethodId,
          amount: approved.total,
          paidAt: input.paidAt ?? new Date().toISOString().slice(0, 10),
        },
        access.userId,
        access.paymentOwnerId,
      );
    }
    return { quoteId: quote.id, invoiceId: invoice.id, number: invoice.number };
  }

  async create(input: CreateInvoiceInput, userId: string, ownerId?: string) {
    const result = await this.repo.emit(input.quoteId, {
      userId,
      ownerId,
      paymentMethodId: input.paymentMethodId,
      includeDocument: this.clientTaxDataActive,
    });
    if (result === 'not-found') throw notFound(ErrorCodes.quote.NOT_FOUND);
    if (result === 'quote-not-approved') throw badRequest(ErrorCodes.invoice.QUOTE_NOT_APPROVED);
    if (result === 'already-invoiced') throw badRequest(ErrorCodes.invoice.ALREADY_INVOICED);
    if (result === 'method-not-found') throw notFound(ErrorCodes.paymentMethod.NOT_FOUND);
    if (result === 'method-inactive') throw badRequest(ErrorCodes.paymentMethod.INACTIVE);
    return result;
  }

  async list(query: InvoicesListQuery, ownerId?: string) {
    const { items, total, paginate, page, pageSize } = await this.repo.findPaginated(
      query,
      ownerId,
    );
    const resource = items.map(invoiceListItemResource);
    if (!paginate) return { items: resource };
    return { items: resource, pagination: paginationMeta(total, page, pageSize) };
  }

  async getById(id: string, ownerId?: string) {
    const found = await this.repo.findById(id, ownerId);
    if (!found) throw notFound(ErrorCodes.invoice.NOT_FOUND);
    return invoiceDetailResource(found.row, found.lines);
  }

  /** The active invoice of a quote, or null when it has none or the caller cannot reach it. */
  async findActiveForQuote(quoteId: string, ownerId?: string) {
    return (await this.repo.findActiveByQuote(quoteId, ownerId)) ?? null;
  }

  settings() {
    return this.repo.findSettings();
  }

  async createOptions() {
    const { settlement } = await this.repo.findSettings();
    return { settlement };
  }

  async updateSettings(input: UpdateInvoiceSettingsInput) {
    const result = await this.repo.updateSettings(input);
    if (result === 'not-found') throw notFound(ErrorCodes.config.NOT_FOUND);
    return { ok: true };
  }

  async void(input: VoidInvoiceInput, userId: string, ownerId?: string) {
    const result = await this.repo.void(input.id, input.reason, userId, ownerId);
    if (result === 'not-found') throw notFound(ErrorCodes.invoice.NOT_FOUND);
    if (result === 'already-voided') throw badRequest(ErrorCodes.invoice.ALREADY_VOIDED);
    return { ok: true };
  }
}
