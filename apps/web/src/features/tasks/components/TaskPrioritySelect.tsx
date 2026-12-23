'use client';
import { Dropdown, Tag } from 'antd';
import { Flag } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { TASK_PRIORITIES, type TaskPriority } from '@repo/schemas';
import { PRIORITY_TAG_COLOR } from '../constants';

interface TaskPrioritySelectProps {
  value?: TaskPriority;
  onChange?: (priority: TaskPriority) => void;
  disabled?: boolean;
}

export function TaskPrioritySelect({ value, onChange, disabled }: TaskPrioritySelectProps) {
  const { t } = useTranslation('tasks');

  const pill = (priority: TaskPriority) => (
    <Tag
      className="m-0 flex h-7 items-center gap-1 rounded-[4px] px-2 text-sm max-sm:text-base"
      color={PRIORITY_TAG_COLOR[priority]}
      icon={<Flag size={14} />}
    >
      {t(`priority.${priority}`)}
    </Tag>
  );

  return (
    <Dropdown
      trigger={['click']}
      disabled={disabled}
      menu={{
        selectedKeys: value ? [value] : [],
        items: TASK_PRIORITIES.map((p) => ({ key: p, label: pill(p) })),
        onClick: ({ key }) => onChange?.(key as TaskPriority),
      }}
    >
      <button
        type="button"
        disabled={disabled}
        className="flex w-fit enabled:cursor-pointer disabled:cursor-default"
      >
        {value && pill(value)}
      </button>
    </Dropdown>
  );
}
