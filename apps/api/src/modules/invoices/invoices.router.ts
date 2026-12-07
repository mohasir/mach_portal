import { z } from 'zod';
import {
  createAndInvoiceSchema,
  createInvoiceSchema,
  invoicesListQuerySchema,
  updateInvoiceSettingsSchema,
  voidInvoiceSchema,
} from '@repo/schemas';
import { ACTIONS, RESOURCES, can, type ScopedAction } from '@repo/guards';
import { router, guardedProcedure, guardedShortTxProcedure } from '../../core/trpc/trpc';
import type { ResolvedAccess } from '../../lib/rbac/access';
import { ownerIdFor } from '../../lib/rbac/ownerScope';
import { quotePaymentOwnerId } from '../payments/payments.scope';
import { invoicesModule, invoicesPdfModule } from './invoices.module';
import { invoiceOwnerId } from './invoices.scope';

type AccessCtx = { user: { id: string }; access: ResolvedAccess };

function invoiceScope(ctx: AccessCtx, action: ScopedAction<typeof RESOURCES.INVOICE>) {
  return invoiceOwnerId(ctx.access, ctx.user.id, action);
}

function quoteUpdateScope(ctx: AccessCtx) {
  return ownerIdFor(ctx.access, ctx.user.id, [RESOURCES.QUOTE, ACTIONS.UPDATE]);
}

export const invoicesRouter = router({
  list: guardedProcedure({ [RESOURCES.INVOICE]: [ACTIONS.READ] })
    .input(invoicesListQuerySchema)
    .query(({ ctx, input }) => invoicesModule(ctx).list(input, invoiceScope(ctx, ACTIONS.READ))),

  getById: guardedProcedure({ [RESOURCES.INVOICE]: [ACTIONS.READ] })
    .input(z.object({ id: z.uuid() }))
    .query(({ ctx, input }) =>
      invoicesModule(ctx).getById(input.id, invoiceScope(ctx, ACTIONS.READ)),
    ),

  // What a user who can invoice needs to know before creating and invoicing.
  createOptions: guardedProcedure({ [RESOURCES.INVOICE]: [ACTIONS.CREATE] }).query(({ ctx }) =>
    invoicesModule(ctx).createOptions(),
  ),

  settings: guardedProcedure({ [RESOURCES.INVOICE_SETTINGS]: [ACTIONS.VIEW] }).query(({ ctx }) =>
    invoicesModule(ctx).settings(),
  ),

  updateSettings: guardedProcedure({ [RESOURCES.INVOICE_SETTINGS]: [ACTIONS.UPDATE] })
    .input(updateInvoiceSettingsSchema)
    .mutation(({ ctx, input }) => invoicesModule(ctx).updateSettings(input)),

  create: guardedProcedure({ [RESOURCES.INVOICE]: [ACTIONS.CREATE] })
    .input(createInvoiceSchema)
    .mutation(({ ctx, input }) =>
      invoicesModule(ctx).create(input, ctx.user.id, invoiceScope(ctx, ACTIONS.CREATE)),
    ),

  // Collecting requires payment.create on top of the guard; it is checked once the organization's
  // setting decides whether the call collects at all.
  createAndInvoice: guardedProcedure({
    [RESOURCES.QUOTE]: [ACTIONS.CREATE, ACTIONS.UPDATE],
    [RESOURCES.INVOICE]: [ACTIONS.CREATE],
  })
    .input(createAndInvoiceSchema)
    .mutation(({ ctx, input }) =>
      invoicesModule(ctx).createAndInvoice(input, {
        userId: ctx.user.id,
        actor: { name: ctx.user.name, image: ctx.user.image ?? null },
        canManagePricing: can(ctx.access, { [RESOURCES.QUOTE]: [ACTIONS.MANAGE_LINE_PRICING] }),
        canCollect: can(ctx.access, { [RESOURCES.PAYMENT]: [ACTIONS.CREATE] }),
        quoteOwnerId: quoteUpdateScope(ctx),
        invoiceOwnerId: invoiceScope(ctx, ACTIONS.CREATE),
        paymentOwnerId: quotePaymentOwnerId(ctx.access, ctx.user.id, ACTIONS.CREATE),
      }),
    ),

  // Short transactions: no connection is held while the external PDF service works.
  generatePdf: guardedShortTxProcedure({ [RESOURCES.INVOICE]: [ACTIONS.READ] })
    .input(z.object({ id: z.uuid() }))
    .mutation(({ ctx, input }) =>
      invoicesPdfModule(ctx).generate(input.id, invoiceScope(ctx, ACTIONS.READ)),
    ),

  // Same operation as `generatePdf`, gated by invoice.regenerate_pdf: forces a new PDF even when
  // one is stored, so a branding or notes change reaches an invoice that already has a file.
  // It returns what reading returns, so it never reaches further than invoice.read does.
  regeneratePdf: guardedShortTxProcedure({
    [RESOURCES.INVOICE]: [ACTIONS.READ, ACTIONS.REGENERATE_PDF],
  })
    .input(z.object({ id: z.uuid() }))
    .mutation(({ ctx, input }) =>
      invoicesPdfModule(ctx).generate(
        input.id,
        invoiceScope(ctx, ACTIONS.REGENERATE_PDF) ?? invoiceScope(ctx, ACTIONS.READ),
        { force: true },
      ),
    ),

  void: guardedProcedure({ [RESOURCES.INVOICE]: [ACTIONS.VOID] })
    .input(voidInvoiceSchema)
    .mutation(({ ctx, input }) =>
      invoicesModule(ctx).void(input, ctx.user.id, invoiceScope(ctx, ACTIONS.VOID)),
    ),
});
