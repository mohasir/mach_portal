'use client';
import { Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { BrandingQuery } from './BrandingQuery';
import { DocumentForm } from './DocumentForm';

export function DocumentTab({ organizationId }: { organizationId: string }) {
  const { t } = useTranslation('console');

  return (
    <BrandingQuery organizationId={organizationId}>
      {(branding) => (
        <div className="flex flex-col gap-4">
          <Typography.Text type="secondary">{t('branding.document.description')}</Typography.Text>
          <DocumentForm organizationId={organizationId} branding={branding} />
        </div>
      )}
    </BrandingQuery>
  );
}
