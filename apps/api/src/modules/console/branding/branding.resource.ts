import type { Branding } from '../../../lib/tenancy/branding';

export type BrandingResource = Omit<Branding, 'logoKey'>;

export const brandingResource = ({ logoKey: _logoKey, ...branding }: Branding): BrandingResource =>
  branding;
