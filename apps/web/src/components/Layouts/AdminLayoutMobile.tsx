'use client';
import { Layout } from 'antd';
import { BottomNav } from '@/components/shared/BottomNav';
import { MobileTopbar } from '@/components/shared/Topbar';
import { useHideBottomNav } from '@/lib/navigation';
import { useLayoutStore } from '@/lib/stores/layout.store';

export function AdminLayoutMobile({ children }: { children: React.ReactNode }) {
  const fillViewport = useLayoutStore((s) => s.fillViewport);
  const hideBottomNav = useHideBottomNav();

  return (
    <Layout className={`h-full overflow-hidden bg-background`}>
      <Layout.Header className="relative z-10 shadow-xs flex h-auto min-h-16 items-center pb-2 pt-[calc(env(safe-area-inset-top)+0.5rem)] px-4 leading-normal bg-background">
        <MobileTopbar />
      </Layout.Header>

      <Layout.Content
        className={`flex-1 px-4 pt-4 ${fillViewport ? 'overflow-hidden pb-0' : 'overflow-y-auto pb-6'}`}
      >
        <div className={fillViewport ? 'flex h-full min-h-0 flex-col' : undefined}>{children}</div>
      </Layout.Content>

      {!hideBottomNav && <BottomNav />}
    </Layout>
  );
}
