import type { UpdateBrandingSectionInput } from '@repo/schemas';
import type { Executor } from '../../db';
import { tenantLocation } from '../../db/schema';
import { getBranding, saveBranding, type BrandingPatch } from '../../lib/tenancy/branding';
import { tenantEq } from '../../lib/tenancy/tenantEq';

export class OrganizationProfileRepository {
  constructor(
    private db: Executor,
    private tenantId: string,
  ) {}

  branding() {
    return getBranding(this.db, this.tenantId);
  }

  save(patch: UpdateBrandingSectionInput | BrandingPatch) {
    return saveBranding(this.db, this.tenantId, patch);
  }

  async operatingCountry(): Promise<string | null> {
    const [location] = await this.db
      .select({ country: tenantLocation.country })
      .from(tenantLocation)
      .where(tenantEq(tenantLocation, this.tenantId))
      .limit(1);
    return location?.country ?? null;
  }
}
