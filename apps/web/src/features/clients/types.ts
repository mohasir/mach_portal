import type { Dayjs } from 'dayjs';
import type { ClientDocumentType, ClientGender, ClientType, PhoneType } from '@repo/schemas';
import type { RouterOutputs } from '@/lib/trpc/types';

/** Entidad Client inferida del output del router tRPC. No se declara a mano. */
export type Client = RouterOutputs['clients']['list']['items'][number];
export type ClientDetail = RouterOutputs['clients']['getById'];

export interface ClientFormValues {
  clientType?: ClientType;
  name?: string;
  lastName?: string;
  documentType?: ClientDocumentType;
  documentNumber?: string;
  birthDate?: Dayjs | null;
  gender?: ClientGender;
  phoneType?: PhoneType;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
}
