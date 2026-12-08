'use client';
import { Button, Result, Skeleton } from 'antd';
import { useTranslation } from 'react-i18next';
import type { BrandingData } from '@/features/branding';
import { useOrganizationBranding } from '../hooks/useOrganizationBranding';

export function BrandingQuery({
  organizationId,
  children,
}: {
  organizationId: string;
  children: (branding: BrandingData) => React.ReactNode;
}) {
  const { t } = useTranslation('console');
  const { data, isPending, isError, refetch, isRefetching } =
    useOrganizationBranding(organizationId);

  if (isError) {
    return (
      <Result
        status="error"
        title={t('branding:loadError')}
        extra={
          <Button type="primary" loading={isRefetching} onClick={() => void refetch()}>
            {t('detail.retry')}
          </Button>
        }
      />
    );
  }
  if (isPending) return <Skeleton active paragraph={{ rows: 6 }} />;
  return children(data);
}
