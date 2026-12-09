'use client';
import { ProfileInfoCard } from './ProfileInfoCard';
import { AuthenticationCard } from './AuthenticationCard';

export function ProfileSettingsForm() {
  return (
    <div className="flex flex-col gap-6">
      <ProfileInfoCard />
      <AuthenticationCard />
    </div>
  );
}
