import { isPeriodStart } from '@repo/schemas';
import type { BillingPeriod, QuoteLineInput, QuoteLineSelectionInput } from '@repo/schemas';
import type { QuotesRepository } from './quotes.repository';

export type CatalogContext = Awaited<ReturnType<QuotesRepository['loadCatalogContext']>>;

// Shared by quotes.service.ts (full line validation on create/update) and
// events.service.ts (selections-only edits after approval, mach-bar-domain.md D17) — both
// entry points into quote_line_options must enforce the same maxSelect/active-option rules.
export function validateLineSelections(
  productId: string,
  selections: QuoteLineSelectionInput[],
  ctx: CatalogContext,
  // Options the line already holds: they may stay even if no longer offered.
  keptOptionIds: ReadonlySet<string> = new Set(),
): boolean {
  for (const selection of selections) {
    const group = ctx.groups.find(
      (g) => g.id === selection.optionGroupId && g.productId === productId,
    );
    if (!group) return false;
    if (!group.isActive) {
      const onlyKept = selection.optionIds.every(
        (id) =>
          keptOptionIds.has(id) &&
          ctx.options.some((o) => o.id === id && o.optionGroupId === group.id),
      );
      if (!onlyKept) return false;
      continue;
    }

    if (group.selectionType === 'included') {
      if (selection.optionIds.length > 0) return false;
      continue;
    }
    if (group.maxSelect != null && selection.optionIds.length > group.maxSelect) return false;

    for (const optionId of selection.optionIds) {
      const option = ctx.options.find((o) => o.id === optionId && o.optionGroupId === group.id);
      if (!option || (!option.isActive && !keptOptionIds.has(optionId))) return false;
    }
  }
  return true;
}

type LineShape = {
  productId: string;
  quantity: number;
  subtotal: number;
  uomId?: string;
  periodStart?: string | null;
};

// Order-insensitive identity of a line: its values, its unit, its period and the set of chosen options.
// Groups with no chosen option are dropped because a stored line cannot represent them.
function lineKey(
  line: LineShape,
  selections: ReadonlyArray<{ optionGroupId: string; optionIds: readonly string[] }>,
): string {
  const picked = selections
    .flatMap((s) => s.optionIds.map((optionId) => `${s.optionGroupId}:${optionId}`))
    .sort();
  return JSON.stringify([
    line.productId,
    line.uomId,
    line.quantity,
    line.subtotal,
    line.periodStart ?? null,
    picked,
  ]);
}

// For each submitted line, the stored line it resends unchanged, if any. Matching is a multiset:
// each stored line backs at most one submitted line. A submitted line without a unit is read in
// the product's current one, so a line that would silently switch unit does not match.
export function matchStoredLines<
  S extends LineShape & { selections: QuoteLineInput['selections'] },
>(
  submitted: readonly QuoteLineInput[],
  stored: readonly S[],
  currentUnits: ReadonlyMap<string, string>,
): (S | undefined)[] {
  const available = new Map<string, S[]>();
  for (const line of stored) {
    const key = lineKey(line, line.selections);
    available.set(key, [...(available.get(key) ?? []), line]);
  }
  return submitted.map((line) => {
    const key = lineKey(
      { ...line, uomId: line.uomId ?? currentUnits.get(line.productId) },
      line.selections,
    );
    return available.get(key)?.shift();
  });
}

// The options each edited line may keep: those of the stored line it replaces. Each stored line
// backs at most one edited line, so an added line gets none.
export function keptOptionIdsByLine(
  edited: readonly QuoteLineInput[],
  replaced: ReadonlyArray<{ productId: string; selections: QuoteLineInput['selections'] }>,
): ReadonlySet<string>[] {
  const available = [...replaced];
  return edited.map((line) => {
    const index = available.findIndex((stored) => stored.productId === line.productId);
    const [stored] = index < 0 ? [] : available.splice(index, 1);
    return new Set(stored?.selections.flatMap((s) => s.optionIds) ?? []);
  });
}

export type LinePeriod = { periodType: BillingPeriod | null; periodStart: string | null };
export type LinePeriodsResult =
  { ok: true; periods: LinePeriod[] } | { ok: false; code: 'required' | 'invalid' };

// The period each submitted line is saved with. A line resent unchanged keeps what it stored,
// whatever the product or the add-on say now; any other line takes the periodicity of its product,
// which only applies while the add-on is on.
export function resolveLinePeriods(
  lines: readonly QuoteLineInput[],
  matches: ReadonlyArray<{ periodType: string | null; periodStart: string | null } | undefined>,
  productPeriods: ReadonlyMap<string, BillingPeriod | null>,
  recurringActive: boolean,
): LinePeriodsResult {
  const periods: LinePeriod[] = [];
  for (const [index, line] of lines.entries()) {
    const stored = matches[index];
    if (stored) {
      periods.push({
        periodType: stored.periodType as BillingPeriod | null,
        periodStart: stored.periodStart,
      });
      continue;
    }
    const type = recurringActive ? (productPeriods.get(line.productId) ?? null) : null;
    if (!type) {
      if (line.periodStart) return { ok: false, code: 'invalid' };
      periods.push({ periodType: null, periodStart: null });
      continue;
    }
    if (!line.periodStart) return { ok: false, code: 'required' };
    if (!isPeriodStart(type, line.periodStart)) return { ok: false, code: 'invalid' };
    periods.push({ periodType: type, periodStart: line.periodStart });
  }
  return { ok: true, periods };
}
