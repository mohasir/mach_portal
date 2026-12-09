'use client';
import { useTranslation } from 'react-i18next';
import { AuthenticationCard } from './AuthenticationCard';
import { ProfileNameForm } from './forms/ProfileNameForm';
import { WrapperCard } from '@/components/shared/WrapperCard';

export function ProfileEditFormMobile() {
  const { t } = useTranslation('settings');

  return (
    <div className="flex flex-col gap-6">
      <WrapperCard title={t('profile.title')}>
        <ProfileNameForm />
      </WrapperCard>

      <AuthenticationCard />
    </div>
  );
}
