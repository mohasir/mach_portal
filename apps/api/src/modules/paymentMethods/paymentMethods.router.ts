import { z } from 'zod';
import {
  createPaymentMethodSchema,
  reorderPaymentMethodsSchema,
  updatePaymentMethodSchema,
} from '@repo/schemas';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { guardedProcedure, guardedProcedureAnyOf, router } from '../../core/trpc/trpc';
import { paymentMethodsModule } from './paymentMethods.module';

const idInput = z.object({ id: z.uuid() });

export const paymentMethodsRouter = router({
  list: guardedProcedure({ [RESOURCES.PAYMENT_METHOD]: [ACTIONS.READ] }).query(({ ctx }) =>
    paymentMethodsModule(ctx).list(),
  ),

  // Payments are registered and filtered by method, and invoices carry one as instructions.
  options: guardedProcedureAnyOf(
    { [RESOURCES.PAYMENT_METHOD]: [ACTIONS.READ] },
    { [RESOURCES.PAYMENT]: [ACTIONS.CREATE] },
    { [RESOURCES.PAYMENT]: [ACTIONS.READ] },
    { [RESOURCES.INVOICE]: [ACTIONS.CREATE] },
  )
    .input(z.object({ includeInactive: z.boolean().optional() }).optional())
    .query(({ ctx, input }) => paymentMethodsModule(ctx).options(input)),

  create: guardedProcedure({ [RESOURCES.PAYMENT_METHOD]: [ACTIONS.CREATE] })
    .input(createPaymentMethodSchema)
    .mutation(({ ctx, input }) => paymentMethodsModule(ctx).create(input)),

  update: guardedProcedure({ [RESOURCES.PAYMENT_METHOD]: [ACTIONS.UPDATE] })
    .input(z.object({ id: z.uuid(), data: updatePaymentMethodSchema }))
    .mutation(({ ctx, input }) => paymentMethodsModule(ctx).update(input.id, input.data)),

  disable: guardedProcedure({ [RESOURCES.PAYMENT_METHOD]: [ACTIONS.DISABLE] })
    .input(idInput)
    .mutation(({ ctx, input }) => paymentMethodsModule(ctx).disable(input.id)),

  enable: guardedProcedure({ [RESOURCES.PAYMENT_METHOD]: [ACTIONS.ENABLE] })
    .input(idInput)
    .mutation(({ ctx, input }) => paymentMethodsModule(ctx).enable(input.id)),

  reorder: guardedProcedure({ [RESOURCES.PAYMENT_METHOD]: [ACTIONS.UPDATE] })
    .input(reorderPaymentMethodsSchema)
    .mutation(({ ctx, input }) => paymentMethodsModule(ctx).reorder(input.ids)),
});
