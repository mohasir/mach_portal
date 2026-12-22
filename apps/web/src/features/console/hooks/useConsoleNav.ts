import { Building2, LayoutDashboard } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { CONSOLE_ROUTE } from '@/lib/auth/navigation';

const ORGANIZATIONS_ROUTE = `${CONSOLE_ROUTE}/organizations`;

export function useConsoleNav() {
  const { t } = useTranslation('console');
  const pathname = usePathname() ?? '';

  const items = [
    { href: CONSOLE_ROUTE, icon: LayoutDashboard, label: t('nav.home') },
    { href: ORGANIZATIONS_ROUTE, icon: Building2, label: t('nav.organizations') },
  ];
  const activeHref = pathname.startsWith(ORGANIZATIONS_ROUTE) ? ORGANIZATIONS_ROUTE : CONSOLE_ROUTE;

  return { items, activeHref };
}
