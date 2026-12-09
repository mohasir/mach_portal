'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Card, Skeleton, Typography } from 'antd';
import { Ban, Download, Mail, MapPin, Phone, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { formatBillingPeriod } from '@repo/schemas';
import { useActionConfirm } from '@/components/shared/ConfirmDialogs/useActionConfirm';
import { PageHeader } from '@/components/shared/PageHeader';
import { WrapperAlert } from '@/components/shared/WrapperAlert';
import { FormattedPhone } from '@/components/shared/Inputs/PhoneInput';
import { QuotePayments } from '@/features/payments';
import { useCan, useCanRegenerateInvoicePdf } from '@/lib/auth/useCan';
import { useDateFormatter } from '@/lib/hooks/useDateFormatter';
import { useMoneyFormatter } from '@/lib/hooks/useMoneyFormatter';
import { openPdf } from '@/lib/pdf';
import { useLocaleStore } from '@/lib/stores/locale.store';
import { canDownloadInvoicePdf, canRegenerateInvoicePdf, canVoidInvoice } from '../helpers';
import { useGenerateInvoicePdf, useRegenerateInvoicePdf } from '../hooks/useInvoiceMutations';
import { useInvoice } from '../hooks/useInvoices';
import type { InvoiceDetail } from '../types';
import { InvoiceStatusTag } from './InvoiceStatusTag';
import { VoidInvoiceDialog } from './VoidInvoiceDialog';

export function InvoiceDetailPage({ invoiceId }: { invoiceId: string }) {
  const { t } = useTranslation('invoices');
  const router = useRouter();
  const can = useCan();
  const { data: invoice, isLoading, isError } = useInvoice(invoiceId);
  const [voidOpen, setVoidOpen] = useState(false);
  const canRegenerate = useCanRegenerateInvoicePdf();
  const { generatePdf, isPending: isGenerating } = useGenerateInvoicePdf();
  const { regeneratePdf, isPending: isRegenerating } = useRegenerateInvoicePdf();
  const [confirm, confirmContextHolder] = useActionConfirm();

  const onBack = () => router.push('/admin/invoices');

  if (isError) {
    return (
      <div>
        <PageHeader title={t('title')} onBack={onBack} />
        <WrapperAlert type="error" description={t('detail.notFound')} />
      </div>
    );
  }
  if (isLoading || !invoice) {
    return (
      <div>
        <PageHeader title={t('title')} onBack={onBack} />
        <Skeleton active paragraph={{ rows: 10 }} />
      </div>
    );
  }

  const canVoid = canVoidInvoice({
    status: invoice.status,
    canVoid: can({ [RESOURCES.INVOICE]: [ACTIONS.VOID] }),
  });

  const showDownload = canDownloadInvoicePdf({ status: invoice.status });
  const showRegenerate = canRegenerateInvoicePdf({
    status: invoice.status,
    canRegenerate,
    hasPdf: Boolean(invoice.pdfUrl),
  });
  const onDownload = () => {
    if (invoice.pdfUrl) openPdf(invoice.pdfUrl, invoice.pdfGeneratedAt);
    else void generatePdf(invoice.id);
  };
  const onRegenerate = () =>
    confirm({
      title: t('detail.regenerateConfirmTitle'),
      content: t('detail.regenerateConfirmContent'),
      onOk: () => regeneratePdf(invoice.id),
    });

  return (
    <div>
      {confirmContextHolder}
      <PageHeader
        title={invoice.number}
        titleSuffix={<InvoiceStatusTag status={invoice.status} />}
        onBack={onBack}
      />
      <div className="flex flex-col gap-4">
        {invoice.status === 'voided' && <VoidedNotice invoice={invoice} />}
        <ClientCard invoice={invoice} />
        <LinesCard invoice={invoice} />
        {invoice.paymentMethod && <InstructionsCard invoice={invoice} />}
        <Typography.Title level={5} className="m-0">
          {t('detail.payments')}
        </Typography.Title>
        <QuotePayments quoteId={invoice.quoteId} />
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          {showDownload && (
            <Button
              type="primary"
              icon={<Download size={14} />}
              loading={isGenerating}
              onClick={onDownload}
            >
              {t('detail.downloadPdf')}
            </Button>
          )}
          {showRegenerate && (
            <Button icon={<RefreshCw size={14} />} loading={isRegenerating} onClick={onRegenerate}>
              {t('detail.regeneratePdf')}
            </Button>
          )}
          <Button onClick={() => router.push(`/admin/quotes/${invoice.quoteId}`)}>
            {t('detail.viewQuote')}
          </Button>
          {canVoid && (
            <Button danger icon={<Ban size={14} />} onClick={() => setVoidOpen(true)}>
              {t('void.action')}
            </Button>
          )}
        </div>
      </div>
      {canVoid && (
        <VoidInvoiceDialog
          invoiceId={invoice.id}
          number={invoice.number}
          open={voidOpen}
          onClose={() => setVoidOpen(false)}
        />
      )}
    </div>
  );
}

function VoidedNotice({ invoice }: { invoice: InvoiceDetail }) {
  const { t } = useTranslation('invoices');
  const { dateTime } = useDateFormatter();
  return (
    <WrapperAlert
      type="warning"
      title={
        invoice.voidedAt ? t('detail.voided', { date: dateTime(invoice.voidedAt) }) : undefined
      }
      description={
        invoice.voidReason ? t('detail.voidReason', { reason: invoice.voidReason }) : undefined
      }
    />
  );
}

function ClientCard({ invoice }: { invoice: InvoiceDetail }) {
  const { t } = useTranslation('invoices');
  const { t: tClients } = useTranslation('clients');
  const { date } = useDateFormatter();
  const document = [
    invoice.documentType && tClients(`documentTypes.${invoice.documentType}`),
    invoice.documentNumber,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Card>
      <div className="flex flex-col gap-1">
        <Typography.Text type="secondary" className="text-xs">
          {t('detail.issuedAt', { date: date(invoice.issuedAt) })}
        </Typography.Text>
        <Typography.Text strong className="text-base">
          {invoice.clientName}
        </Typography.Text>
        {document && <Typography.Text type="secondary">{document}</Typography.Text>}
        {invoice.clientEmail && (
          <Typography.Text type="secondary" className="flex items-center gap-2">
            <Mail size={14} /> {invoice.clientEmail}
          </Typography.Text>
        )}
        {invoice.clientPhone && (
          <Typography.Text type="secondary" className="flex items-center gap-2">
            <Phone size={14} /> <FormattedPhone value={invoice.clientPhone} />
          </Typography.Text>
        )}
        {invoice.clientAddress && (
          <Typography.Text type="secondary" className="flex items-start gap-2 whitespace-pre-line">
            <MapPin size={14} className="mt-1 shrink-0" /> {invoice.clientAddress}
          </Typography.Text>
        )}
      </div>
    </Card>
  );
}

function LinesCard({ invoice }: { invoice: InvoiceDetail }) {
  const { t } = useTranslation('invoices');
  const { money } = useMoneyFormatter();
  const locale = useLocaleStore((s) => s.locale);

  return (
    <Card title={t('detail.lines')}>
      <div className="flex flex-col gap-2">
        {invoice.lines.map((line, index) => (
          <Row
            key={`${line.name}-${index}`}
            label={line.name}
            hint={[line.quantity, line.unitName].filter(Boolean).join(' ')}
            period={
              line.periodType && line.periodStart
                ? formatBillingPeriod(line.periodType, line.periodStart, locale)
                : undefined
            }
            value={money(line.amount)}
          />
        ))}
        {invoice.charges.length > 0 && (
          <>
            <Typography.Text type="secondary" className="mt-2 text-xs">
              {t('detail.charges')}
            </Typography.Text>
            {invoice.charges.map((charge, index) => (
              <Row
                key={`${charge.name}-${index}`}
                label={charge.name}
                value={money(charge.amount)}
              />
            ))}
          </>
        )}
        <div className="mt-2 flex flex-col gap-1 border-t border-gray-200 pt-3">
          <Row label={t('detail.subtotal')} value={money(invoice.subtotal)} muted />
          {invoice.discountAmount > 0 && (
            <Row label={t('detail.discount')} value={`-${money(invoice.discountAmount)}`} muted />
          )}
          {invoice.taxAmount > 0 && (
            <Row label={t('detail.tax')} value={money(invoice.taxAmount)} muted />
          )}
          <Row label={t('detail.total')} value={money(invoice.total)} strong />
        </div>
      </div>
    </Card>
  );
}

function Row({
  label,
  hint,
  period,
  value,
  muted,
  strong,
}: {
  label: string;
  hint?: string;
  period?: string;
  value: string;
  muted?: boolean;
  strong?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <span className={muted ? 'text-gray-500' : strong ? 'font-semibold' : undefined}>
          {label}
        </span>
        {hint && <span className="ml-2 text-xs text-gray-500">{hint}</span>}
        {period && <div className="text-xs text-gray-500">{period}</div>}
      </div>
      <span className={strong ? 'font-semibold' : muted ? 'text-gray-500' : undefined}>
        {value}
      </span>
    </div>
  );
}

function InstructionsCard({ invoice }: { invoice: InvoiceDetail }) {
  const { t } = useTranslation('invoices');
  const { t: tMethods } = useTranslation('paymentMethods');
  const method = invoice.paymentMethod!;
  const details = Object.entries(method.details).filter(([, value]) => value);

  return (
    <Card title={t('detail.paymentInstructions')}>
      <div className="flex flex-col gap-1">
        <Typography.Text strong>{method.name}</Typography.Text>
        {details.map(([key, value]) => (
          <Typography.Text key={key} type="secondary">
            {tMethods(`fields.${key}`, key)}: {value}
          </Typography.Text>
        ))}
      </div>
    </Card>
  );
}
