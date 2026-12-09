'use client';
import { useEffect, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { NotFound } from '@/components/shared/NotFound';
import { PageHeader } from '@/components/shared/PageHeader';
import { useIsDesktop } from '@/lib/hooks/useIsDesktop';
import { useLayoutStore } from '@/lib/stores/layout.store';
import { SETTINGS_ACTION_PAGES } from '../contants';
import { settingsKeyFromPathname } from '../helpers';
import { useSettingsMenu } from '../hooks/useSettingsMenu';
import { SettingsHeaderSlotContext } from './SettingsHeaderSlot';

/** Frame shared by the settings sections: breadcrumb header on desktop (the menu lives in the sidebar), a plain screen with back on mobile. */
export function SettingsShell({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation('settings');
  const pathname = usePathname() ?? '';
  const isDesktop = useIsDesktop();
  const menuItems = useSettingsMenu();
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null);
  const setFillViewport = useLayoutStore((s) => s.setFillViewport);

  const activeKey = settingsKeyFromPathname(pathname);
  const active = menuItems.find((item) => item.key === activeKey);
  const isAbout = activeKey === 'about';

  // The "about" section pins its copyright block to the bottom of the screen
  // (see AboutSettingsForm) instead of following normal document flow.
  useEffect(() => {
    setFillViewport(isAbout);
    return () => setFillViewport(false);
  }, [isAbout, setFillViewport]);

  // Sections the role cannot see are hidden from the menu, so a direct link must not open them.
  if (!active) return <NotFound home="/admin/settings" />;

  const hasAction = SETTINGS_ACTION_PAGES.includes(active.key);
  const fill = isAbout ? 'flex min-h-0 flex-1 flex-col' : '';

  if (!isDesktop) {
    if (hasAction) return <>{children}</>;
    return (
      <div className={`px-2 py-4 ${fill}`}>
        <PageHeader title={active.label} backHref="/admin/settings" />
        {children}
      </div>
    );
  }

  return (
    <div className={fill || undefined}>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-1">
            <span className="whitespace-nowrap">{t('title')}</span>
            <ChevronRight size={20} className="text-muted shrink-0" />
            <span className="text-muted font-sans text-base font-normal whitespace-nowrap">
              {active.label}
            </span>
          </span>
        }
        actions={<div ref={setHeaderSlot} />}
      />

      <SettingsHeaderSlotContext.Provider value={headerSlot}>
        <div className={isAbout ? 'flex min-h-0 flex-1 flex-col' : undefined}>{children}</div>
      </SettingsHeaderSlotContext.Provider>
    </div>
  );
}
