import { QUOTE_STAGE, type InvoiceSettlement, type InvoiceStatus } from '@repo/schemas';

export const INVOICE_STATUS_COLORS: Record<InvoiceStatus, string> = {
  issued: 'blue',
  partial: 'gold',
  paid: 'green',
  voided: 'default',
};

export const invoiceStatusColor = (status: InvoiceStatus) => INVOICE_STATUS_COLORS[status];

/** A voided invoice is final; the rest can be voided by whoever holds the permission. */
export const canVoidInvoice = ({ status, canVoid }: { status: InvoiceStatus; canVoid: boolean }) =>
  canVoid && status !== 'voided';

/** The collect switch is offered only when the organization decides case by case. */
export const showsCollectSwitch = (settlement: InvoiceSettlement) => settlement === 'ask';

/** What the server will do: the setting wins unless it leaves the choice to the user. */
export const effectiveCollect = (settlement: InvoiceSettlement, switchValue: boolean) =>
  settlement === 'always' || (settlement === 'ask' && switchValue);

export const canGenerateInvoice = ({
  stageId,
  isArchived,
  hasActiveInvoice,
  canCreate,
}: {
  stageId: number;
  isArchived: boolean;
  hasActiveInvoice: boolean;
  canCreate: boolean;
}) => canCreate && stageId === QUOTE_STAGE.CONFIRMED && !isArchived && !hasActiveInvoice;

/** A method is asked for while the organization has any; `methodCount` is undefined until loaded. */
export const canSubmitInvoiceSheet = ({
  methodCount,
  methodId,
}: {
  methodCount: number | undefined;
  methodId: string | undefined;
}) => methodCount === 0 || (!!methodCount && !!methodId);

/** Under `always` the server charges, which needs payment.create: without it the action cannot succeed. */
export const canCreateAndInvoice = ({
  settlement,
  canCollect,
}: {
  settlement: InvoiceSettlement | undefined;
  canCollect: boolean;
}) => !(settlement === 'always' && !canCollect);

/** A voided invoice does not hand out its file. */
export const canDownloadInvoicePdf = ({ status }: { status: InvoiceStatus }) => status !== 'voided';

/** Regenerating replaces an existing file, so it needs one, and a live invoice. */
export const canRegenerateInvoicePdf = ({
  status,
  canRegenerate,
  hasPdf,
}: {
  status: InvoiceStatus;
  canRegenerate: boolean;
  hasPdf: boolean;
}) => canRegenerate && hasPdf && status !== 'voided';
