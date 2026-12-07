import { randomUUID } from 'node:crypto';
import { TRPCError } from '@trpc/server';
import type { ConsoleUpdateBrandingInput } from '@repo/schemas';
import type { Database } from '../../../db';
import { tenantLocation } from '../../../db/schema';
import { tenantEq } from '../../../lib/tenancy/tenantEq';
import { recordPlatformAudit } from '../../../core/trpc/platformAudit';
import { runInBackground } from '../../../lib/background';
import { AppError, ErrorCodes } from '../../../lib/errors';
import { LogoTooLargeError, processLogo } from '../../../lib/images/processLogo';
import { InvalidImageError } from '../../../lib/images/processImage';
import { getStorageProvider } from '../../../lib/storage';
import { getBranding, saveBranding } from '../../../lib/tenancy/branding';
import { OrganizationsRepository } from '../organizations/organizations.repository';
import { brandingResource, type BrandingResource } from './branding.resource';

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
    input: Buffer,
    actor: { userId: string },
  ): Promise<BrandingResource> {
    const org = await this.requireUploadTarget(organizationId);
    const png = await processLogo(input).catch((error: unknown) => {
      if (error instanceof InvalidImageError) {
        throw new AppError(ErrorCodes.branding.INVALID_LOGO);
      }
      if (error instanceof LogoTooLargeError) {
        throw new AppError(ErrorCodes.branding.LOGO_TOO_LARGE);
      }
      throw error;
    });
    // A new key per upload: the PDF service caches logos by URL.
    const key = `tenant/${org.id}/brand/${randomUUID()}.png`;
    const { url } = await getStorageProvider().upload({ key, body: png, contentType: 'image/png' });
    try {
      return await this.replaceLogo(org.id, { logoUrl: url, logoKey: key }, actor);
    } catch (error) {
      deleteInBackground(key);
      throw error;
    }
  }

  async removeLogo(organizationId: string, actor: { userId: string }): Promise<BrandingResource> {
    const org = await this.requireUploadTarget(organizationId);
    return this.replaceLogo(org.id, { logoUrl: null, logoKey: null }, actor);
  }

  private async replaceLogo(
    tenantId: string,
    logo: { logoUrl: string; logoKey: string } | { logoUrl: null; logoKey: null },
    actor: { userId: string },
  ): Promise<BrandingResource> {
    const { previousKey, branding } = await this.db.transaction(async (tx) => {
      const previous = await getBranding(tx, tenantId);
      await saveBranding(tx, tenantId, logo);
      await recordPlatformAudit(tx, {
        userId: actor.userId,
        action: logo.logoKey ? 'branding.logo.set' : 'branding.logo.remove',
        tenantId,
        payload: { logoKey: logo.logoKey ?? previous.logoKey },
      });
      return { previousKey: previous.logoKey, branding: await getBranding(tx, tenantId) };
    });
    if (previousKey) deleteInBackground(previousKey);
    return brandingResource(branding);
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

const deleteInBackground = (key: string) =>
  runInBackground('storage delete failed', () => getStorageProvider().delete(key));
