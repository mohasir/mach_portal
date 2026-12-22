'use client';
import { usePathname, useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { useCatalogVocabulary } from '@/features/tenant/hooks/useCatalogVocabulary';
import { useFeatures } from '@/features/tenant/hooks/useFeatures';
import { useCan } from '@/lib/auth/useCan';
import { IconMap, isNavItemAvailable, NAV_BOTTOM_MENU, type NavItem } from '@/lib/navigation';

export function BottomNav() {
  const { t } = useTranslation('admin');
  const vocabulary = useCatalogVocabulary();
  const can = useCan();
  const { keys } = useFeatures();
  const pathname = usePathname() ?? '';
  const router = useRouter();

  const canCreateQuote = keys.has('quotes') && can({ [RESOURCES.QUOTE]: [ACTIONS.CREATE] });

  const isActive = (href: string) =>
    href === '/admin' ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  const renderTab = (item: NavItem) => {
    if (!isNavItemAvailable(item, (key) => keys.has(key))) return null;
    if (!item.alwaysVisible && item.guard && !can(item.guard)) return null;
    const active = isActive(item.href!);
    const label = t(item.label, vocabulary);
    return (
      <button
        key={item.href}
        type="button"
        onClick={() => router.push(item.href!)}
        aria-label={label}
        aria-current={active ? 'page' : undefined}
        className={`flex h-11 items-center justify-center gap-2 rounded-full ${
          active
            ? 'bg-primary text-on-primary min-w-0 px-4 font-semibold'
            : 'text-muted w-11 shrink-0 bg-white'
        }`}
      >
        <span className="shrink-0">{IconMap[item.icon!]}</span>
        {active && <span className="truncate text-sm">{label}</span>}
      </button>
    );
  };

  return (
    <nav className="flex items-center gap-3 bg-background px-4 pt-2 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
      <div className="bg-surface border-line flex min-w-0 flex-1 items-center justify-between gap-1 rounded-full border p-1.5">
        {[...NAV_BOTTOM_MENU.leftItems, ...NAV_BOTTOM_MENU.rightItems].map(renderTab)}
      </div>

      {canCreateQuote && (
        <button
          type="button"
          onClick={() => router.push('/admin/quotes/new')}
          aria-label={t('nav.newQuote')}
          className="bg-primary text-on-primary flex h-14 w-14 shrink-0 items-center justify-center rounded-full shadow-lg"
        >
          <Plus size={26} />
        </button>
      )}
    </nav>
  );
}
