'use client';
import { Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { BrandingForm } from './BrandingForm';
import { BrandingLogoField } from './BrandingLogoField';
import { BrandingQuery } from './BrandingQuery';

export function BrandingTab({
  organizationId,
  organizationName,
}: {
  organizationId: string;
  organizationName: string;
}) {
  const { t } = useTranslation('console');

  return (
    <BrandingQuery organizationId={organizationId}>
      {(branding) => (
        <div className="flex flex-col gap-4">
          <Typography.Text type="secondary">{t('branding.description')}</Typography.Text>
          <BrandingLogoField organizationId={organizationId} logoUrl={branding.logoUrl} />
          <BrandingForm
            organizationId={organizationId}
            organizationName={organizationName}
            branding={branding}
          />
        </div>
      )}
    </BrandingQuery>
  );
}
