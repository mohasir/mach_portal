'use client';
import Link from 'next/link';
import { useTenantProfile } from '@/features/tenant';
import { DEFAULT_REDIRECT_HOME } from '@/lib/auth/navigation';
import { OrganizationIdentity } from './OrganizationIdentity';

interface SidebarOrganizationProps {
  collapsed?: boolean;
  onNavigate?: () => void;
}

export function SidebarOrganization({ collapsed = false, onNavigate }: SidebarOrganizationProps) {
  const { name, logoUrl } = useTenantProfile();

  return (
    <Link
      href={DEFAULT_REDIRECT_HOME}
      onClick={onNavigate}
      className={`flex h-16 shrink-0 items-center transition-opacity hover:opacity-80 ${
        collapsed ? 'justify-center' : 'px-5'
      }`}
    >
      {name && <OrganizationIdentity name={name} logoUrl={logoUrl} collapsed={collapsed} />}
    </Link>
  );
}
