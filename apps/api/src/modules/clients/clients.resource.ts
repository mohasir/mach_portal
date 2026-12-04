import type { ClientStatus } from '@repo/schemas';
import { clients } from '../../db/schema';

export const publicClientColumns = {
  id: clients.id,
  clientType: clients.clientType,
  name: clients.name,
  lastName: clients.lastName,
  fullName: clients.fullName,
  documentType: clients.documentType,
  documentNumber: clients.documentNumber,
  birthDate: clients.birthDate,
  gender: clients.gender,
  phoneType: clients.phoneType,
  phone: clients.phone,
  email: clients.email,
  address: clients.address,
  notes: clients.notes,
  createdAt: clients.createdAt,
} as const;

export type PublicClient = Pick<typeof clients.$inferSelect, keyof typeof publicClientColumns>;

// `status` is derived (docs/mach-bar-domain.md D3), not a column; the repository
// computes it so the output shape stays stable.
export type ClientWithStatus = PublicClient & { status: ClientStatus };

export const clientResource = (client: ClientWithStatus) => ({
  id: client.id,
  clientType: client.clientType,
  name: client.name,
  lastName: client.lastName,
  fullName: client.fullName,
  documentType: client.documentType,
  documentNumber: client.documentNumber,
  birthDate: client.birthDate,
  gender: client.gender,
  phoneType: client.phoneType,
  phone: client.phone,
  email: client.email,
  address: client.address,
  notes: client.notes,
  status: client.status,
  createdAt: client.createdAt,
});

export const clientCollectionResource = (rows: ClientWithStatus[]) => rows.map(clientResource);

export type ClientResource = ReturnType<typeof clientResource>;
