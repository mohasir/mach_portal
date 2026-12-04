import { db } from '../index';
import { insertAppSettings, type AppSettingsValues } from '../../lib/tenancy/baseData';
import type { Executor } from '../index';

export type SeedAppSettings = AppSettingsValues;

export async function seedConfig(
  tenantId: string,
  x: Executor = db,
  overrides: SeedAppSettings = {},
) {
  console.log('⚙️  Seeding configuración...');

  const values = await insertAppSettings(tenantId, x, overrides);
  console.log(
    values
      ? `  ✅ app_settings ${JSON.stringify(values)}`
      : '  ⏭️  app_settings ya existe, salteando',
  );
}
