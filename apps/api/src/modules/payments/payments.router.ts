import { z } from 'zod';
import {
  paymentsIncomeQuerySchema,
  paymentsListQuerySchema,
  registerPaymentSchema,
  removePaymentAttachmentSchema,
  removePaymentSchema,
} from '@repo/schemas';
import { RESOURCES, ACTIONS, type ScopedAction } from '@repo/guards';
import { router, guardedProcedure } from '../../core/trpc/trpc';
import type { ResolvedAccess } from '../../lib/rbac/access';
import { ownerIdFor } from '../../lib/rbac/ownerScope';
import { paymentsModule } from './payments.module';
import { quotePaymentOwnerId } from './payments.scope';

type AccessCtx = { user: { id: string }; access: ResolvedAccess };

// A payment belongs to whoever owns its quote (created by or assigned to them).
function ownerScope(ctx: AccessCtx, action: ScopedAction<typeof RESOURCES.PAYMENT>) {
  return ownerIdFor(ctx.access, ctx.user.id, [RESOURCES.PAYMENT, action]);
}

function quoteScope(ctx: AccessCtx, action: ScopedAction<typeof RESOURCES.PAYMENT>) {
  return quotePaymentOwnerId(ctx.access, ctx.user.id, action);
}

export const paymentsRouter = router({
  forQuote: guardedProcedure({ [RESOURCES.PAYMENT]: [ACTIONS.READ] })
    .input(z.object({ quoteId: z.uuid() }))
    .query(({ ctx, input }) =>
      paymentsModule(ctx).forQuote(input.quoteId, quoteScope(ctx, ACTIONS.READ)),
    ),

  register: guardedProcedure({ [RESOURCES.PAYMENT]: [ACTIONS.CREATE] })
    .input(z.object({ quoteId: z.uuid(), data: registerPaymentSchema }))
    .mutation(({ ctx, input }) =>
      paymentsModule(ctx).register(
        input.quoteId,
        input.data,
        ctx.user.id,
        quoteScope(ctx, ACTIONS.CREATE),
      ),
    ),

  remove: guardedProcedure({ [RESOURCES.PAYMENT]: [ACTIONS.DELETE] })
    .input(removePaymentSchema)
    .mutation(({ ctx, input }) =>
      paymentsModule(ctx).remove(input, ctx.user.id, quoteScope(ctx, ACTIONS.DELETE)),
    ),

  removeAttachment: guardedProcedure({ [RESOURCES.PAYMENT]: [ACTIONS.DELETE] })
    .input(removePaymentAttachmentSchema)
    .mutation(({ ctx, input }) =>
      paymentsModule(ctx).removeAttachment(input, quoteScope(ctx, ACTIONS.DELETE)),
    ),

  list: guardedProcedure({ [RESOURCES.PAYMENT]: [ACTIONS.READ] })
    .input(paymentsListQuerySchema)
    .query(({ ctx, input }) => paymentsModule(ctx).list(input, ownerScope(ctx, ACTIONS.READ))),

  income: guardedProcedure({ [RESOURCES.PAYMENT]: [ACTIONS.READ] })
    .input(paymentsIncomeQuerySchema)
    .query(({ ctx, input }) => paymentsModule(ctx).income(input, ownerScope(ctx, ACTIONS.READ))),
});
