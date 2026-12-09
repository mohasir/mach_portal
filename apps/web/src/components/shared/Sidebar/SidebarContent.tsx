'use client';
import { usePathname } from 'next/navigation';
import { OverlayScrollbarsComponent } from 'overlayscrollbars-react';
import { usesOrganizationSidebar } from '@/features/organization';
import { usesSettingsSidebar } from '@/features/settings';
import { SidebarOrganization } from './SidebarOrganization';
import { OrganizationSidebarNav } from './OrganizationSidebarNav';
import { SettingsSidebarNav } from './SettingsSidebarNav';
import { SidebarNav } from './SidebarNav';

interface SidebarContentProps {
  collapsed?: boolean;
  onNavigate?: () => void;
  onToggle?: () => void;
}

export function SidebarContent({ collapsed = false, onNavigate, onToggle }: SidebarContentProps) {
  const pathname = usePathname() ?? '';
  const inSettings = usesSettingsSidebar(pathname);
  const inOrganization = usesOrganizationSidebar(pathname);

  return (
    <div className="bg-surface flex h-full flex-col">
      <SidebarOrganization collapsed={collapsed} onNavigate={onNavigate} onToggle={onToggle} />

      <OverlayScrollbarsComponent
        className="min-h-0 flex-1 px-4 py-2"
        options={{
          overflow: { x: 'hidden' },
          scrollbars: { autoHide: 'leave', theme: 'os-theme-dark' },
        }}
        defer
      >
        {inOrganization ? (
          <OrganizationSidebarNav collapsed={collapsed} onNavigate={onNavigate} />
        ) : inSettings ? (
          <SettingsSidebarNav collapsed={collapsed} onNavigate={onNavigate} />
        ) : (
          <SidebarNav collapsed={collapsed} onNavigate={onNavigate} />
        )}
      </OverlayScrollbarsComponent>
    </div>
  );
}
