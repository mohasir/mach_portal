'use client';
import { Button } from 'antd';
import Link from 'next/link';
import { TbLayoutSidebar } from 'react-icons/tb';
import { useTranslation } from 'react-i18next';
import { useTenantProfile } from '@/features/tenant';
import { DEFAULT_REDIRECT_HOME } from '@/lib/auth/navigation';
import { OrganizationIdentity } from './OrganizationIdentity';

interface SidebarOrganizationProps {
  collapsed?: boolean;
  onNavigate?: () => void;
  onToggle?: () => void;
}

export function SidebarOrganization({
  collapsed = false,
  onNavigate,
  onToggle,
}: SidebarOrganizationProps) {
  const { t } = useTranslation('admin');
  const { name, logoUrl } = useTenantProfile();

  const toggle = onToggle && (
    <Button
      type="text"
      onClick={onToggle}
      icon={<TbLayoutSidebar size={20} />}
      aria-label={t('topbar.toggleMenu')}
      className="shrink-0"
    />
  );

  return (
    <div
      className={`flex shrink-0 items-center ${
        collapsed ? 'flex-col justify-center gap-1 py-3' : 'h-16 justify-between gap-2 pr-3 pl-5'
      }`}
    >
      <Link
        href={DEFAULT_REDIRECT_HOME}
        onClick={onNavigate}
        className="flex min-w-0 items-center transition-opacity hover:opacity-80"
      >
        {name && <OrganizationIdentity name={name} logoUrl={logoUrl} collapsed={collapsed} />}
      </Link>
      {toggle}
    </div>
  );
}
