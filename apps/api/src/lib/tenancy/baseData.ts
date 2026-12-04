import { NEUTRAL_UNIT_CODE, SYSTEM_UNITS, type SystemUnit } from '@repo/schemas';
import type { Executor } from '../../db';
import { appSettings, unitsOfMeasure } from '../../db/schema';

export type AppSettingsValues = Partial<Omit<typeof appSettings.$inferInsert, 'tenantId'>>;

export const DEFAULT_APP_SETTINGS: AppSettingsValues = {
  depositRate: 0.5,
  quoteValidityMonths: 3,
  quoteSeqStart: 1,
  currency: 'USD',
  catalogSortable: false,
  defaultTaxRate: 0,
};

/** Returns the written values, or null when the tenant already had settings. */
export async function insertAppSettings(
  tenantId: string,
  x: Executor,
  overrides: AppSettingsValues = {},
): Promise<AppSettingsValues | null> {
  const values = { ...DEFAULT_APP_SETTINGS, ...overrides };
  const inserted = await x
    .insert(appSettings)
    .values({ ...values, tenantId })
    .onConflictDoNothing({ target: appSettings.tenantId })
    .returning({ tenantId: appSettings.tenantId });
  return inserted.length > 0 ? values : null;
}

/** Existing codes are left as the organization edited them. Returns how many were added. */
export async function insertSystemUnits(
  tenantId: string,
  x: Executor,
  units: readonly SystemUnit[] = SYSTEM_UNITS,
): Promise<number> {
  const inserted = await x
    .insert(unitsOfMeasure)
    .values(
      units.map((unit) => ({
        name: unit.name,
        pluralName: unit.pluralName,
        code: unit.code,
        dimension: unit.dimension,
        factor: unit.factor,
        isBase: unit.isBase,
        isSystem: true,
        sortOrder: SYSTEM_UNITS.indexOf(unit),
        tenantId,
      })),
    )
    .onConflictDoNothing({ target: [unitsOfMeasure.tenantId, unitsOfMeasure.code] })
    .returning({ id: unitsOfMeasure.id });
  return inserted.length;
}

// What a tenant needs to work from its first request: its settings (config.get and quote
// numbering read them) and the unit every product falls back to. Everything else starts empty.
export async function provisionTenantBaseData(tenantId: string, x: Executor): Promise<void> {
  await insertAppSettings(tenantId, x);
  await insertSystemUnits(
    tenantId,
    x,
    SYSTEM_UNITS.filter((unit) => unit.code === NEUTRAL_UNIT_CODE),
  );
}
