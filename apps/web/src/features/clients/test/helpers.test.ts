import dayjs from 'dayjs';
import { CLIENT_DOCUMENT_TYPES, CLIENT_GENDERS, CLIENT_TYPES, PHONE_TYPES } from '@repo/schemas';
import en from '@/locales/en/clients.json';
import es from '@/locales/es/clients.json';
import { toClientPayload, visibleClientTabs } from '../helpers';
import type { ClientFormValues } from '../types';
import { describe, expect, it } from 'vitest';

describe('visibleClientTabs', () => {
  it('shows both tabs with both modules active', () => {
    expect(visibleClientTabs({ quotes: true, events: true })).toEqual(['quotes', 'events']);
  });

  it('hides the quotes tab without quotes', () => {
    expect(visibleClientTabs({ quotes: false, events: true })).toEqual(['events']);
  });

  it('hides the events tab without events', () => {
    expect(visibleClientTabs({ quotes: true, events: false })).toEqual(['quotes']);
  });

  it('shows no tabs in a core-only organization', () => {
    expect(visibleClientTabs({ quotes: false, events: false })).toEqual([]);
  });
});

const FILLED: ClientFormValues = {
  clientType: 'natural',
  name: ' Ana ',
  lastName: 'Pérez',
  documentType: 'passport',
  documentNumber: 'P-1',
  birthDate: dayjs('1990-05-01'),
  gender: 'female',
  phoneType: 'mobile',
  email: '',
};

describe('toClientPayload', () => {
  it('sends everything a natural client holds, leaving blanks out on create', () => {
    expect(
      toClientPayload(FILLED, { mode: 'create', clientType: 'natural', taxData: true }),
    ).toStrictEqual({
      clientType: 'natural',
      name: 'Ana',
      lastName: 'Pérez',
      documentType: 'passport',
      documentNumber: 'P-1',
      birthDate: '1990-05-01',
      gender: 'female',
      phoneType: 'mobile',
    });
  });

  it.each(['create', 'edit'] as const)('sends no tax data without the add-on (%s)', (mode) => {
    const options = { clientType: 'natural', taxData: false } as const;
    const payload =
      mode === 'create'
        ? toClientPayload(FILLED, { ...options, mode })
        : toClientPayload(FILLED, { ...options, mode });
    for (const key of ['clientType', 'documentType', 'documentNumber']) {
      expect(payload).not.toHaveProperty(key);
    }
    expect(payload).toHaveProperty('lastName', 'Pérez');
  });

  it('sends no personal data of a natural person for a legal client', () => {
    const payload = toClientPayload(
      { ...FILLED, documentType: 'tax_id' },
      { mode: 'edit', clientType: 'legal', taxData: true },
    );
    for (const key of ['clientType', 'lastName', 'birthDate', 'gender']) {
      expect(payload).not.toHaveProperty(key);
    }
    expect(payload).toHaveProperty('documentType', 'tax_id');
  });

  it('drops a document type that belongs to the other client type', () => {
    expect(
      toClientPayload(FILLED, { mode: 'create', clientType: 'legal', taxData: true }),
    ).not.toHaveProperty('documentType');
  });

  it('clears on edit what was left blank', () => {
    expect(
      toClientPayload({ name: 'Ana' }, { mode: 'edit', clientType: 'natural', taxData: true }),
    ).toStrictEqual({
      name: 'Ana',
      lastName: null,
      documentType: null,
      documentNumber: null,
      birthDate: null,
      gender: null,
      phoneType: null,
      phone: null,
      email: null,
      address: null,
      notes: null,
    });
  });
});

describe('client labels', () => {
  it.each([es, en])('names every option in both languages', (locale) => {
    for (const type of CLIENT_TYPES) expect(locale.clientTypes[type]).toBeTruthy();
    for (const type of CLIENT_DOCUMENT_TYPES) expect(locale.documentTypes[type]).toBeTruthy();
    for (const gender of CLIENT_GENDERS) expect(locale.genders[gender]).toBeTruthy();
    for (const type of PHONE_TYPES) expect(locale.phoneTypes[type]).toBeTruthy();
    expect(locale.validation.birthDateFuture).toBeTruthy();
  });
});
