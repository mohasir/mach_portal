import { z } from 'zod';
import { listQuerySchema } from './pagination';
import { stateSchema, type StateValue } from './enums';
import { optionalText } from './fields';
import { createClientSchema } from './clients';

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

// Stages are a fixed set backed by a DB table (quote_stages) so label/color are admin-editable
// (mach-bar-domain.md D18) — but the ids themselves are hardcoded here and never created/removed,
// so business logic (transitions, editable-stage checks) can key off them safely.
export const QUOTE_STAGE = {
  PENDING: 1,
  QUOTED: 2,
  CONFIRMED: 3,
  CANCELLED: 4,
} as const;
export const QUOTE_STAGE_IDS = Object.values(QUOTE_STAGE);
export type QuoteStageId = (typeof QUOTE_STAGE)[keyof typeof QUOTE_STAGE];

export const quoteStageIdSchema = z.union([
  z.literal(QUOTE_STAGE.PENDING),
  z.literal(QUOTE_STAGE.QUOTED),
  z.literal(QUOTE_STAGE.CONFIRMED),
  z.literal(QUOTE_STAGE.CANCELLED),
]);

// Free hex color (admin picks it via a ColorPicker, presets = AntD's Tag palette) — not a
// hardcoded component color, this is admin-authored data (mach-bar-domain.md D18).
export const quoteStageColorSchema = z
  .string()
  .regex(HEX_COLOR_RE, 'config:validation.quoteStagesColorInvalid');
export type QuoteStageColor = z.infer<typeof quoteStageColorSchema>;

export const quoteStageCatalogItemSchema = z.object({
  id: quoteStageIdSchema,
  label: z.string().min(1).max(40),
  color: quoteStageColorSchema,
  description: optionalText(200),
});
export type QuoteStageCatalogItem = z.infer<typeof quoteStageCatalogItemSchema>;

export const updateQuoteStagesSchema = z
  .array(quoteStageCatalogItemSchema)
  .length(QUOTE_STAGE_IDS.length)
  .refine((rows) => QUOTE_STAGE_IDS.every((id) => rows.some((r) => r.id === id)), {
    message: 'config:validation.quoteStagesInvalid',
  });
export type UpdateQuoteStagesInput = z.infer<typeof updateQuoteStagesSchema>;

export const discountTypeSchema = z.enum(['fixed', 'percent']);
export type DiscountType = z.infer<typeof discountTypeSchema>;

// Pipeline transition matrix (mach-bar-flows.md §3.2), shared FE/BE so the drag affordance
// and the server-side check never drift. `confirmed` is a terminal success state for the quote —
// "realizar el evento" lives on `events` (Fase 5), not as a quote stage.
export const QUOTE_STAGE_TRANSITIONS: Record<QuoteStageId, QuoteStageId[]> = {
  [QUOTE_STAGE.PENDING]: [QUOTE_STAGE.QUOTED, QUOTE_STAGE.CANCELLED],
  [QUOTE_STAGE.QUOTED]: [QUOTE_STAGE.CONFIRMED, QUOTE_STAGE.CANCELLED],
  [QUOTE_STAGE.CONFIRMED]: [QUOTE_STAGE.CANCELLED],
  [QUOTE_STAGE.CANCELLED]: [QUOTE_STAGE.QUOTED],
};

export function canTransition(from: QuoteStageId, to: QuoteStageId): boolean {
  return QUOTE_STAGE_TRANSITIONS[from].includes(to);
}

// ── quote lines ──
export const quoteLineSelectionSchema = z.object({
  optionGroupId: z.uuid(),
  optionIds: z.array(z.uuid()),
});
export type QuoteLineSelectionInput = z.infer<typeof quoteLineSelectionSchema>;

export const quoteLineInputSchema = z.object({
  productId: z.uuid(),
  numPersons: z.number().int().min(1, 'quotes:validation.numPersonsInvalid'),
  subtotal: z.number().int().min(0, 'quotes:validation.subtotalInvalid'),
  selections: z.array(quoteLineSelectionSchema).default([]),
});
export type QuoteLineInput = z.infer<typeof quoteLineInputSchema>;

// ── quote ──
const blankToUndefined = (v: unknown) => (v === '' || v == null ? undefined : v);

export const quoteNewClientSchema = createClientSchema.pick({
  name: true,
  phone: true,
  email: true,
});

const quoteMutationFields = {
  clientId: z.preprocess(blankToUndefined, z.uuid().optional()),
  newClient: quoteNewClientSchema.optional(),
  eventTypeId: z.preprocess(blankToUndefined, z.uuid().optional()),
  eventDate: z.preprocess(blankToUndefined, z.iso.date().optional()),
  eventTime: optionalText(20),
  state: z.preprocess(blankToUndefined, stateSchema.optional()),
  address: optionalText(240),
  city: optionalText(120),
  notes: optionalText(2000),
  clientNotes: optionalText(2000),
  discountType: z.preprocess(blankToUndefined, discountTypeSchema.optional()),
  discountValue: z.number().min(0).optional(),
  longDistanceAmount: z.number().int().min(0).optional(),
  applyCardSurcharge: z.boolean().optional(),
  depositRate: z.number().min(0).max(1).optional(),
  lines: z.array(quoteLineInputSchema).default([]),
  selectOptionsAtQuote: z.boolean().default(false),
} as const;

const clientXor = (data: { clientId?: string; newClient?: unknown }) =>
  !!data.clientId !== !!data.newClient;

// discountValue is a rate for percent discounts and cents for fixed ones.
const percentDiscountInRange = (data: { discountType?: DiscountType; discountValue?: number }) =>
  data.discountType !== 'percent' || (data.discountValue ?? 0) <= 1;

const quoteMutationSchema = z
  .object({ ...quoteMutationFields, isDraft: z.boolean() })
  .refine(clientXor, { message: 'quotes:validation.clientRequired', path: ['clientId'] })
  .refine(percentDiscountInRange, {
    message: 'quotes:validation.discountPercentTooHigh',
    path: ['discountValue'],
  });

export const createQuoteSchema = quoteMutationSchema;
export const updateQuoteSchema = quoteMutationSchema;

export type CreateQuoteInput = z.infer<typeof createQuoteSchema>;
export type UpdateQuoteInput = z.infer<typeof updateQuoteSchema>;

export const updateQuoteStageSchema = z.object({
  id: z.uuid(),
  stageId: quoteStageIdSchema,
});
export type UpdateQuoteStageInput = z.infer<typeof updateQuoteStageSchema>;

// `assignedToId: null` un-assigns the quote — kept apart from `updateQuoteSchema` since
// only an unrestricted (scope 'all') role may reassign, never the owner/assignee itself.
export const assignQuoteSchema = z.object({
  id: z.uuid(),
  assignedToId: z.string().nullable(),
});
export type AssignQuoteInput = z.infer<typeof assignQuoteSchema>;

// Advisory only — the business allows two quotes/events at the same date and time, so this
// is never enforced server-side on create/update, just surfaced to the builder as a heads-up.
export const checkQuoteAvailabilitySchema = z.object({
  eventDate: z.iso.date(),
  eventTime: z.string().min(1),
  excludeQuoteId: z.uuid().optional(),
});
export type CheckQuoteAvailabilityQuery = z.infer<typeof checkQuoteAvailabilitySchema>;

// ── list / board queries ──
// Filters that mean the same thing on the list and the pipeline board, so the quotes page can
// share one filter bar between both views. Each list matches any of its values.
export const quotesFiltersSchema = listQuerySchema.pick({ search: true }).extend({
  states: z.array(stateSchema).optional(),
  assignedToIds: z.array(z.string()).optional(),
  eventTypeIds: z.array(z.uuid()).optional(),
  /** true: drafts only; omitted: drafts and finished quotes alike. */
  isDraft: z.boolean().optional(),
  /** true: only stale quotes — open with the event date past, or sent with validity expired. */
  stale: z.boolean().optional(),
  /** true: only archived quotes; only applies alongside `includeArchived`. */
  archived: z.boolean().optional(),
});
export type QuotesFilters = z.infer<typeof quotesFiltersSchema>;

// What the list/board include at all (per-user view preferences), as opposed to the filter bar.
export const quotesViewOptionsSchema = z.object({
  /** Leave stale quotes out — unless searching, where one specific quote is being looked for. */
  hideStale: z.boolean().optional(),
  /** Also return archived quotes. Needs QUOTE/VIEW_ARCHIVED; ignored server-side otherwise. */
  includeArchived: z.boolean().optional(),
});
export type QuotesViewOptions = z.infer<typeof quotesViewOptionsSchema>;

export const quotesListQuerySchema = listQuerySchema.extend({
  ...quotesFiltersSchema.shape,
  ...quotesViewOptionsSchema.shape,
  sortBy: z.enum(['number', 'eventDate', 'total', 'stage', 'createdAt']).default('createdAt'),
  month: z.number().int().min(1).max(12).optional(),
  year: z.number().int().optional(),
  stageId: quoteStageIdSchema.optional(),
  clientId: z.uuid().optional(),
});
export type QuotesListQuery = z.infer<typeof quotesListQuerySchema>;

export const quotesBoardQuerySchema = quotesFiltersSchema.extend(quotesViewOptionsSchema.shape);
export type QuotesBoardQuery = z.infer<typeof quotesBoardQuerySchema>;

// ── config-driven rates — mach-bar-domain.md §7, shared so preview (FE) = saved (BE) ──
export interface QuoteRatesConfig {
  applyTaxByState: boolean;
  stateSettings: { state: StateValue; taxRate: number }[];
  cardSurchargeRate: number;
}

export interface QuoteRates {
  taxRate: number;
  cardSurchargeRate: number;
}

export interface SavedQuoteRates extends QuoteRates {
  state: StateValue | null;
}

/** The tax rate config assigns to `state` (0 when tax by state is off or the state has none). */
export const configTaxRate = (config: QuoteRatesConfig, state: StateValue | null | undefined) =>
  config.applyTaxByState
    ? (config.stateSettings.find((s) => s.state === state)?.taxRate ?? 0)
    : 0;

/** Whether resolveQuoteRates has to read config: a new quote, or one moved to another state. */
export const needsConfigRates = (
  state: StateValue | null | undefined,
  saved?: SavedQuoteRates | null,
) => !saved || (!!state && state !== saved.state);

// A saved quote keeps its own rates, so config edits never reprice it silently (the user is asked
// instead, see quoteRateDrift). Moving the event to another state is a change to the quote itself,
// so it takes that state's current tax rate; clearing the state is not a move and keeps the saved one.
export function resolveQuoteRates(
  config: QuoteRatesConfig,
  state: StateValue | null | undefined,
  saved?: SavedQuoteRates | null,
): QuoteRates {
  if (!saved) {
    return { taxRate: configTaxRate(config, state), cardSurchargeRate: config.cardSurchargeRate };
  }
  return {
    taxRate: needsConfigRates(state, saved) ? configTaxRate(config, state) : saved.taxRate,
    cardSurchargeRate: saved.cardSurchargeRate,
  };
}

export interface QuoteRateDrift {
  saved: QuoteRates;
  current: QuoteRates;
}

const sameRates = (a: QuoteRates, b: QuoteRates) =>
  a.taxRate === b.taxRate && a.cardSurchargeRate === b.cardSurchargeRate;

/**
 * Config rates that differ from a pending quote's saved ones, for the user to accept or keep.
 * Only rates the quote actually applies count, since the others can't change its total: tax when
 * it was saved with some and config still taxes its state (no state, or tax by state turned off,
 * would read as 0% and offer to drop a tax the quote keeps anyway, see resolveQuoteRates), and
 * card surcharge when it's turned on. A rate that doesn't count stays at
 * its saved value in `current`, so accepting never touches it. Once sent, a quote always keeps its
 * rates, and a difference the user already declined isn't offered again until config changes.
 */
export function quoteRateDrift(
  config: QuoteRatesConfig,
  quote: SavedQuoteRates & {
    stageId: number;
    applyCardSurcharge: boolean;
    declinedRates: QuoteRates | null;
  },
): QuoteRateDrift | null {
  if (quote.stageId !== QUOTE_STAGE.PENDING) return null;
  const saved = { taxRate: quote.taxRate, cardSurchargeRate: quote.cardSurchargeRate };
  const current = {
    taxRate:
      saved.taxRate > 0 && quote.state && config.applyTaxByState
        ? configTaxRate(config, quote.state)
        : saved.taxRate,
    cardSurchargeRate: quote.applyCardSurcharge
      ? config.cardSurchargeRate
      : saved.cardSurchargeRate,
  };
  if (sameRates(saved, current)) return null;
  if (quote.declinedRates && sameRates(quote.declinedRates, current)) return null;
  return { saved, current };
}

export const resolveQuoteRateDriftSchema = z.object({
  id: z.uuid(),
  /** true takes the config rates (repricing the quote); false keeps the saved ones. */
  accept: z.boolean(),
});
export type ResolveQuoteRateDriftInput = z.infer<typeof resolveQuoteRateDriftSchema>;

// ── price cascade — mach-bar-domain.md §7, shared so preview (FE) = saved (BE) = PDF ──
export interface QuoteTotalsInput {
  lines: { subtotal: number }[];
  discountType?: DiscountType | null;
  discountValue?: number | null;
  longDistanceAmount?: number | null;
  taxRate: number;
  applyCardSurcharge?: boolean | null;
  cardSurchargeRate: number;
  depositRate: number;
}

export interface QuoteTotals {
  subtotal: number;
  discountAmount: number;
  longDistanceAmount: number;
  taxRate: number;
  taxAmount: number;
  applyCardSurcharge: boolean;
  cardSurchargeRate: number;
  cardSurchargeAmount: number;
  total: number;
  depositRate: number;
  depositAmount: number;
}

export function computeQuoteTotals(input: QuoteTotalsInput): QuoteTotals {
  const subtotal = input.lines.reduce((sum, line) => sum + line.subtotal, 0);

  const requestedDiscount =
    input.discountType === 'fixed'
      ? Math.round(input.discountValue ?? 0)
      : input.discountType === 'percent'
        ? Math.round(subtotal * (input.discountValue ?? 0))
        : 0;
  const discountAmount = Math.min(Math.max(requestedDiscount, 0), subtotal);

  const longDistanceAmount = Math.round(input.longDistanceAmount ?? 0);

  const base = subtotal - discountAmount + longDistanceAmount;
  const taxAmount = Math.round(base * input.taxRate);
  const taxedTotal = base + taxAmount;
  const applyCardSurcharge = input.applyCardSurcharge ?? false;
  const cardSurchargeAmount = applyCardSurcharge
    ? Math.round(taxedTotal * input.cardSurchargeRate)
    : 0;
  const total = taxedTotal + cardSurchargeAmount;
  const depositAmount = Math.round(total * input.depositRate);

  return {
    subtotal,
    discountAmount,
    longDistanceAmount,
    taxRate: input.taxRate,
    taxAmount,
    applyCardSurcharge,
    cardSurchargeRate: input.cardSurchargeRate,
    cardSurchargeAmount,
    total,
    depositRate: input.depositRate,
    depositAmount,
  };
}
