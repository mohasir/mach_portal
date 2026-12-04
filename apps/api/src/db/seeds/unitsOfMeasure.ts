import { SYSTEM_UNITS } from '@repo/schemas';
import { db } from '../index';
import { insertSystemUnits } from '../../lib/tenancy/baseData';
import type { Executor } from '../index';

export async function seedUnitsOfMeasure(tenantId: string, x: Executor = db): Promise<void> {
  console.log('📏 Seeding unidades de medida...');

  const inserted = await insertSystemUnits(tenantId, x);

  console.log(`  ✅ ${inserted} nuevas, ${SYSTEM_UNITS.length - inserted} ya existían`);
}
