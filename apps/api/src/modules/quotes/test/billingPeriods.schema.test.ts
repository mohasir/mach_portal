import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import { BILLING_PERIODS } from '@repo/schemas';
import { invoiceLines, products, quoteLines } from '../../../db/schema';

const checkSql = (table: Parameters<typeof getTableConfig>[0], name: string) => {
  const found = getTableConfig(table).checks.find((c) => c.name === name);
  return found ? JSON.stringify(found.value) : '';
};

describe('billing period columns', () => {
  it('keeps the products check in step with BILLING_PERIODS', () => {
    const sqlText = checkSql(products, 'products_billing_period_check');
    for (const period of BILLING_PERIODS) expect(sqlText).toContain(`'${period}'`);
  });

  it('requires a line period type and start to be set together', () => {
    expect(checkSql(quoteLines, 'quote_lines_period_check')).toContain('period_type');
    expect(checkSql(invoiceLines, 'invoice_lines_period_check')).toContain('period_type');
  });
});
