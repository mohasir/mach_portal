import { and, eq } from 'drizzle-orm';
import type { Executor } from '../../db';
import { appSettings, clients, organization } from '../../db/schema';
import { getBranding, type Branding } from '../../lib/tenancy/branding';
import { tenantEq } from '../../lib/tenancy/tenantEq';

const DEFAULT_CURRENCY = 'USD';

export type QuotePdfContext = {
  tenantId: string;
  organizationName: string;
  currency: string;
  branding: Branding;
  // Without the module, a stored event date, type or time is not printed.
  eventsActive: boolean;
  client: {
    name: string;
    address: string | null;
    phone: string | null;
    email: string | null;
    documentNumber: string | null;
  };
};

export class QuotePdfContextRepository {
  constructor(
    private db: Executor,
    private tenantId: string,
    private includeDocument = false,
    private eventsActive = false,
  ) {}

  async load(clientId: string): Promise<QuotePdfContext> {
    // organization is a global identity table: its id is the tenant.
    const [org] = await this.db
      .select({ name: organization.name })
      .from(organization)
      .where(eq(organization.id, this.tenantId))
      .limit(1);
    const [settings] = await this.db
      .select({ currency: appSettings.currency })
      .from(appSettings)
      .where(tenantEq(appSettings, this.tenantId))
      .limit(1);
    const [client] = await this.db
      .select({
        name: clients.fullName,
        address: clients.address,
        phone: clients.phone,
        email: clients.email,
        documentNumber: clients.documentNumber,
      })
      .from(clients)
      .where(and(eq(clients.id, clientId), tenantEq(clients, this.tenantId)))
      .limit(1);
    return {
      client: { ...client!, documentNumber: this.includeDocument ? client!.documentNumber : null },
      tenantId: this.tenantId,
      eventsActive: this.eventsActive,
      organizationName: org!.name,
      currency: settings?.currency ?? DEFAULT_CURRENCY,
      branding: await getBranding(this.db, this.tenantId),
    };
  }
}
