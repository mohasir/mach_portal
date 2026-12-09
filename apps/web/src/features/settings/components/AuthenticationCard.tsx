'use client';
import { useState } from 'react';
import { Button, Tag } from 'antd';
import { Fingerprint, KeyRound, Lock, Smartphone, TriangleAlert } from 'lucide-react';
import { FcGoogle } from 'react-icons/fc';
import { useTranslation } from 'react-i18next';
import { WrapperCard } from '@/components/shared/WrapperCard';
import { AuthMethodRow } from './AuthMethodRow';
import { ChangePasswordModal } from './forms/ChangePasswordModal';

export function AuthenticationCard() {
  const { t } = useTranslation('settings');
  const [passwordOpen, setPasswordOpen] = useState(false);
  const add = t('profile.authentication.add');

  return (
    <div className="flex flex-col gap-6">
      <WrapperCard
        title={t('profile.authentication.signIn.title')}
        caption={t('profile.authentication.signIn.caption')}
      >
        <AuthMethodRow
          icon={<Lock size={20} />}
          title={t('profile.authentication.password.title')}
          description={t('profile.authentication.password.configured')}
          actionLabel={t('profile.authentication.manage')}
          onAction={() => setPasswordOpen(true)}
        />
        <AuthMethodRow
          icon={<Fingerprint size={20} />}
          title={t('profile.authentication.passkeys.title')}
          description={t('profile.authentication.passkeys.none')}
          actionLabel={add}
          actionDisabled
        />
        <AuthMethodRow
          icon={<FcGoogle size={20} />}
          title="Google"
          description={t('profile.authentication.google.connect')}
          actionLabel={add}
          actionDisabled
        />
      </WrapperCard>

      <WrapperCard
        title={
          <span className="flex flex-wrap items-center gap-2">
            {t('profile.authentication.twoFactor.title')}
            <Tag
              color="warning"
              icon={<TriangleAlert size={12} />}
              className="m-0 inline-flex items-center gap-1"
            >
              {t('profile.authentication.twoFactor.notEnabled')}
            </Tag>
          </span>
        }
        caption={t('profile.authentication.twoFactor.caption')}
        extra={
          <Button type="primary" disabled>
            {t('profile.authentication.twoFactor.enable')}
          </Button>
        }
      >
        <AuthMethodRow
          icon={<Smartphone size={20} />}
          title={t('profile.authentication.totp.title')}
          description={t('profile.authentication.totp.none')}
          actionLabel={add}
          actionDisabled
        />
        <AuthMethodRow
          icon={<KeyRound size={20} />}
          title={t('profile.authentication.recovery.title')}
          description={t('profile.authentication.recovery.description')}
          actionLabel={t('profile.authentication.recovery.regenerate')}
          actionDisabled
        />
        <AuthMethodRow
          icon={<Fingerprint size={20} />}
          title={t('profile.authentication.passkeys.title')}
          description={t('profile.authentication.twoFactor.passkeysNote')}
        />
      </WrapperCard>

      <ChangePasswordModal open={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </div>
  );
}
