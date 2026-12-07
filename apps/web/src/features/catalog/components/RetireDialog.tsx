'use client';
import { Button } from 'antd';
import { EyeOff, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { WrapperDialog } from '@/components/shared/WrapperDialog';

interface RetireDialogProps {
  open: boolean;
  onClose: () => void;
  onDisable: () => void;
  onDelete: () => void;
}

export function RetireDialog({ open, onClose, onDisable, onDelete }: RetireDialogProps) {
  const { t } = useTranslation('catalog');

  return (
    <WrapperDialog open={open} onClose={onClose} title={t('retire.title')}>
      <div className="flex flex-col gap-3 p-4 pb-8">
        <Button block size="large" type="primary" icon={<EyeOff size={16} />} onClick={onDisable}>
          {t('actions.deactivate')}
        </Button>
        <Button
          block
          size="large"
          color="danger"
          variant="solid"
          icon={<Trash2 size={16} />}
          onClick={onDelete}
        >
          {t('actions.delete')}
        </Button>
      </div>
    </WrapperDialog>
  );
}
