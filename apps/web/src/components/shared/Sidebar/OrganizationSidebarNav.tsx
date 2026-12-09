'use client';
import { usePathname, useRouter } from 'next/navigation';
import {
  ORGANIZATION_PAGES,
  ORGANIZATION_SECTION_ICONS,
  organizationKeyFromPathname,
  useOrganizationMenu,
} from '@/features/organization';
import { DEFAULT_REDIRECT_HOME } from '@/lib/auth/navigation';
import { SectionSidebarNav } from './SectionSidebarNav';

interface OrganizationSidebarNavProps {
  collapsed?: boolean;
  onNavigate?: () => void;
}

export function OrganizationSidebarNav({
  collapsed = false,
  onNavigate,
}: OrganizationSidebarNavProps) {
  const router = useRouter();
  const pathname = usePathname() ?? '';
  const sections = useOrganizationMenu().map((item) => ({
    ...item,
    icon: ORGANIZATION_SECTION_ICONS[item.key],
  }));

  const goTo = (to: string) => {
    router.push(to);
    onNavigate?.();
  };

  return (
    <SectionSidebarNav
      sections={sections}
      activeKey={organizationKeyFromPathname(pathname)}
      collapsed={collapsed}
      onSelect={(key) => goTo(ORGANIZATION_PAGES[key as keyof typeof ORGANIZATION_PAGES])}
      onBack={() => goTo(DEFAULT_REDIRECT_HOME)}
    />
  );
}
