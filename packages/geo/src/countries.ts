export type CountryCode = 'US' | 'NI';

export interface LevelName {
  es: string;
  en: string;
}

export interface Country {
  code: CountryCode;
  levels: [LevelName, LevelName];
  dialCode: string;
  // One dot per digit of a national number.
  phoneMask: string;
}

export const COUNTRIES: Record<CountryCode, Country> = {
  US: {
    code: 'US',
    dialCode: '1',
    phoneMask: '(...) ...-....',
    levels: [
      { es: 'estado', en: 'state' },
      { es: 'ciudad', en: 'city' },
    ],
  },
  NI: {
    code: 'NI',
    dialCode: '505',
    phoneMask: '....-....',
    levels: [
      { es: 'departamento', en: 'department' },
      { es: 'municipio', en: 'municipality' },
    ],
  },
};

export function getCountry(code: string): Country | undefined {
  return Object.hasOwn(COUNTRIES, code) ? COUNTRIES[code as CountryCode] : undefined;
}
