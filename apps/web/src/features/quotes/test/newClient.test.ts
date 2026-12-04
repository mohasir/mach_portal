import { describe, expect, it } from 'vitest';
import { newClientName, toNewClientPayload } from '../helpers';
import type { NewClientDraft } from '../quotes.store';

const DRAFT: NewClientDraft = {
  clientType: 'natural',
  name: ' Ana ',
  lastName: ' Pérez ',
  phone: '',
  email: '',
};

describe('new client of a quote', () => {
  it('sends the last name of a natural client and leaves the default type out', () => {
    expect(toNewClientPayload(DRAFT)).toStrictEqual({
      name: 'Ana',
      lastName: 'Pérez',
      phone: undefined,
      email: undefined,
    });
  });

  it('omits a blank last name', () => {
    expect(toNewClientPayload({ ...DRAFT, lastName: '  ' })).not.toHaveProperty('lastName');
  });

  it('sends the type of a legal client and no last name', () => {
    const payload = toNewClientPayload({ ...DRAFT, clientType: 'legal', name: 'Sol C.A.' });
    expect(payload).toHaveProperty('clientType', 'legal');
    expect(payload).not.toHaveProperty('lastName');
  });

  it('names a natural client in full and a legal one by its business name', () => {
    expect(newClientName(DRAFT)).toBe('Ana Pérez');
    expect(newClientName({ ...DRAFT, lastName: '' })).toBe('Ana');
    expect(newClientName({ ...DRAFT, clientType: 'legal', name: 'Sol C.A.' })).toBe('Sol C.A.');
    expect(newClientName(null)).toBe('');
  });
});
