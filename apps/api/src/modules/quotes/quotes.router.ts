import { z } from 'zod';
import {
  assignQuoteSchema,
  checkQuoteAvailabilitySchema,
  createQuoteSchema,
  quotesBoardQuerySchema,
  quotesListQuerySchema,
  resolveQuoteRateDriftSchema,
  updateQuoteSchema,
  updateQuoteStageSchema,
} from '@repo/schemas';
import { RESOURCES, ACTIONS, hasPermission, resolveResourceScope } from '@repo/guards';
import { router, guardedProcedure } from '../../core/trpc/trpc';
import { db } from '../../db';
import { ConfigRepository } from '../config/config.repository';
import { NotificationsRepository } from '../notifications/notifications.repository';
import { ProductsRepository } from '../products/products.repository';
import { TemplatesRepository } from '../templates/templates.repository';
import { QuotesRepository } from './quotes.repository';
import { tasksService } from '../tasks/tasks.container';
import { QuotesService } from './quotes.service';

const service = new QuotesService(
  new QuotesRepository(db),
  new ConfigRepository(db),
  new ProductsRepository(db),
  new TemplatesRepository(db),
  new NotificationsRepository(db),
  tasksService,
);

const read = guardedProcedure({ [RESOURCES.QUOTE]: [ACTIONS.READ] });
const update = guardedProcedure({ [RESOURCES.QUOTE]: [ACTIONS.UPDATE] });

// scope 'own' (resolveResourceScope) → solo ve/edita las cotizaciones que creó o
// tiene asignadas (quotes.repository.ts ownerFilter); scope 'all' → sin restricción.
function ownerScope(ctx: { user: { id: string; role?: string | null } }) {
  return resolveResourceScope(ctx.user.role, RESOURCES.QUOTE) === 'own' ? ctx.user.id : undefined;
}

// Puede fijar un numPersons/subtotal de línea que no venga de una tarifa del catálogo
// (solo admin/superadmin — ver rolesPermissions.matrix.ts QUOTE_FULL).
function canManagePricing(ctx: { user: { role?: string | null } }) {
  return hasPermission(ctx.user.role, { [RESOURCES.QUOTE]: [ACTIONS.MANAGE_LINE_PRICING] });
}

// Archived quotes are superadmin-only (QUOTE/VIEW_ARCHIVED): without it, asking for them is a
// no-op instead of an error, since the flag comes from a per-user view preference.
function canViewArchived(ctx: { user: { role?: string | null } }) {
  return hasPermission(ctx.user.role, { [RESOURCES.QUOTE]: [ACTIONS.VIEW_ARCHIVED] });
}

function archivedScope<T extends { includeArchived?: boolean; archived?: boolean }>(
  input: T,
  ctx: { user: { role?: string | null } },
): T {
  if (canViewArchived(ctx)) return input;
  return { ...input, includeArchived: false, archived: undefined };
}

export const quotesRouter = router({
  list: read
    .input(quotesListQuerySchema)
    .query(({ input, ctx }) => service.list(archivedScope(input, ctx), ownerScope(ctx))),
  getById: read
    .input(z.object({ id: z.uuid() }))
    .query(({ input, ctx }) => service.getById(input.id, ownerScope(ctx), canViewArchived(ctx))),
  // Deliberately NOT ownerScope'd — advisory heads-up that should surface everyone's
  // bookings for that date/time, not just the caller's own.
  checkAvailability: read
    .input(checkQuoteAvailabilitySchema)
    .query(({ input }) => service.checkAvailability(input)),
  generatePdf: read
    .input(z.object({ id: z.uuid() }))
    .mutation(({ input, ctx }) => service.generatePdf(input.id, ownerScope(ctx))),
  // Same operation as `generatePdf`, gated to a stricter permission — forces a new PDF
  // even when the current one isn't stale (superadmin only, see rolesPermissions.matrix.ts).
  regeneratePdf: guardedProcedure({ [RESOURCES.QUOTE]: [ACTIONS.REGENERATE_PDF] })
    .input(z.object({ id: z.uuid() }))
    .mutation(({ input, ctx }) => service.generatePdf(input.id, ownerScope(ctx))),
  board: guardedProcedure({ [RESOURCES.PIPELINE]: [ACTIONS.READ] })
    .input(quotesBoardQuerySchema)
    .query(({ input, ctx }) => service.board(archivedScope(input, ctx), ownerScope(ctx))),

  create: guardedProcedure({ [RESOURCES.QUOTE]: [ACTIONS.CREATE] })
    .input(createQuoteSchema)
    .mutation(({ input, ctx }) => service.create(input, ctx.user.id, canManagePricing(ctx))),
  update: update
    .input(z.object({ id: z.uuid(), data: updateQuoteSchema }))
    .mutation(({ input, ctx }) =>
      service.update(input.id, input.data, canManagePricing(ctx), ownerScope(ctx)),
    ),
  // Gated to QUOTE.UPDATE: only someone who can reprice the quote is asked about new config rates.
  rateDrift: update
    .input(z.object({ id: z.uuid() }))
    .query(({ input, ctx }) => service.rateDrift(input.id, ownerScope(ctx))),
  resolveRateDrift: update
    .input(resolveQuoteRateDriftSchema)
    .mutation(({ input, ctx }) =>
      service.resolveRateDrift(input.id, input.accept, ownerScope(ctx)),
    ),
  updateStage: update
    .input(updateQuoteStageSchema)
    .mutation(({ input, ctx }) =>
      service.updateStage(input.id, input.stageId, ctx.user.id, ownerScope(ctx)),
    ),
  approve: update
    .input(z.object({ id: z.uuid() }))
    .mutation(({ input, ctx }) =>
      service.approve(
        input.id,
        ctx.user.id,
        { name: ctx.user.name, image: ctx.user.image ?? null },
        ownerScope(ctx),
      ),
    ),
  cancel: update
    .input(z.object({ id: z.uuid() }))
    .mutation(({ input, ctx }) =>
      service.cancel(
        input.id,
        ctx.user.id,
        { name: ctx.user.name, image: ctx.user.image ?? null },
        ownerScope(ctx),
      ),
    ),
  canArchive: guardedProcedure({ [RESOURCES.QUOTE]: [ACTIONS.DELETE] })
    .input(z.object({ id: z.uuid() }))
    .query(({ input, ctx }) => service.canArchive(input.id, ownerScope(ctx))),
  archive: guardedProcedure({ [RESOURCES.QUOTE]: [ACTIONS.DELETE] })
    .input(z.object({ id: z.uuid() }))
    .mutation(({ input, ctx }) => service.archive(input.id, ctx.user.id, ownerScope(ctx))),

  assign: guardedProcedure({ [RESOURCES.QUOTE]: [ACTIONS.MANAGE_ASSIGNMENT] })
    .input(assignQuoteSchema)
    .mutation(({ input, ctx }) => service.assign(input.id, input.assignedToId, ctx.user.id)),
});
