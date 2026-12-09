'use client';
import { useRef, useState } from 'react';
import dayjs from 'dayjs';
import { useRouter } from 'next/navigation';
import { App, Button, Card } from 'antd';
import { useTranslation } from 'react-i18next';
import { TRPCClientError } from '@trpc/client';
import { QUOTE_STAGE, type QuoteStageId } from '@repo/schemas';
import { ACTIONS, RESOURCES } from '@repo/guards';
import type { Product } from '@/features/catalog';
import {
  CreateInvoiceSheet,
  canCreateAndInvoice,
  useCreateAndInvoice,
  useInvoiceCreateOptions,
  type CreateInvoiceValues,
} from '@/features/invoices';
import type { EventType } from '@/features/event-types';
import { useQuoteDraftCache } from '../../hooks/useQuoteDraftCache';
import { BottomSheet } from '@/components/shared/BottomSheet';
import { useConfirmModal, type ConfirmModalType } from '@/components/shared/ConfirmDialogs';
import { PageHeader } from '@/components/shared/PageHeader';
import { QuoteNumberHeader } from '@/components/shared/QuoteNumberHeader';
import { showEnvBanner } from '@/env';
import { useLocationSettings } from '@/features/settings';
import { useCan } from '@/lib/auth/useCan';
import { useFeature } from '@/lib/auth/useFeature';
import { useIsDesktop } from '@/lib/hooks/useIsDesktop';
import { useMoneyFormatter } from '@/lib/hooks/useMoneyFormatter';
import { useApiError } from '@/lib/error/useApiError';
import { copyToClipboard } from '@/lib/utils/clipboard';
import { computeBuilderTotals } from '../../builderTotals';
import { chargeValueError } from '../../chargeHelpers';
import { hasBuilderChanges, hasClient, isQuoteReadyToSend, toCreateInput } from '../../helpers';
import { useQuoteBuilder } from '../../hooks/useQuoteBuilder';
import { useCreateQuote, useUpdateQuote } from '../../hooks/useQuotes';
import { QuoteStageTagDropdown } from '../QuoteStageTagDropdown';
import { QuoteSummary } from '../QuoteSummary';
import { ClientSection, type ApiFieldError, type ClientSectionHandle } from './ClientSection';
import { EventSection } from './EventSection';
import { ExtraChargesSection } from './ExtraChargesSection';
import { NotesSection } from './NotesSection';
import { QuotePreview } from './QuotePreview';
import { LinesBuilderSection } from './LinesBuilderSection';
import { WrapperCard } from '@/components/shared/WrapperCard';

interface QuoteBuilderContentProps {
  /** Where a new quote's in-progress form is kept; absent when editing a saved quote. */
  draftCacheKey?: string | null;
  quoteId?: string;
  number?: string;
  stageId?: QuoteStageId;
  isDraft?: boolean;
  createdByName?: string | null;
  assignedToId?: string | null;
  assignedToName?: string | null;
  catalog: Product[];
  eventTypes: EventType[];
  createdAt?: Date | string;
}

export function QuoteBuilderContent({
  quoteId,
  number,
  stageId,
  isDraft,
  createdByName,
  assignedToId,
  assignedToName,
  catalog,
  eventTypes,
  createdAt,
  draftCacheKey,
}: QuoteBuilderContentProps) {
  const { t } = useTranslation('quotes');
  const { t: tc } = useTranslation('common');
  const { t: tInvoices } = useTranslation('invoices');
  const { message, modal } = App.useApp();
  const router = useRouter();
  const isDesktop = useIsDesktop();
  const { state, initialState, setFields } = useQuoteBuilder();
  const { money } = useMoneyFormatter();
  const clientSectionRef = useRef<ClientSectionHandle>(null);
  const onApiError = useApiError();
  const [confirmExit, exitContextHolder] = useConfirmModal();
  const isDirty = hasBuilderChanges(state, initialState);
  const { clear: clearDraftCache } = useQuoteDraftCache(draftCacheKey, state, isDirty);

  const { createQuote } = useCreateQuote();
  const { updateQuote } = useUpdateQuote();
  const [pendingAction, setPendingAction] = useState<'draft' | 'send' | null>(null);
  const can = useCan();
  const invoicingActive = useFeature('invoicing');
  const [invoiceSheetOpen, setInvoiceSheetOpen] = useState(false);
  const [actionsSheetOpen, setActionsSheetOpen] = useState(false);
  const { createAndInvoice, isPending: isInvoicing } = useCreateAndInvoice();

  const readOnly = !!stageId && stageId !== QUOTE_STAGE.PENDING && stageId !== QUOTE_STAGE.QUOTED;
  // The "create quote" action only makes sense while there's still a draft to graduate from —
  // once a quote is saved as non-draft, editing it only offers "save changes" (see saveLabel).
  const showSendButton =
    !readOnly && (!stageId || stageId === QUOTE_STAGE.PENDING) && (!quoteId || !!isDraft);
  const isUpdateAction = !!quoteId && !isDraft;
  const saveLabel = isUpdateAction ? t('builder.saveChanges') : t('builder.saveDraft');

  const chargesEnabled = useFeature('extraCharges');
  const builderTotals = computeBuilderTotals(state, initialState, catalog, chargesEnabled);
  const { totals } = builderTotals;

  const { data: locationSettings } = useLocationSettings();
  const canSend = isQuoteReadyToSend(state, locationSettings);

  // A new quote or a saved draft can be created and invoiced in one step.
  const mayInvoice =
    invoicingActive &&
    (!quoteId || !!isDraft) &&
    can({ [RESOURCES.INVOICE]: [ACTIONS.CREATE], [RESOURCES.QUOTE]: [ACTIONS.UPDATE] });
  const canCollect = can({ [RESOURCES.PAYMENT]: [ACTIONS.CREATE] });
  const { data: invoiceOptions } = useInvoiceCreateOptions(mayInvoice);
  const canInvoice =
    mayInvoice && canCreateAndInvoice({ settlement: invoiceOptions?.settlement, canCollect });

  // create/update don't have their own onError (see useQuotes.ts) — a failed client lookup can
  // fail on `newClient.*` (owned by ClientSection) as easily as on a top-level quote field, so
  // routing decides where to show it instead of a single generic toast.
  // `update`'s input is `{ id, data: updateQuoteSchema }`, so a `data.newClient.email` issue
  // there comes back as `['data', 'newClient', 'email']` — one level deeper than on `create`
  // (`['newClient', 'email']`) — normalize both before handing off to ClientSection.
  const reportSaveError = (error: unknown) => {
    if (error instanceof TRPCClientError) {
      const fieldErrors = (
        error.data as { fieldErrors?: ApiFieldError[] | null } | null | undefined
      )?.fieldErrors;
      const clientFieldErrors = fieldErrors
        ?.map((fe) => {
          const i = fe.path.indexOf('newClient');
          return i === -1 ? null : { ...fe, path: fe.path.slice(i) };
        })
        .filter((fe): fe is ApiFieldError => fe !== null);
      if (clientFieldErrors?.length) {
        clientSectionRef.current?.setFieldErrors(clientFieldErrors);
        return;
      }
    }
    onApiError(error);
  };

  const hasInvalidCharges = state.charges.some(chargeValueError);

  const handleSaveDraft = async () => {
    if (!hasClient(state)) {
      message.error(t('builder.errors.clientRequired'));
      return;
    }
    if (hasInvalidCharges) {
      message.error(t('builder.errors.chargeInvalid'));
      return;
    }
    const input = toCreateInput(state, quoteId ? !!isDraft : true, locationSettings);
    setPendingAction('draft');
    try {
      if (quoteId) {
        await updateQuote(quoteId, input);
      } else {
        await createQuote(input);
      }
      clearDraftCache();
      message.success(t('builder.saved'));
      router.push('/admin/quotes?view=pipeline');
    } catch (error) {
      reportSaveError(error);
    } finally {
      setPendingAction(null);
    }
  };

  const handleSend = async () => {
    if (!canSend) return;
    if (hasInvalidCharges) {
      message.error(t('builder.errors.chargeInvalid'));
      return;
    }
    const input = toCreateInput(state, false, locationSettings);
    const isNew = !quoteId;
    let id = quoteId;
    setPendingAction('send');
    try {
      if (id) {
        await updateQuote(id, input);
      } else {
        const created = await createQuote(input);
        id = created.id;
      }
    } catch (error) {
      reportSaveError(error);
      return;
    } finally {
      setPendingAction(null);
    }
    clearDraftCache();
    message.success(t('builder.created'));
    router.push(isNew ? '/admin/quotes?view=pipeline' : `/admin/quotes/${id}`);
  };

  const handleOpenInvoiceSheet = () => {
    if (!canSend) return;
    if (hasInvalidCharges) {
      message.error(t('builder.errors.chargeInvalid'));
      return;
    }
    setInvoiceSheetOpen(true);
  };

  const mobileActions = [
    ...(showSendButton
      ? [
          {
            key: 'send',
            label: t('builder.saveQuote'),
            disabled: !canSend || pendingAction !== null,
            run: handleSend,
          },
        ]
      : []),
    ...(canInvoice
      ? [
          {
            key: 'invoice',
            label: tInvoices('createAndInvoice.action'),
            disabled: !canSend || pendingAction !== null,
            run: handleOpenInvoiceSheet,
          },
        ]
      : []),
    {
      key: 'draft',
      label: isUpdateAction ? t('builder.saveChanges') : t('builder.saveAsDraft'),
      disabled: pendingAction !== null,
      run: handleSaveDraft,
    },
  ];

  const handleCreateAndInvoice = async (values: CreateInvoiceValues) => {
    try {
      const result = await createAndInvoice({
        quoteId,
        data: toCreateInput(state, false, locationSettings),
        paymentMethodId: values.paymentMethodId,
        collect: values.collect,
        paidAt: dayjs().format('YYYY-MM-DD'),
      });
      clearDraftCache();
      router.push(`/admin/invoices/${result.invoiceId}`);
    } catch (error) {
      setInvoiceSheetOpen(false);
      reportSaveError(error);
    }
  };

  const handleCopyLink = async () => {
    const ok = await copyToClipboard(window.location.href);
    if (ok) message.success(tc('share.linkCopied'));
  };

  const handleCloneNumber = async () => {
    if (!number) return;
    const ok = await copyToClipboard(number);
    if (ok) message.success(t('pipeline.numberCopied'));
  };

  const handleBack = () => {
    if (!isDirty) {
      router.back();
      return;
    }
    const options = {
      title: t('builder.exitConfirm.title'),
      content: t('builder.exitConfirm.content'),
      okText: t('builder.exitConfirm.ok'),
      cancelText: t('builder.exitConfirm.cancel'),
      danger: false,
      onOk: () => {
        clearDraftCache();
        router.back();
      },
    };
    if (!isDesktop) return confirmExit({ ...options, type: 'warning' as ConfirmModalType });
    modal.confirm({ ...options, okButtonProps: { danger: true } });
  };

  const formFields = (
    <div className="flex flex-col gap-4">
      {quoteId && stageId && (
        <Card>
          <div className="flex flex-col gap-3">
            {number && (
              <QuoteNumberHeader
                number={number}
                onCopy={() => void handleCloneNumber()}
                onCopyLink={() => void handleCopyLink()}
                quoteId={quoteId}
                createdByName={createdByName}
                assignedToId={assignedToId}
                assignedToName={assignedToName}
                editableAssignment={!readOnly}
              />
            )}
            <QuoteStageTagDropdown quoteId={quoteId} stageId={stageId} isDraft={isDraft} />
          </div>
        </Card>
      )}
      <ClientSection ref={clientSectionRef} readOnly={readOnly} />
      {!isDesktop && (
        <>
          <LinesBuilderSection catalog={catalog} readOnly={readOnly} />
          <ExtraChargesSection readOnly={readOnly} appliedRows={builderTotals.chargeRows} />
          <WrapperCard className="border-line border-2 bg-primary/5">
            <QuoteSummary
              subtotal={totals.subtotal}
              discountAmount={totals.discountAmount}
              taxRows={builderTotals.taxRows}
              charges={builderTotals.chargeRows}
              total={totals.total}
              depositRate={totals.depositRate}
              depositAmount={totals.depositAmount}
              onChangeDepositRate={
                readOnly ? undefined : (rate) => setFields({ depositRate: rate })
              }
            />
          </WrapperCard>
        </>
      )}
      <EventSection eventTypes={eventTypes} readOnly={readOnly} quoteId={quoteId} />
      {isDesktop && (
        <ExtraChargesSection readOnly={readOnly} appliedRows={builderTotals.chargeRows} />
      )}
      {isDesktop && <LinesBuilderSection catalog={catalog} readOnly={readOnly} />}
      <NotesSection readOnly={readOnly} />
    </div>
  );

  const previewContent = (
    <div className="flex h-full min-h-0 flex-col gap-6">
      <QuotePreview
        catalog={catalog}
        eventTypes={eventTypes}
        totals={builderTotals}
        readOnly={readOnly}
        quoteCreatedAt={createdAt}
      />
    </div>
  );

  const header = (
    <PageHeader
      title={quoteId ? t('builder.editTitle') : t('builder.newTitle')}
      titleSize="sm"
      onBack={handleBack}
    />
  );

  return (
    <div className="pb-24 lg:pb-0">
      {!isDesktop && header}
      {isDesktop ? (
        <div className="-mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_420px]">
          <div className="min-w-0 pt-8">
            {header}
            {formFields}
          </div>
          <div className="border-line border-l pt-8 pl-6">
            <div
              className={`sticky top-4 flex h-[calc(100vh-${showEnvBanner ? '7.75rem' : '6rem'})] flex-col gap-4`}
            >
              <div className="flex min-h-0 flex-1 flex-col">{previewContent}</div>
              {!readOnly && (
                <div className="flex mb-20 shrink-0 gap-2">
                  <Button
                    className="flex-1"
                    color={isUpdateAction ? 'green' : undefined}
                    variant={isUpdateAction ? 'solid' : 'outlined'}
                    onClick={handleSaveDraft}
                    loading={pendingAction === 'draft'}
                    disabled={pendingAction === 'send'}
                  >
                    {saveLabel}
                  </Button>
                  {showSendButton && (
                    <Button
                      className="flex-1"
                      type="primary"
                      disabled={!canSend || pendingAction === 'draft'}
                      onClick={handleSend}
                      loading={pendingAction === 'send'}
                    >
                      {t('builder.createQuote')}
                    </Button>
                  )}
                  {canInvoice && (
                    <Button
                      className="flex-1"
                      type="primary"
                      disabled={!canSend || pendingAction !== null}
                      onClick={handleOpenInvoiceSheet}
                    >
                      {tInvoices('createAndInvoice.action')}
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <>
          {formFields}
          <div className="border-line fixed inset-x-0 bottom-0 z-10 border-t bg-white p-3 pb-6">
            {!readOnly && (
              <Button
                block
                type="primary"
                loading={pendingAction !== null}
                onClick={() =>
                  mobileActions.length === 1 ? mobileActions[0]!.run() : setActionsSheetOpen(true)
                }
              >
                {isUpdateAction ? t('builder.saveChanges') : t('builder.generateQuote')} (
                {money(totals.total)})
              </Button>
            )}
          </div>
          <BottomSheet
            open={actionsSheetOpen}
            onClose={() => setActionsSheetOpen(false)}
            title={t('builder.generateQuote')}
          >
            <div className="flex flex-col gap-2 pb-4">
              {mobileActions.map((action) => (
                <Button
                  key={action.key}
                  block
                  type={action.key === 'draft' ? 'default' : 'primary'}
                  disabled={action.disabled}
                  onClick={() => {
                    setActionsSheetOpen(false);
                    action.run();
                  }}
                >
                  {action.label}
                </Button>
              ))}
            </div>
          </BottomSheet>
        </>
      )}
      {canInvoice && (
        <CreateInvoiceSheet
          open={invoiceSheetOpen}
          settlement={invoiceOptions?.settlement}
          canCollect={canCollect}
          isPending={isInvoicing}
          onClose={() => setInvoiceSheetOpen(false)}
          onSubmit={(values) => void handleCreateAndInvoice(values)}
        />
      )}
      {exitContextHolder}
    </div>
  );
}
