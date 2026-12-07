'use client';
import { Button, Tag } from 'antd';
import { TbPencilFilled, TbRestore, TbTrashFilled } from 'react-icons/tb';
import { useTranslation } from 'react-i18next';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { useActionConfirm } from '@/components/shared/ConfirmDialogs';
import { IconBadge } from '@/components/shared/IconBadge';
import { useCan } from '@/lib/auth/useCan';
import { useOptionMutations } from '../hooks/useOptionMutations';
import { useRetireItem } from '../hooks/useRetireItem';
import { retireLabelKey } from '../helpers';
import { useSortableRow } from '../hooks/useSortableRow';
import { useCatalogSortable } from '../hooks/useCatalogSortable';
import { ReorderControl } from './ReorderControl';
import type { CatalogOption } from '../types';

interface OptionRowProps {
  option: CatalogOption;
  onEdit: (option: CatalogOption) => void;
}

export function OptionRow({ option, onEdit }: OptionRowProps) {
  const { t } = useTranslation('catalog');
  const { t: tc } = useTranslation('common');
  const can = useCan();
  const canEdit = can({ [RESOURCES.PRODUCT]: [ACTIONS.UPDATE] });
  const canDisable = can({ [RESOURCES.PRODUCT]: [ACTIONS.DISABLE] });
  const canEnable = can({ [RESOURCES.PRODUCT]: [ACTIONS.ENABLE] });
  const canDelete = can({ [RESOURCES.PRODUCT_OPTION]: [ACTIONS.DELETE] });
  const { disableOption, enableOption, deleteOption } = useOptionMutations();
  const { retire, choices, holder } = useRetireItem({
    isActive: option.isActive,
    canDisable,
    canDelete,
    disableConfirm: {
      title: t('option.disableConfirm.title'),
      content: t('option.disableConfirm.content'),
    },
    deleteConfirm: {
      title: t('option.deleteConfirm.title'),
      content: t('option.deleteConfirm.content'),
    },
    onDisable: () => disableOption(option.id),
    onDelete: () => deleteOption(option.id),
  });
  const [confirm, confirmContextHolder] = useActionConfirm();
  const sortable = useCatalogSortable();
  const { setNodeRef, style, isDragging, dragHandleProps } = useSortableRow(option.id, sortable);

  const handleEnable = () =>
    confirm({
      title: t('option.enableConfirm.title'),
      content: t('option.enableConfirm.content'),
      onOk: () => enableOption(option.id),
    });

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex items-center gap-2 py-3.5 ${isDragging ? 'opacity-50' : ''}`}
    >
      <ReorderControl dragHandleProps={dragHandleProps} />
      <div className="min-w-0 flex-1">
        <div className={`truncate text-base ${option.isActive ? '' : 'text-muted'}`}>
          {option.name}
        </div>
        {option.description && (
          <div className="text-muted truncate text-xs">{option.description}</div>
        )}
      </div>
      {!option.isActive && <Tag>{t('status.inactive')}</Tag>}
      <div className="flex gap-3">
        {canEdit && (
          <Button
            type="text"
            size="small"
            shape="square"
            icon={
              <IconBadge
                icon={TbPencilFilled}
                shape="square"
                badgeSize="sm"
                size={14}
                rounded="rounded-lg"
                className="bg-primary/20 text-navy"
              />
            }
            onClick={() => onEdit(option)}
            aria-label={tc('edit')}
          />
        )}
        {!option.isActive && canEnable && (
          <Button
            type="text"
            size="small"
            icon={<TbRestore size={16} />}
            onClick={handleEnable}
            aria-label={t('actions.activate')}
          />
        )}
        {retire && (
          <Button
            type="text"
            size="small"
            danger
            shape="square"
            icon={
              <IconBadge
                icon={TbTrashFilled}
                shape="square"
                badgeSize="sm"
                size={14}
                rounded="rounded-lg"
                className="bg-error/20 text-error"
              />
            }
            onClick={retire}
            aria-label={t(retireLabelKey(choices))}
          />
        )}
      </div>

      {confirmContextHolder}
      {holder}
    </div>
  );
}
