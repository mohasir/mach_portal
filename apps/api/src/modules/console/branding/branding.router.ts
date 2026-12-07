import { consoleOrganizationIdSchema, consoleUpdateBrandingInputSchema } from '@repo/schemas';
import { platformProcedure, router } from '../../../core/trpc/trpc';
import { consoleModule } from '../console.module';

export const consoleBrandingRouter = router({
  get: platformProcedure
    .input(consoleOrganizationIdSchema)
    .query(({ ctx, input }) => consoleModule(ctx).branding.get(input)),
  operatingCountry: platformProcedure
    .input(consoleOrganizationIdSchema)
    .query(({ ctx, input }) => consoleModule(ctx).branding.operatingCountry(input)),
  update: platformProcedure
    .input(consoleUpdateBrandingInputSchema)
    .mutation(({ ctx, input }) =>
      consoleModule(ctx).branding.update(input, { userId: ctx.platformUser.id }),
    ),
});
