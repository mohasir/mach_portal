'use client';
import { Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { BrandingPanel, LegalForm } from '@/features/branding';
import { useConsoleBrandingAdapter } from '../hooks/useConsoleBrandingAdapter';
import { useOperatingCountry } from '../hooks/useOperatingCountry';
import { BrandingQuery } from './BrandingQuery';

export function BrandingTab({
  organizationId,
  organizationName,
}: {
  organizationId: string;
  organizationName: string;
}) {
  const { t } = useTranslation('branding');
  const adapter = useConsoleBrandingAdapter(organizationId);
  const operatingCountry = useOperatingCountry(organizationId);

  return (
    <BrandingQuery organizationId={organizationId}>
      {(branding) => (
        <div className="flex flex-col gap-4">
          <Typography.Text type="secondary">{t('description')}</Typography.Text>
          <BrandingPanel branding={branding} adapter={adapter} namePlaceholder={organizationName} />
          <LegalForm branding={branding} adapter={adapter} defaultCountry={operatingCountry} />
        </div>
      )}
    </BrandingQuery>
  );
}
