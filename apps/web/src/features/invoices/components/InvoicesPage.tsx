'use client';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/shared/PageHeader';
import { InvoicesTable } from './InvoicesTable';

export function InvoicesPage() {
  const { t } = useTranslation('invoices');
  return (
    <div>
      <PageHeader backHref="/admin/options" title={t('title')} />
      <InvoicesTable />
    </div>
  );
}
