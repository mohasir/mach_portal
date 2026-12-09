'use client';
import { Button, Result, Skeleton, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { BrandingPanel, DocumentForm, LegalForm, type BrandingAdapter } from '@/features/branding';
import { useActiveTenant } from '@/features/tenant';
import { useCan } from '@/lib/auth/useCan';
import {
  useOrganizationBrandingAdapter,
  useOrganizationProfile,
} from '../hooks/useOrganizationProfile';
import type { OrganizationProfile } from '../types';

interface SectionProps {
  profile: OrganizationProfile;
  organizationName: string;
  organizationSlug: string;
  adapter: BrandingAdapter;
  readOnly: boolean;
}

function OrganizationProfileQuery({
  children,
}: {
  children: (props: SectionProps) => React.ReactNode;
}) {
  const { t } = useTranslation(['settings', 'branding']);
  const can = useCan();
  const tenant = useActiveTenant().data;
  const adapter = useOrganizationBrandingAdapter();
  const { data, isError, refetch, isRefetching } = useOrganizationProfile(tenant?.id);

  if (!can({ [RESOURCES.ORGANIZATION_PROFILE]: [ACTIONS.VIEW] })) return null;
  if (isError) {
    return (
      <Result
        status="error"
        title={t('branding:loadError')}
        extra={
          <Button type="primary" loading={isRefetching} onClick={() => void refetch()}>
            {t('settings:organizationProfile.retry')}
          </Button>
        }
      />
    );
  }
  if (!tenant || !data) return <Skeleton active paragraph={{ rows: 6 }} />;

  return (
    // Forms keep their initial values, so another organization needs new ones.
    <div key={tenant.id}>
      {children({
        profile: data,
        organizationName: tenant.name,
        organizationSlug: tenant.slug,
        adapter,
        readOnly: !can({ [RESOURCES.ORGANIZATION_PROFILE]: [ACTIONS.UPDATE] }),
      })}
    </div>
  );
}

export function OrganizationBrandingSection() {
  const { t } = useTranslation('branding');

  return (
    <OrganizationProfileQuery>
      {({ profile, organizationName, organizationSlug, adapter, readOnly }) => (
        <div className="flex flex-col gap-4">
          <Typography.Text type="secondary">{t('description')}</Typography.Text>
          <BrandingPanel
            branding={profile.branding}
            adapter={adapter}
            namePlaceholder={organizationName}
            identifier={organizationSlug}
            readOnly={readOnly}
          />
        </div>
      )}
    </OrganizationProfileQuery>
  );
}

export function OrganizationLegalSection() {
  const { t } = useTranslation('branding');

  return (
    <OrganizationProfileQuery>
      {({ profile, adapter, readOnly }) => (
        <div className="flex flex-col gap-4">
          <Typography.Text type="secondary">{t('legal.description')}</Typography.Text>
          <LegalForm
            branding={profile.branding}
            adapter={adapter}
            defaultCountry={profile.operatingCountry}
            readOnly={readOnly}
          />
        </div>
      )}
    </OrganizationProfileQuery>
  );
}

export function OrganizationDocumentSection() {
  const { t } = useTranslation('branding');

  return (
    <OrganizationProfileQuery>
      {({ profile, adapter, readOnly }) => (
        <div className="flex flex-col gap-4">
          <Typography.Text type="secondary">{t('document.description')}</Typography.Text>
          <DocumentForm branding={profile.branding} adapter={adapter} readOnly={readOnly} />
        </div>
      )}
    </OrganizationProfileQuery>
  );
}
