'use client';
import type { ReactNode } from 'react';
import { Grid, Typography } from 'antd';
import { CircleX } from 'lucide-react';
import { OverlayScrollbarsComponent } from 'overlayscrollbars-react';
import { useTranslation } from 'react-i18next';
import { WrapperCard } from '@/components/shared/WrapperCard';

interface TaskModalShellProps {
  /** Pinned above the scrolling main content. */
  header?: ReactNode;
  main: ReactNode;
  aside: ReactNode;
  asideTitle?: string;
  /** Shown after `main` on desktop and after `aside` on mobile. */
  extra?: ReactNode;
}

function Scroll({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <OverlayScrollbarsComponent
      className={className}
      options={{
        overflow: { x: 'hidden' },
        scrollbars: { autoHide: 'leave', theme: 'os-theme-dark' },
      }}
      defer
    >
      {children}
    </OverlayScrollbarsComponent>
  );
}

/** Two-panel body shared by the create and detail modals; stacks on mobile. */
export function TaskModalShell({ header, main, aside, asideTitle, extra }: TaskModalShellProps) {
  const { md } = Grid.useBreakpoint();

  if (!md) {
    return (
      <Scroll className="h-[80dvh]">
        {header && <div className="sticky top-0 z-10 bg-gray-100 px-5 pt-14 pb-2">{header}</div>}
        <div className={`bg-gray-100 px-5 ${header ? 'pb-5' : 'py-5'}`}>{main}</div>
        <div className="bg-gray-100 px-5 pb-5">
          <WrapperCard
            variant="outlined"
            title={asideTitle}
            classNames={{ body: 'flex flex-col p-4' }}
          >
            {aside}
          </WrapperCard>
        </div>
        {extra && <div className="bg-gray-100 px-5 pb-5">{extra}</div>}
      </Scroll>
    );
  }

  return (
    <div className="flex h-[80dvh]">
      <div className="flex min-w-0 flex-1 flex-col bg-gray-100">
        {header && <div className="shrink-0 px-7 pt-7 pb-2">{header}</div>}
        <Scroll className="min-h-0 flex-1">
          <div className={`flex flex-col gap-4 px-7 ${header ? 'pb-7' : 'py-7'}`}>
            {main}
            {extra}
          </div>
        </Scroll>
      </div>
      <Scroll className="w-80 shrink-0 border-l border-line bg-surface">
        <div className="flex min-h-full flex-col p-7">
          {asideTitle && (
            <>
              <Typography.Text type="secondary" className="text-xs font-medium">
                {asideTitle}
              </Typography.Text>
              <div className="-mx-7 my-3 h-px bg-line" />
            </>
          )}
          {aside}
        </div>
      </Scroll>
    </div>
  );
}

interface AttributeRowProps {
  label: string;
  children: ReactNode;
  /** Shows a clear button at the end of the row while the attribute has a value. */
  onClear?: () => void;
}

export function AttributeRow({ label, children, onClear }: AttributeRowProps) {
  const { t } = useTranslation('tasks');

  return (
    <div className="group/row -mx-3 flex min-h-11 items-center gap-2 rounded-lg px-3 hover:bg-black/5">
      <span className="w-24 shrink-0 text-sm text-muted">{label}</span>
      <div className="min-w-0 flex-1">{children}</div>
      {onClear && (
        <button
          type="button"
          aria-label={t('form.clear')}
          className="cursor-pointer text-muted opacity-0 group-hover/row:opacity-100 hover:text-foreground focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
          onClick={onClear}
        >
          <CircleX size={18} />
        </button>
      )}
    </div>
  );
}
