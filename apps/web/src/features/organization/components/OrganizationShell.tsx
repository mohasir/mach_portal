'use client';
import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { NotFound } from '@/components/shared/NotFound';
import { PageHeader } from '@/components/shared/PageHeader';
import { SettingsHeaderSlotContext } from '@/features/settings/components/SettingsHeaderSlot';
import { useIsDesktop } from '@/lib/hooks/useIsDesktop';
import { useLayoutStore } from '@/lib/stores/layout.store';
import { ORGANIZATION_ACTION_PAGES } from '../contants';
import { organizationKeyFromPathname } from '../helpers';
import { useOrganizationMenu } from '../hooks/useOrganizationMenu';

/** Frame shared by the organization sections: breadcrumb header on desktop (the menu lives in the sidebar), a plain screen with back on mobile. */
export function OrganizationShell({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation('settings');
  const pathname = usePathname() ?? '';
  const isDesktop = useIsDesktop();
  const menuItems = useOrganizationMenu();
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null);
  const setFillViewport = useLayoutStore((s) => s.setFillViewport);

  const activeKey = organizationKeyFromPathname(pathname);
  const active = menuItems.find((item) => item.key === activeKey);

  useEffect(() => {
    setFillViewport(false);
  }, [setFillViewport]);

  // Sections the role cannot see are hidden from the menu, so a direct link must not open them.
  if (!active) return <NotFound home="/admin/organization" />;

  if (!isDesktop) {
    // The root page draws its own header and lists the other sections.
    if (active.key === 'general' || ORGANIZATION_ACTION_PAGES.includes(active.key)) {
      return <>{children}</>;
    }
    return (
      <div className="px-2 py-4">
        <PageHeader title={active.label} backHref="/admin/organization" />
        {children}
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-1">
            <span className="whitespace-nowrap">{t('organizationSettings.title')}</span>
            <ChevronRight size={20} className="text-muted shrink-0" />
            <span className="text-muted font-sans text-base font-normal whitespace-nowrap">
              {active.label}
            </span>
          </span>
        }
        actions={<div ref={setHeaderSlot} />}
      />
      <SettingsHeaderSlotContext.Provider value={headerSlot}>
        <div>{children}</div>
      </SettingsHeaderSlotContext.Provider>
    </div>
  );
}
