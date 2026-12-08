import { TRPCError } from '@trpc/server';
import type { ConsoleUpdateBrandingInput } from '@repo/schemas';
import type { Database } from '../../../db';
import { tenantLocation } from '../../../db/schema';
import { tenantEq } from '../../../lib/tenancy/tenantEq';
import { recordPlatformAudit } from '../../../core/trpc/platformAudit';
import { AppError, ErrorCodes } from '../../../lib/errors';
import {
  brandingResource,
  getBranding,
  saveBranding,
  type BrandingResource,
} from '../../../lib/tenancy/branding';
import { swapBrandLogo } from '../../../lib/tenancy/brandingLogo';
import { OrganizationsRepository } from '../organizations/organizations.repository';

export class ConsoleBrandingService {
  constructor(
    private organizations: OrganizationsRepository,
    private db: Database,
  ) {}

  async get({ organizationId }: { organizationId: string }): Promise<BrandingResource> {
    const org = await this.requireOrganization(organizationId);
    return brandingResource(await getBranding(this.db, org.id));
  }

  // Phone fields of the console start at the country the organization operates in.
  async operatingCountry({ organizationId }: { organizationId: string }) {
    const org = await this.requireOrganization(organizationId);
    const [location] = await this.db
      .select({ country: tenantLocation.country })
      .from(tenantLocation)
      .where(tenantEq(tenantLocation, org.id))
      .limit(1);
    return { country: location?.country ?? null };
  }

  async update(
    { organizationId, ...fields }: ConsoleUpdateBrandingInput,
    actor: { userId: string },
  ): Promise<BrandingResource> {
    const org = await this.requireOrganization(organizationId);
    return this.db.transaction(async (tx) => {
      await saveBranding(tx, org.id, fields);
      await recordPlatformAudit(tx, {
        userId: actor.userId,
        action: 'branding.set',
        tenantId: org.id,
        payload: fields,
      });
      return brandingResource(await getBranding(tx, org.id));
    });
  }

  async setLogo(
    organizationId: string,
    image: Buffer,
    actor: { userId: string },
  ): Promise<BrandingResource> {
    const org = await this.requireUploadTarget(organizationId);
    return this.replaceLogo(org.id, image, actor);
  }

  async removeLogo(organizationId: string, actor: { userId: string }): Promise<BrandingResource> {
    const org = await this.requireUploadTarget(organizationId);
    return this.replaceLogo(org.id, null, actor);
  }

  private replaceLogo(
    tenantId: string,
    image: Buffer | null,
    actor: { userId: string },
  ): Promise<BrandingResource> {
    return swapBrandLogo(tenantId, image, (logo) =>
      this.db.transaction(async (tx) => {
        const previous = await getBranding(tx, tenantId);
        await saveBranding(tx, tenantId, logo);
        await recordPlatformAudit(tx, {
          userId: actor.userId,
          action: logo.logoKey ? 'branding.logo.set' : 'branding.logo.remove',
          tenantId,
          payload: { logoKey: logo.logoKey ?? previous.logoKey },
        });
        return {
          previousKey: previous.logoKey,
          result: brandingResource(await getBranding(tx, tenantId)),
        };
      }),
    );
  }

  // The logo routes are plain Express, which only maps AppError.
  private async requireUploadTarget(id: string) {
    const org = await this.organizations.findById(id);
    if (!org) throw new AppError(ErrorCodes.tenant.NOT_FOUND, undefined, 404);
    return org;
  }

  private async requireOrganization(id: string) {
    const org = await this.organizations.findById(id);
    if (!org) {
      throw new TRPCError({ code: 'NOT_FOUND', cause: new AppError(ErrorCodes.tenant.NOT_FOUND) });
    }
    return org;
  }
}
