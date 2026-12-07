import { eq } from 'drizzle-orm';
import type { Executor } from '../../db';
import { appSettings, organization } from '../../db/schema';
import { getBranding, type Branding } from '../../lib/tenancy/branding';
import { tenantEq } from '../../lib/tenancy/tenantEq';

const DEFAULT_CURRENCY = 'USD';

export type InvoicePdfContext = {
  tenantId: string;
  organizationName: string;
  currency: string;
  branding: Branding;
  notes: string | null;
  signature: { url: string; name: string | null; title: string | null } | null;
};

// What the invoice PDF takes from the organization as it is when the file is generated: the
// invoice itself carries the frozen part.
export class InvoicePdfContextRepository {
  constructor(
    private db: Executor,
    private tenantId: string,
  ) {}

  async load(): Promise<InvoicePdfContext> {
    // organization is a global identity table: its id is the tenant.
    const [org] = await this.db
      .select({ name: organization.name })
      .from(organization)
      .where(eq(organization.id, this.tenantId))
      .limit(1);
    const [settings] = await this.db
      .select({
        currency: appSettings.currency,
        notes: appSettings.invoiceNotes,
        signatureUrl: appSettings.invoiceSignatureUrl,
        signatureName: appSettings.invoiceSignatureName,
        signatureTitle: appSettings.invoiceSignatureTitle,
      })
      .from(appSettings)
      .where(tenantEq(appSettings, this.tenantId))
      .limit(1);
    return {
      tenantId: this.tenantId,
      organizationName: org!.name,
      currency: settings?.currency ?? DEFAULT_CURRENCY,
      notes: settings?.notes ?? null,
      signature: settings?.signatureUrl
        ? {
            url: settings.signatureUrl,
            name: settings.signatureName,
            title: settings.signatureTitle,
          }
        : null,
      branding: await getBranding(this.db, this.tenantId),
    };
  }
}
