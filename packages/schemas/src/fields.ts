import { z } from 'zod';

// A blank/whitespace-only string means "not provided" → undefined (stored null);
// otherwise the value is trimmed. Shared by optional free-text domain fields.
const blankToUndefined = (v: unknown) =>
  typeof v === 'string' ? (v.trim() === '' ? undefined : v.trim()) : v;

export const optionalText = (max: number) =>
  z.preprocess(blankToUndefined, z.string().max(max).optional());

export const optionalEmail = (message: string) =>
  z.preprocess(blankToUndefined, z.email(message).optional());

export const optionalValue = <T extends z.ZodType>(schema: T) =>
  z.preprocess(blankToUndefined, schema.optional());

// For updates: an omitted field keeps the stored value, a blank or null one clears it.
const blankToNull = (v: unknown) =>
  typeof v === 'string' ? (v.trim() === '' ? null : v.trim()) : v;

export const clearableValue = <T extends z.ZodType>(schema: T) =>
  z.preprocess(blankToNull, schema.nullable().optional());

// The latest calendar date anywhere on Earth (UTC+14). Schemas run on both the client and the
// server, which can sit in different zones, so "not in the future" is judged against the date no
// user can be ahead of. The web's date pickers still block days after the user's own today.
const latestTodayIso = () =>
  new Date(Date.now() + 14 * 60 * 60 * 1000).toISOString().slice(0, 10);

export const pastOrTodayDate = (message: string) =>
  z.iso.date().refine((date) => date <= latestTodayIso(), message);

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

// Free hex color (picked via a ColorPicker) — shared by any admin-editable color field
// (e.g. quote stages, event types), since these are admin-authored data, not component colors.
export const hexColor = (message: string) => z.string().regex(HEX_COLOR_RE, message);
