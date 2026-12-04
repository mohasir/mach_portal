import { TRPCError } from '@trpc/server';
import {
  isAllowedForClientType,
  writesTaxData,
  type ClientType,
  type ClientWriteFields,
} from '@repo/schemas';
import { featureNotEnabled } from '../../core/trpc/requireFeature';
import { AppError, ErrorCodes, type ErrorCode } from '../../lib/errors';

const badRequest = (code: ErrorCode) =>
  new TRPCError({ code: 'BAD_REQUEST', cause: new AppError(code) });

/** What a client write may carry. `storedType` is given when the client already exists. */
export function assertClientWrite(
  { clientType, ...data }: ClientWriteFields,
  { storedType, taxData }: { storedType?: ClientType; taxData: boolean },
): void {
  if (storedType && clientType && clientType !== storedType) {
    throw badRequest(ErrorCodes.client.TYPE_IMMUTABLE);
  }
  if (!taxData && writesTaxData(storedType ? data : { ...data, clientType })) {
    throw featureNotEnabled('clientTaxData');
  }
  if (!isAllowedForClientType(storedType ?? clientType ?? 'natural', data)) {
    throw badRequest(ErrorCodes.client.FIELD_NOT_ALLOWED);
  }
}
