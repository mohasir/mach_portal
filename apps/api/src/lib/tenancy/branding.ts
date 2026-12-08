import { DEFAULT_BRAND_LOCALE, type UpdateBrandingInput } from '@repo/schemas';
import type { Executor } from '../../db';
import { tenantBranding } from '../../db/schema';
import { tenantEq } from './tenantEq';

export type Branding = UpdateBrandingInput & { logoUrl: string | null; logoKey: string | null };

export type BrandingPatch = Partial<Omit<typeof tenantBranding.$inferInsert, 'tenantId'>>;

const emptyBranding = (): Branding => ({
  logoUrl: null,
  logoKey: null,
  colorPrimary: null,
  colorOnPrimary: null,
  colorTableRowBand: null,
  colorMutedText: null,
  title: null,
  displayName: null,
  email: null,
  phone: null,
  address: null,
  legalName: null,
  taxId: null,
  social: null,
  footerTitle: null,
  footerSubtitle: null,
  footerContact: [],
  locale: DEFAULT_BRAND_LOCALE,
});

// Under the app role the caller must be inside the tenant transaction (the table has RLS).
export async function getBranding(executor: Executor, tenantId: string): Promise<Branding> {
  const [row] = await executor
    .select()
    .from(tenantBranding)
    .where(tenantEq(tenantBranding, tenantId))
    .limit(1);
  if (!row) return emptyBranding();
  const { tenantId: _tenantId, updatedAt: _updatedAt, ...branding } = row;
  return branding;
}

// Under the app role the write only reaches the row of the transaction's tenant.
export async function saveBranding(
  executor: Executor,
  tenantId: string,
  patch: BrandingPatch,
): Promise<void> {
  await executor
    .insert(tenantBranding)
    .values({ ...patch, tenantId })
    .onConflictDoUpdate({
      target: tenantBranding.tenantId,
      set: { ...patch, updatedAt: new Date() },
    });
}

// What clients see: the storage key stays inside the API.
export type BrandingResource = Omit<Branding, 'logoKey'>;

export const brandingResource = ({ logoKey: _logoKey, ...branding }: Branding): BrandingResource =>
  branding;
