'use client';
import { Layout } from 'antd';
import { OverlayScrollbarsComponent } from 'overlayscrollbars-react';
import { useIsDesktop } from '@/lib/hooks/useIsDesktop';
import { ConsoleBottomNav } from './ConsoleBottomNav';
import { ConsoleMobileTopbar } from './ConsoleMobileTopbar';
import { ConsoleSidebar } from './ConsoleSidebar';
import { ConsoleTopbar } from './ConsoleTopbar';

export function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const isDesktop = useIsDesktop();

  if (!isDesktop) {
    return (
      <Layout className="h-full overflow-hidden bg-background">
        <Layout.Header className="relative z-10 flex h-auto min-h-16 items-center bg-background px-4 pt-[calc(env(safe-area-inset-top)+0.5rem)] pb-2 leading-normal shadow-xs">
          <ConsoleMobileTopbar />
        </Layout.Header>
        <Layout.Content className="flex-1 overflow-y-auto px-4 pt-4 pb-6">
          {children}
        </Layout.Content>
        <ConsoleBottomNav />
      </Layout>
    );
  }

  return (
    <Layout hasSider className="h-full overflow-hidden bg-background">
      <ConsoleSidebar />
      <Layout className="h-full overflow-hidden bg-background">
        <Layout.Header className="border-line flex h-16 items-center border-b px-8">
          <ConsoleTopbar />
        </Layout.Header>
        <Layout.Content className="min-h-0 flex-1 overflow-hidden">
          <OverlayScrollbarsComponent
            className="h-full"
            options={{
              overflow: { x: 'hidden' },
              scrollbars: { autoHide: 'leave', theme: 'os-theme-dark' },
            }}
            defer
          >
            <div className="px-8 py-8">{children}</div>
          </OverlayScrollbarsComponent>
        </Layout.Content>
      </Layout>
    </Layout>
  );
}
