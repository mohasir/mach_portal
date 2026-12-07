import { COUNTRIES, type CountryCode } from './countries';

const nationalDigits = (mask: string) => mask.split('.').length - 1;

const applyMask = (mask: string, digits: string) => {
  let next = 0;
  return mask.replace(/\./g, () => digits[next++]!);
};

// The supported country whose prefix and length a "+<digits>" number has.
const countryOf = (value: string) =>
  /^\+\d+$/.test(value)
    ? Object.values(COUNTRIES).find(
        ({ dialCode, phoneMask }) =>
          value.startsWith(`+${dialCode}`) &&
          value.length === 1 + dialCode.length + nationalDigits(phoneMask),
      )
    : undefined;

/** "+<prefix> <national mask>" for a stored number of a supported country; otherwise as written. */
export function formatPhone(value: string): string {
  const country = countryOf(value);
  if (!country) return value;
  const national = value.slice(1 + country.dialCode.length);
  return `+${country.dialCode} ${applyMask(country.phoneMask, national)}`;
}

/**
 * A free-text number as "+<digits>", reading one without prefix as a number of `country`.
 * Anything that does not fit a supported country is returned as written.
 */
export function toE164(value: string, country: CountryCode): string {
  const text = value.trim();
  if (!/^\+?[\d\s().-]+$/.test(text)) return value;
  const digits = text.replace(/\D/g, '');
  const { dialCode, phoneMask } = COUNTRIES[country];
  const isNational = !text.startsWith('+') && digits.length === nationalDigits(phoneMask);
  const candidate = `+${isNational ? dialCode : ''}${digits}`;
  return countryOf(candidate) ? candidate : value;
}

/** A prefix with no number after it, which a phone field holds before anything is typed. */
export const isDialCodeOnly = (value: string): boolean =>
  Object.values(COUNTRIES).some(({ dialCode }) => value.replace(/\D/g, '') === dialCode);
