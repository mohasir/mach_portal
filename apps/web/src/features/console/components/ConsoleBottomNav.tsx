'use client';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { useConsoleNav } from '../hooks/useConsoleNav';

export function ConsoleBottomNav() {
  const { t } = useTranslation('console');
  const router = useRouter();
  const { items, activeHref } = useConsoleNav();

  return (
    <nav
      aria-label={t('nav.label')}
      className="bg-background px-4 pt-2 pb-[max(env(safe-area-inset-bottom),0.75rem)]"
    >
      <div className="bg-surface border-line flex min-w-0 items-center justify-around gap-1 rounded-full border p-1.5">
        {items.map(({ href, icon: Icon, label }) => {
          const active = href === activeHref;
          return (
            <button
              key={href}
              type="button"
              onClick={() => router.push(href)}
              aria-label={label}
              aria-current={active ? 'page' : undefined}
              className={`flex h-11 items-center justify-center gap-2 rounded-full ${
                active
                  ? 'bg-primary text-on-primary min-w-0 px-4 font-semibold'
                  : 'text-muted w-11 shrink-0 bg-white'
              }`}
            >
              <Icon size={20} className="shrink-0" />
              {active && <span className="truncate text-sm">{label}</span>}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
