'use client';
import { useState } from 'react';
import type { AppLocale, UpdateUserPreferencesInput } from '@repo/schemas';
import i18n from '@/lib/i18n/config';
import { useLocaleStore } from '@/lib/stores/locale.store';
import { useTimeFormatStore } from '@/lib/stores/timeFormat.store';
import { changePreferences } from '../helpers';
import { useUpdateUserPreferences } from './useUserPreferences';

// Translations are bundled, so switching is near-instant; a floor keeps the full-screen overlay
// from reading as a flicker.
const MIN_LOCALE_SWITCH_MS = 400;

// `persist` is false where there is no active organization: preferences are stored per tenant, so
// the change stays on this browser.
export function useChangePreferences({ persist = true }: { persist?: boolean } = {}) {
  const { updateUserPreferences, isPending } = useUpdateUserPreferences();
  const currentLocale = useLocaleStore((s) => s.locale);
  const setLocale = useLocaleStore((s) => s.setLocale);
  const setTimeFormat = useTimeFormatStore((s) => s.setTimeFormat);
  const [switchingLocale, setSwitchingLocale] = useState(false);

  const applyLocale = async (locale: AppLocale) => {
    await Promise.all([
      i18n.changeLanguage(locale),
      new Promise((resolve) => setTimeout(resolve, MIN_LOCALE_SWITCH_MS)),
    ]);
    setLocale(locale);
  };

  // Resolves to false when saving failed; the mutation already reported the error.
  const change = async (input: UpdateUserPreferencesInput) => {
    if (input.locale && input.locale !== currentLocale) setSwitchingLocale(true);
    try {
      await changePreferences(input, {
        currentLocale,
        save: persist ? updateUserPreferences : undefined,
        applyLocale,
        applyTimeFormat: setTimeFormat,
      });
      return true;
    } catch {
      return false;
    } finally {
      setSwitchingLocale(false);
    }
  };

  return { change, switchingLocale, isPending };
}
