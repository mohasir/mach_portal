import { env } from '../../env';
import type { InvoicePdfRequest, QuotePdfRequest, QuotePdfResponse } from './types';

export const PDF_SERVICE_TIMEOUT_MS = 30_000;

async function requestPdf(payload: QuotePdfRequest | InvoicePdfRequest): Promise<QuotePdfResponse> {
  let res: Response;
  try {
    res = await fetch(env.PDF_SERVICE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Api-Key': env.PDF_SERVICE_API_KEY },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(PDF_SERVICE_TIMEOUT_MS),
    });
  } catch (err) {
    throw new Error(`pdf service request failed: ${(err as Error).message}`);
  }

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`pdf service responded ${res.status}: ${body}`);
  }

  return res.json();
}

export const generateQuotePdf = (payload: QuotePdfRequest) => requestPdf(payload);
export const generateInvoicePdf = (payload: InvoicePdfRequest) => requestPdf(payload);
