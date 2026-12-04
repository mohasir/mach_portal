import { z } from 'zod';
import { listQuerySchema } from './pagination';
import {
  clearableValue,
  optionalEmail,
  optionalText,
  optionalValue,
  pastOrTodayDate,
} from './fields';

// Derived on read (not a column): `active` if the client has a confirmed/completed
// quote, else `lead`. See docs/mach-bar-domain.md D3.
export const clientStatusSchema = z.enum(['lead', 'active']);
export type ClientStatus = z.infer<typeof clientStatusSchema>;

export const clientsListQuerySchema = listQuerySchema.extend({
  sortBy: z.enum(['name', 'createdAt']).default('createdAt'),
  nameOnly: z.boolean().optional(),
});
export type ClientsListQuery = z.infer<typeof clientsListQuerySchema>;

export const CLIENT_TYPES = ['natural', 'legal'] as const;
export const clientTypeSchema = z.enum(CLIENT_TYPES);
export type ClientType = z.infer<typeof clientTypeSchema>;

export const CLIENT_DOCUMENT_TYPES = ['national_id', 'passport', 'tax_id'] as const;
export const clientDocumentTypeSchema = z.enum(CLIENT_DOCUMENT_TYPES);
export type ClientDocumentType = z.infer<typeof clientDocumentTypeSchema>;

export const CLIENT_DOCUMENT_TYPES_BY_TYPE: Record<ClientType, readonly ClientDocumentType[]> = {
  natural: ['national_id', 'passport'],
  legal: ['tax_id'],
};

export const CLIENT_GENDERS = ['female', 'male', 'other'] as const;
export const clientGenderSchema = z.enum(CLIENT_GENDERS);
export type ClientGender = z.infer<typeof clientGenderSchema>;

export const PHONE_TYPES = ['mobile', 'home', 'work'] as const;
export const phoneTypeSchema = z.enum(PHONE_TYPES);
export type PhoneType = z.infer<typeof phoneTypeSchema>;

export const CLIENT_NAME_MAX = 120;
export const CLIENT_DOCUMENT_NUMBER_MAX = 40;

const name = z.string().trim().min(1, 'clients:validation.nameRequired').max(CLIENT_NAME_MAX);
const lastName = z.string().max(CLIENT_NAME_MAX);
const documentNumber = z.string().max(CLIENT_DOCUMENT_NUMBER_MAX);
const birthDate = pastOrTodayDate('clients:validation.birthDateFuture');
const email = z.email('clients:validation.emailInvalid');

export const createClientSchema = z.object({
  name,
  clientType: clientTypeSchema.optional(),
  lastName: optionalValue(lastName),
  documentType: optionalValue(clientDocumentTypeSchema),
  documentNumber: optionalValue(documentNumber),
  birthDate: optionalValue(birthDate),
  gender: optionalValue(clientGenderSchema),
  phoneType: optionalValue(phoneTypeSchema),
  phone: optionalText(40),
  email: optionalEmail('clients:validation.emailInvalid'),
  address: optionalText(240),
  notes: optionalText(2000),
});

export const updateClientSchema = z.object({
  name,
  // Only accepted to be compared: the type of a client never changes.
  clientType: clientTypeSchema.optional(),
  lastName: clearableValue(lastName),
  documentType: clearableValue(clientDocumentTypeSchema),
  documentNumber: clearableValue(documentNumber),
  birthDate: clearableValue(birthDate),
  gender: clearableValue(clientGenderSchema),
  phoneType: clearableValue(phoneTypeSchema),
  phone: clearableValue(z.string().max(40)),
  email: clearableValue(email),
  address: clearableValue(z.string().max(240)),
  notes: clearableValue(z.string().max(2000)),
});

export type CreateClientInput = z.infer<typeof createClientSchema>;
export type UpdateClientInput = z.infer<typeof updateClientSchema>;

export interface ClientWriteFields {
  clientType?: ClientType | null;
  lastName?: string | null;
  documentType?: ClientDocumentType | null;
  documentNumber?: string | null;
  birthDate?: string | null;
  gender?: ClientGender | null;
}

/** Whether a client of the given type may hold this data. */
export function isAllowedForClientType(type: ClientType, data: ClientWriteFields): boolean {
  if (data.documentType && !CLIENT_DOCUMENT_TYPES_BY_TYPE[type].includes(data.documentType)) {
    return false;
  }
  return type === 'natural' || (!data.lastName && !data.birthDate && !data.gender);
}

/** Whether the write needs the client tax data add-on. Clearing a document counts too. */
export function writesTaxData(data: ClientWriteFields): boolean {
  return (
    data.clientType === 'legal' ||
    data.documentType !== undefined ||
    data.documentNumber !== undefined
  );
}
