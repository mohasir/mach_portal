import type { UpdateBrandingSectionInput } from '@repo/schemas';
import { brandingResource } from '../../lib/tenancy/branding';
import type { OrganizationProfileRepository } from './organizationProfile.repository';

export class OrganizationProfileService {
  constructor(private repository: OrganizationProfileRepository) {}

  async get() {
    return {
      branding: brandingResource(await this.repository.branding()),
      // Phone fields start at the country the organization operates in.
      operatingCountry: await this.repository.operatingCountry(),
    };
  }

  async update(input: UpdateBrandingSectionInput) {
    await this.repository.save(input);
    return brandingResource(await this.repository.branding());
  }
}
