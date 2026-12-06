'use client';
import { useRouter } from 'next/navigation';
import { Tag } from 'antd';
import { FileText } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** The number of a quote's active invoice, linking to it. */
export function InvoiceTag({ id, number }: { id: string; number: string }) {
  const { t } = useTranslation('invoices');
  const router = useRouter();

  return (
    <Tag
      color="blue"
      className="m-0 inline-flex cursor-pointer items-center gap-1"
      onClick={() => router.push(`/admin/invoices/${id}`)}
    >
      <FileText size={12} className="shrink-0" />
      {t('tag.label', { number })}
    </Tag>
  );
}
