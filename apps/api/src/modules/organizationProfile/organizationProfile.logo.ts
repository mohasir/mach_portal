import type { TenantRunner, Tx } from '../../db';
import { brandingResource } from '../../lib/tenancy/branding';
import { swapBrandLogo } from '../../lib/tenancy/brandingLogo';
import type { OrganizationProfileRepository } from './organizationProfile.repository';

export class OrganizationLogoUploader {
  constructor(
    private runInTenant: TenantRunner,
    private repositoryFor: (tx: Tx) => OrganizationProfileRepository,
    private tenantId: string,
  ) {}

  set(image: Buffer) {
    return this.swap(image);
  }

  remove() {
    return this.swap(null);
  }

  private swap(image: Buffer | null) {
    return swapBrandLogo(this.tenantId, image, (logo) =>
      this.runInTenant(async (tx) => {
        const repository = this.repositoryFor(tx);
        const { logoKey: previousKey } = await repository.branding();
        await repository.save(logo);
        return { previousKey, result: brandingResource(await repository.branding()) };
      }),
    );
  }
}
