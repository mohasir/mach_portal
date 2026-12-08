import type { TenantCtx } from '../../core/trpc/tenantCtx';
import type { TenantRunner } from '../../db';
import { OrganizationLogoUploader } from './organizationProfile.logo';
import { OrganizationProfileRepository } from './organizationProfile.repository';
import { OrganizationProfileService } from './organizationProfile.service';

export function organizationProfileModule(ctx: TenantCtx) {
  return new OrganizationProfileService(new OrganizationProfileRepository(ctx.db, ctx.tenantId));
}

// For the logo upload route, which runs behind guardTenantSession.
export function organizationLogoModule(runInTenant: TenantRunner, tenantId: string) {
  return new OrganizationLogoUploader(
    runInTenant,
    (tx) => new OrganizationProfileRepository(tx, tenantId),
    tenantId,
  );
}
