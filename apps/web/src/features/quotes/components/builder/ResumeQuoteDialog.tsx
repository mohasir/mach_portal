'use client';
import { Button } from 'antd';
import { useTranslation } from 'react-i18next';
import { WrapperDialog } from '@/components/shared/WrapperDialog';

interface ResumeQuoteDialogProps {
  open: boolean;
  onContinue: () => void;
  onStartNew: () => void;
}

export function ResumeQuoteDialog({ open, onContinue, onStartNew }: ResumeQuoteDialogProps) {
  const { t } = useTranslation('quotes');

  return (
    <WrapperDialog open={open} onClose={onContinue} title={t('builder.resume.title')}>
      <div className="flex flex-col gap-5 px-4 pb-4">
        <p className="text-muted m-0 text-base">{t('builder.resume.content')}</p>
        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          <Button type="primary" block onClick={onContinue}>
            {t('builder.resume.continue')}
          </Button>
          <Button block onClick={onStartNew}>
            {t('builder.resume.startNew')}
          </Button>
        </div>
      </div>
    </WrapperDialog>
  );
}
