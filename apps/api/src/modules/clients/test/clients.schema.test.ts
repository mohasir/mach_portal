import { describe, expect, it } from 'vitest';
import { FEATURES } from '@repo/guards';
import {
  CLIENT_DOCUMENT_TYPES,
  CLIENT_DOCUMENT_TYPES_BY_TYPE,
  CLIENT_GENDERS,
  CLIENT_TYPES,
  PHONE_TYPES,
  createClientSchema,
  isAllowedForClientType,
  quoteNewClientSchema,
  updateClientSchema,
  writesTaxData,
} from '@repo/schemas';

const isoDaysFromNow = (days: number) =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

describe('client data contract', () => {
  it('offers the values of the spec', () => {
    expect(CLIENT_TYPES).toEqual(['natural', 'legal']);
    expect(CLIENT_DOCUMENT_TYPES).toEqual(['national_id', 'passport', 'tax_id']);
    expect(CLIENT_DOCUMENT_TYPES_BY_TYPE).toEqual({
      natural: ['national_id', 'passport'],
      legal: ['tax_id'],
    });
    expect(CLIENT_GENDERS).toEqual(['female', 'male', 'other']);
    expect(PHONE_TYPES).toEqual(['mobile', 'home', 'work']);
  });

  it('registers the tax data add-on without requirements', () => {
    expect(FEATURES.clientTaxData).toEqual({ kind: 'addon', requires: [] });
  });

  it('rejects a birth date in the future', () => {
    const result = createClientSchema.safeParse({ name: 'A', birthDate: isoDaysFromNow(2) });
    expect(result.error?.issues[0]?.message).toBe('clients:validation.birthDateFuture');
    expect(createClientSchema.safeParse({ name: 'A', birthDate: '1990-05-01' }).success).toBe(true);
  });

  it('treats a blank field as not provided on create', () => {
    const data = createClientSchema.parse({ name: 'A', lastName: '  ', gender: '', email: '' });
    expect(data.lastName).toBeUndefined();
    expect(data.gender).toBeUndefined();
    expect(data.email).toBeUndefined();
  });

  it('keeps an omitted field and clears a blank one on update', () => {
    const cleared = updateClientSchema.parse({
      name: 'A',
      email: '',
      phone: null,
      lastName: '  ',
      birthDate: '',
      documentType: null,
    });
    expect(cleared).toEqual({
      name: 'A',
      email: null,
      phone: null,
      lastName: null,
      birthDate: null,
      documentType: null,
    });
    expect(updateClientSchema.parse({ name: 'A' })).toStrictEqual({ name: 'A' });
  });

  it('takes type and last name in the new client of a quote, and no document', () => {
    expect(
      quoteNewClientSchema.parse({
        name: 'Ana',
        lastName: 'Pérez',
        clientType: 'natural',
        documentNumber: '1',
      }),
    ).toEqual({ name: 'Ana', lastName: 'Pérez', clientType: 'natural' });
  });

  it('knows which data each client type admits', () => {
    expect(isAllowedForClientType('legal', { lastName: 'x' })).toBe(false);
    expect(isAllowedForClientType('legal', { birthDate: '1990-01-01' })).toBe(false);
    expect(isAllowedForClientType('legal', { gender: 'other' })).toBe(false);
    expect(isAllowedForClientType('legal', { documentType: 'passport' })).toBe(false);
    expect(isAllowedForClientType('natural', { documentType: 'tax_id' })).toBe(false);
    expect(isAllowedForClientType('legal', { lastName: null, documentType: 'tax_id' })).toBe(true);
    expect(isAllowedForClientType('natural', { lastName: 'x', documentType: 'passport' })).toBe(
      true,
    );
  });

  it('knows which writes touch tax data', () => {
    expect(writesTaxData({})).toBe(false);
    expect(writesTaxData({ clientType: 'natural', lastName: 'x' })).toBe(false);
    expect(writesTaxData({ clientType: 'legal' })).toBe(true);
    expect(writesTaxData({ documentNumber: null })).toBe(true);
    expect(writesTaxData({ documentType: 'passport' })).toBe(true);
  });
});
