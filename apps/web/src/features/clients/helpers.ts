import dayjs from 'dayjs';
import {
  CLIENT_DOCUMENT_TYPES_BY_TYPE,
  type ClientStatus,
  type ClientType,
  type CreateClientInput,
  type UpdateClientInput,
} from '@repo/schemas';
import type { Client, ClientFormValues } from './types';

export const CLIENT_STATUS_COLORS: Record<ClientStatus, string> = {
  lead: 'default',
  active: 'green',
};

export type ClientDetailTabKey = 'quotes' | 'events';

export function visibleClientTabs(active: { quotes: boolean; events: boolean }) {
  const keys: ClientDetailTabKey[] = [];
  if (active.quotes) keys.push('quotes');
  if (active.events) keys.push('events');
  return keys;
}

export function toClientFormValues(client?: Client): ClientFormValues {
  if (!client) return { clientType: 'natural' };
  return {
    clientType: client.clientType,
    name: client.name,
    lastName: client.lastName ?? undefined,
    documentType: client.documentType ?? undefined,
    documentNumber: client.documentNumber ?? undefined,
    birthDate: client.birthDate ? dayjs(client.birthDate) : undefined,
    gender: client.gender ?? undefined,
    phoneType: client.phoneType ?? undefined,
    phone: client.phone ?? undefined,
    email: client.email ?? undefined,
    address: client.address ?? undefined,
    notes: client.notes ?? undefined,
  };
}

interface PayloadOptions {
  /** The stored type on edit; the chosen one on create. */
  clientType: ClientType;
  taxData: boolean;
}

/**
 * What the form sends. Fields the type or the add-on do not allow are left out, so the API keeps
 * what is stored; on edit a field left blank is sent as null, which clears it.
 */
export function toClientPayload(
  values: ClientFormValues,
  options: PayloadOptions & { mode: 'create' },
): CreateClientInput;
export function toClientPayload(
  values: ClientFormValues,
  options: PayloadOptions & { mode: 'edit' },
): UpdateClientInput;
export function toClientPayload(
  values: ClientFormValues,
  { mode, clientType, taxData }: PayloadOptions & { mode: 'create' | 'edit' },
) {
  const natural = clientType === 'natural';
  const documentType =
    values.documentType && CLIENT_DOCUMENT_TYPES_BY_TYPE[clientType].includes(values.documentType)
      ? values.documentType
      : undefined;
  const fields = {
    ...(natural && {
      lastName: values.lastName,
      birthDate: values.birthDate?.format('YYYY-MM-DD'),
      gender: values.gender,
    }),
    ...(taxData && { documentType, documentNumber: values.documentNumber }),
    phoneType: values.phoneType,
    phone: values.phone,
    email: values.email,
    address: values.address,
    notes: values.notes,
  };
  const entries = Object.entries(fields).map(([key, value]) => [
    key,
    typeof value === 'string' ? value.trim() || undefined : value,
  ]);

  return {
    ...(mode === 'create' && taxData && { clientType }),
    name: values.name?.trim() ?? '',
    ...Object.fromEntries(
      mode === 'create'
        ? entries.filter(([, value]) => value !== undefined)
        : entries.map(([key, value]) => [key, value ?? null]),
    ),
  };
}
