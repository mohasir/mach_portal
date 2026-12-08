import { updateBrandingSectionSchema } from '@repo/schemas';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { guardedProcedure, router } from '../../core/trpc/trpc';
import { organizationProfileModule } from './organizationProfile.module';

export const organizationProfileRouter = router({
  get: guardedProcedure({ [RESOURCES.ORGANIZATION_PROFILE]: [ACTIONS.VIEW] }).query(({ ctx }) =>
    organizationProfileModule(ctx).get(),
  ),

  update: guardedProcedure({ [RESOURCES.ORGANIZATION_PROFILE]: [ACTIONS.UPDATE] })
    .input(updateBrandingSectionSchema)
    .mutation(({ ctx, input }) => organizationProfileModule(ctx).update(input)),
});
