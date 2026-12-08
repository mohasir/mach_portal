'use client';
import { Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { DocumentForm } from '@/features/branding';
import { useConsoleBrandingAdapter } from '../hooks/useConsoleBrandingAdapter';
import { BrandingQuery } from './BrandingQuery';

export function DocumentTab({ organizationId }: { organizationId: string }) {
  const { t } = useTranslation('branding');
  const adapter = useConsoleBrandingAdapter(organizationId);

  return (
    <BrandingQuery organizationId={organizationId}>
      {(branding) => (
        <div className="flex flex-col gap-4">
          <Typography.Text type="secondary">{t('document.description')}</Typography.Text>
          <DocumentForm branding={branding} adapter={adapter} />
        </div>
      )}
    </BrandingQuery>
  );
}
