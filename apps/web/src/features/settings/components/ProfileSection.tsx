'use client';
import { useIsDesktop } from '@/lib/hooks/useIsDesktop';
import { ProfileEditFormMobile } from './ProfileEditFormMobile';
import { ProfileSettingsForm } from './ProfileSettingsForm';

export function ProfileSection() {
  return useIsDesktop() ? <ProfileSettingsForm /> : <ProfileEditFormMobile />;
}
