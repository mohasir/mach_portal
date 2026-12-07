'use client';
import { useState } from 'react';
import { App, Button, Card, Descriptions, Divider, Tooltip, Typography } from 'antd';
import { AlertCircle, CalendarDays, Download, RefreshCw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import type { QuoteStageId } from '@repo/schemas';
import type { Product } from '@/features/catalog';
import { AddressLines } from '@/components/shared/AddressLines';
import { WrapperAlert } from '@/components/shared/WrapperAlert';
import { WrapperCard } from '@/components/shared/WrapperCard';
import { IconTag } from '@/components/shared/IconTag';
import { QuoteNumberHeader } from '@/components/shared/QuoteNumberHeader';
import { ShareButton } from '@/components/shared/ShareButton';
import { useActionConfirm } from '@/components/shared/ConfirmDialogs/useActionConfirm';
import { ACTIONS, RESOURCES } from '@repo/guards';
import {
  GenerateInvoiceSheet,
  InvoiceTag,
  canGenerateInvoice,
  useGenerateInvoice,
} from '@/features/invoices';
import { useFeature } from '@/lib/auth/useFeature';
import { useCan, useCanRegeneratePdf } from '@/lib/auth/useCan';
import { useDateFormatter } from '@/lib/hooks/useDateFormatter';
import { useIsDesktop } from '@/lib/hooks/useIsDesktop';
import { copyToClipboard } from '@/lib/utils/clipboard';
import { taxSummaryRows } from '../../builderTotals';
import { isQuotePastDue, withPdfCacheBuster } from '../../helpers';
import { useRegenerateQuotePdf } from '../../hooks/useQuotes';
import type { QuoteDetail } from '../../types';
import { QuoteStageTagDropdown } from '../QuoteStageTagDropdown';
import { QuoteSummary } from '../QuoteSummary';
import { QuoteClientCard } from './QuoteClientCard';
import { QuoteLinesCard } from './QuoteLinesCard';
import { IconBadge } from '@/components/shared/IconBadge';

interface QuoteDetailCardProps {
  detail: QuoteDetail;
  catalog: Product[];
  onGeneratePdf?: () => void;
  isGeneratingPdf?: boolean;
  showPdfAction?: boolean;
}

export function QuoteDetailCard({
  detail,
  catalog,
  onGeneratePdf,
  isGeneratingPdf,
  showPdfAction,
}: QuoteDetailCardProps) {
  const { t } = useTranslation('quotes');
  const { t: tInvoices } = useTranslation('invoices');
  const { message } = App.useApp();
  const router = useRouter();
  const { date, dateTime, time } = useDateFormatter();
  const isDesktop = useIsDesktop();
  const hasPdf = Boolean(detail.pdfUrl);
  const canRegeneratePdf = useCanRegeneratePdf();
  const { regeneratePdf, isPending: isRegeneratingPdf } = useRegenerateQuotePdf();
  const [confirm, confirmContextHolder] = useActionConfirm();
  const can = useCan();
  const invoicingActive = useFeature('invoicing');
  const eventsActive = useFeature('events');
  const { generateInvoice, isPending: isGeneratingInvoice } = useGenerateInvoice();
  const [invoiceSheetOpen, setInvoiceSheetOpen] = useState(false);
  const showGenerateInvoice =
    invoicingActive &&
    canGenerateInvoice({
      stageId: detail.stageId,
      isArchived: detail.isArchived,
      hasActiveInvoice: !!detail.activeInvoice,
      canCreate: can({ [RESOURCES.INVOICE]: [ACTIONS.CREATE] }),
    });

  const handleGenerateInvoice = async (paymentMethodId: string | undefined) => {
    try {
      await generateInvoice(detail.id, paymentMethodId);
      setInvoiceSheetOpen(false);
    } catch {
      // The mutation reports it; the sheet stays open to try another method.
    }
  };

  const handleCopyNumber = async () => {
    const ok = await copyToClipboard(detail.number);
    if (ok) message.success(t('pipeline.numberCopied'));
  };

  const handleRegeneratePdf = () => {
    confirm({
      title: t('detail.regeneratePdfConfirmTitle'),
      content: t('detail.regeneratePdfConfirmContent'),
      onOk: () => regeneratePdf(detail.id),
    });
  };

  const eventDateTime = detail.eventDate
    ? `${date(detail.eventDate)}${detail.eventTime ? `, ${time(detail.eventTime)}` : ''}`
    : detail.eventTime
      ? time(detail.eventTime)
      : '—';

  const isPastDue = eventsActive && isQuotePastDue(detail);

  const draftTag = detail.isDraft && (
    <IconTag
      color={detail.isComplete ? undefined : 'error'}
      icon={detail.isComplete ? undefined : AlertCircle}
    >
      {t('pipeline.draftTag')}
    </IconTag>
  );

  const summary = (
    <QuoteSummary
      subtotal={detail.subtotal}
      discountAmount={detail.discountAmount}
      taxRows={taxSummaryRows(detail.taxBreakdown)}
      charges={detail.charges}
      total={detail.total}
      depositRate={detail.depositRate}
      depositAmount={detail.depositAmount}
    />
  );

  const stageRow = (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <QuoteStageTagDropdown
            quoteId={detail.id}
            stageId={detail.stageId as QuoteStageId}
            isDraft={detail.isDraft}
            readOnly={detail.isArchived}
          />
          {draftTag}
        </div>
        <div className="flex items-center gap-2">
          {detail.eventId && (
            <Tooltip title={t('detail.viewEvent')}>
              <Button
                type="text"
                icon={<IconBadge icon={CalendarDays} shape="square" />}
                onClick={() => router.push(`/admin/events/${detail.eventId}`)}
              />
            </Tooltip>
          )}
          {hasPdf && (
            <ShareButton
              url={withPdfCacheBuster(detail.pdfUrl!, detail.pdfGeneratedAt)}
              title={detail.number}
              iconOnly
            />
          )}
          {hasPdf && canRegeneratePdf && !detail.isArchived && (
            <Tooltip title={t('detail.regeneratePdf')}>
              <Button
                type="text"
                icon={<IconBadge icon={RefreshCw} shape="square" />}
                loading={isRegeneratingPdf}
                onClick={handleRegeneratePdf}
              />
            </Tooltip>
          )}
          {showPdfAction && (
            <Button
              type="text"
              icon={<IconBadge icon={Download} shape="square" />}
              loading={isGeneratingPdf}
              onClick={onGeneratePdf}
            />
          )}
        </div>
      </div>
      {detail.pdfGeneratedAt && (
        <Typography.Text type="secondary" className="text-xs">
          {t('detail.pdfGeneratedAt', { date: dateTime(detail.pdfGeneratedAt) })}
        </Typography.Text>
      )}
      {invoicingActive && detail.activeInvoice && (
        <div>
          <InvoiceTag id={detail.activeInvoice.id} number={detail.activeInvoice.number} />
        </div>
      )}
      {showGenerateInvoice && (
        <Button className="self-start" onClick={() => setInvoiceSheetOpen(true)}>
          {tInvoices('generate.action')}
        </Button>
      )}
    </div>
  );

  const headerRow = (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
      <div className="flex flex-1 flex-col gap-2">
        <QuoteNumberHeader
          number={detail.number}
          createdBy={
            detail.createdByName && t('pipeline.createdBy', { name: detail.createdByName })
          }
          onCopy={() => void handleCopyNumber()}
          quoteId={detail.id}
          createdByName={detail.createdByName}
          assignedToId={detail.assignedToId}
          assignedToName={detail.assignedToName}
        />
        {stageRow}
      </div>
    </div>
  );

  const hasPlace = Boolean(detail.address || detail.region || detail.locality);
  // Without the events module only the place is left, and only when the quote has one.
  const eventSection = (eventsActive || hasPlace) && (
    <WrapperCard
      variant={isDesktop ? 'plain' : 'card'}
      title={t(
        eventsActive ? 'builder.event.eventDetailsGroupTitle' : 'builder.event.addressGroupTitle',
      )}
    >
      <div className="flex flex-col gap-3">
        {eventsActive && (
          <Descriptions column={{ xs: 1, sm: 2 }} size="small">
            <Descriptions.Item label={t('detail.dateLabel')}>{eventDateTime}</Descriptions.Item>
            <Descriptions.Item label={t('detail.typeLabel')}>
              {detail.eventTypeName ?? '—'}
            </Descriptions.Item>
          </Descriptions>
        )}
        <Descriptions column={1} size="small" layout={isDesktop ? 'horizontal' : 'vertical'}>
          <Descriptions.Item label={t('detail.addressLabel')}>
            {hasPlace ? (
              <AddressLines
                address={detail.address}
                country={detail.country}
                region={detail.region}
                locality={detail.locality}
              />
            ) : (
              '—'
            )}
          </Descriptions.Item>
        </Descriptions>
      </div>
    </WrapperCard>
  );

  return (
    <div className={`flex h-full flex-col ${isDesktop ? '' : 'gap-4'}`}>
      {isDesktop ? headerRow : <Card>{headerRow}</Card>}

      {isDesktop && <Divider className="my-4" />}

      <QuoteClientCard detail={detail} variant={isDesktop ? 'plain' : 'card'} />

      {isDesktop && <Divider className="my-4" />}

      {eventSection}

      {isDesktop && <Divider className="mt-4 mb-0" />}

      {isPastDue && (
        <WrapperAlert className="mt-4 mb-4" type="warning" showIcon title={t('detail.pastDue')} />
      )}

      <div className="flex-1">
        <QuoteLinesCard detail={detail} catalog={catalog} variant={isDesktop ? 'plain' : 'card'} />
      </div>

      {isDesktop && <Divider className="my-3" />}

      {isDesktop ? (
        summary
      ) : (
        <WrapperCard className="border-line border-2 bg-primary/5">{summary}</WrapperCard>
      )}

      {confirmContextHolder}
      <GenerateInvoiceSheet
        open={invoiceSheetOpen}
        isPending={isGeneratingInvoice}
        onClose={() => setInvoiceSheetOpen(false)}
        onSubmit={(paymentMethodId) => void handleGenerateInvoice(paymentMethodId)}
      />
    </div>
  );
}
