'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import dayjs from 'dayjs';
import { Skeleton } from 'antd';
import { QUOTE_STAGE, type QuoteStageId } from '@repo/schemas';
import { useFullCatalog } from '@/features/catalog';
import { useEventTypesList } from '@/features/event-types';
import { useConfig } from '@/features/settings';
import { useActiveOrganizationId } from '@/features/tenant/hooks/useTenant';
import { useSession } from '@/lib/auth/client';
import { useFeature } from '@/lib/auth/useFeature';
import {
  clearDraft,
  draftCacheKey,
  dropMissingProducts,
  readDraft,
  syncLinePeriods,
} from '../../draftCache';
import { toBuilderState } from '../../helpers';
import { emptyBuilderState, QuoteBuilderProvider } from '../../hooks/useQuoteBuilder';
import { useQuote } from '../../hooks/useQuotes';
import { QuoteBuilderContent } from './QuoteBuilderContent';
import { ResumeQuoteDialog } from './ResumeQuoteDialog';

interface QuoteBuilderPageProps {
  quoteId?: string;
}

export function QuoteBuilderPage({ quoteId }: QuoteBuilderPageProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const prefillClientId = searchParams.get('clientId');
  const prefillClientName = searchParams.get('clientName');
  const prefillEventDate = searchParams.get('eventDate');
  const { data: config, isLoading: configLoading } = useConfig();
  const { data: catalog, isLoading: catalogLoading } = useFullCatalog();
  const { data: eventTypesData, isLoading: eventTypesLoading } = useEventTypesList({
    page: 1,
    pageSize: 100,
    sortBy: 'sortOrder',
    sortDir: 'asc',
  });
  const { data: detail, isLoading: quoteLoading } = useQuote(quoteId);
  const { data: session } = useSession();
  const organizationId = useActiveOrganizationId();
  const userId = session?.user.id;
  const recurringActive = useFeature('recurringServices');
  const cacheKey =
    !quoteId && organizationId && userId ? draftCacheKey(organizationId, userId) : null;
  const cachedDraft = useMemo(
    () => (cacheKey && typeof window !== 'undefined' ? readDraft(localStorage, cacheKey) : null),
    [cacheKey],
  );
  const [draftChoice, setDraftChoice] = useState<'pending' | 'resume' | 'fresh'>('pending');

  const stageId = detail?.stageId as QuoteStageId | undefined;
  const isEditable =
    !detail?.isArchived &&
    (!stageId || stageId === QUOTE_STAGE.PENDING || stageId === QUOTE_STAGE.QUOTED);

  useEffect(() => {
    if (quoteId && detail && !isEditable) {
      router.replace(`/admin/quotes/preview/${quoteId}`);
    }
  }, [quoteId, detail, isEditable, router]);

  const isLoading =
    configLoading ||
    catalogLoading ||
    eventTypesLoading ||
    (!!quoteId && quoteLoading) ||
    (!quoteId && !cacheKey);

  if (
    isLoading ||
    !config ||
    !catalog ||
    !eventTypesData ||
    (quoteId && !detail) ||
    (quoteId && detail && !isEditable)
  ) {
    return <Skeleton active paragraph={{ rows: 12 }} />;
  }

  const periodsByProduct = new Map(
    catalog.map((product) => [
      product.id,
      recurringActive ? (product.billingPeriod ?? null) : null,
    ]),
  );
  const today = dayjs().format('YYYY-MM-DD');

  const initialState = detail
    ? syncLinePeriods(toBuilderState(detail), periodsByProduct, today)
    : emptyBuilderState(
        config.appSettings.requireDeposit ? config.appSettings.depositRate : 0,
        prefillClientId && prefillClientName
          ? { clientId: prefillClientId, clientName: prefillClientName }
          : undefined,
        prefillEventDate ?? undefined,
      );

  const restored =
    draftChoice === 'resume' && cachedDraft
      ? syncLinePeriods(
          dropMissingProducts(cachedDraft, new Set(catalog.map((product) => product.id))),
          periodsByProduct,
          today,
        )
      : undefined;

  const startNew = () => {
    if (cacheKey) clearDraft(localStorage, cacheKey);
    setDraftChoice('fresh');
  };

  return (
    <QuoteBuilderProvider
      key={detail?.id ?? `new-${draftChoice}`}
      initialState={initialState}
      state={restored}
    >
      <QuoteBuilderContent
        quoteId={quoteId}
        number={detail?.number}
        stageId={stageId}
        isDraft={detail?.isDraft}
        createdByName={detail?.createdByName}
        assignedToId={detail?.assignedToId}
        assignedToName={detail?.assignedToName}
        catalog={catalog}
        eventTypes={eventTypesData.items}
        createdAt={detail?.createdAt}
        draftCacheKey={cacheKey}
      />
      <ResumeQuoteDialog
        open={!quoteId && !!cachedDraft && draftChoice === 'pending'}
        onContinue={() => setDraftChoice('resume')}
        onStartNew={startNew}
      />
    </QuoteBuilderProvider>
  );
}
