'use client';
import { Button } from 'antd';
import { PageHeader } from '@/components/shared/PageHeader';
import { useIsDesktop } from '@/lib/hooks/useIsDesktop';
import { SettingsHeaderActions } from './SettingsHeaderSlot';

interface SettingsPageHeaderProps {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  backHref?: string;
}

/** Header of a settings page with an action: hosted by the shell header on desktop, its own on mobile. */
export function SettingsPageHeader({
  title,
  actionLabel,
  onAction,
  backHref = '/admin/settings',
}: SettingsPageHeaderProps) {
  const isDesktop = useIsDesktop();

  if (!isDesktop) {
    return (
      <PageHeader title={title} backHref={backHref} actionLabel={actionLabel} onAction={onAction} />
    );
  }

  if (!actionLabel || !onAction) return null;
  return (
    <SettingsHeaderActions>
      <Button type="primary" onClick={onAction}>
        {actionLabel}
      </Button>
    </SettingsHeaderActions>
  );
}
