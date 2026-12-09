import type { ReactNode } from 'react';
import { Button } from 'antd';

interface AuthMethodRowProps {
  icon: ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  actionDisabled?: boolean;
}

export function AuthMethodRow({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  actionDisabled,
}: AuthMethodRowProps) {
  return (
    <div className="flex items-center gap-3 py-3">
      <span className="flex size-6 shrink-0 items-center justify-center text-muted">{icon}</span>
      <div className="min-w-0 flex-1">
        <div className="font-medium text-navy">{title}</div>
        <div className="text-sm text-muted">{description}</div>
      </div>
      {actionLabel && (
        <Button
          color="default"
          variant="filled"
          className="shrink-0"
          onClick={onAction}
          disabled={actionDisabled}
        >
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
