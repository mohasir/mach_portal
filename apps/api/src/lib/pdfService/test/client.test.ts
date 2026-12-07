import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateInvoicePdf, generateQuotePdf, PDF_SERVICE_TIMEOUT_MS } from '../client';
import type { InvoicePdfRequest, QuotePdfRequest } from '../types';

const payload = {} as QuotePdfRequest;
const invoicePayload = {} as InvoicePdfRequest;

describe('generateQuotePdf', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('gives up after the timeout', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    const fetchMock = vi.fn(async () => Response.json({ url: 'u', key: 'k' }));
    vi.stubGlobal('fetch', fetchMock);

    await generateQuotePdf(payload);

    expect(PDF_SERVICE_TIMEOUT_MS).toBe(30_000);
    expect(timeout).toHaveBeenCalledWith(30_000);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ signal: timeout.mock.results[0]!.value }),
    );
  });

  it('reports an abort as a failed request', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new DOMException('timed out', 'TimeoutError')),
    );
    await expect(generateQuotePdf(payload)).rejects.toThrow(
      'pdf service request failed: timed out',
    );
  });

  it('sends invoices with the same timeout and reports an abort the same way', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    const fetchMock = vi.fn(async () => Response.json({ url: 'u', key: 'k' }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(generateInvoicePdf(invoicePayload)).resolves.toEqual({ url: 'u', key: 'k' });
    expect(timeout).toHaveBeenCalledWith(PDF_SERVICE_TIMEOUT_MS);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new DOMException('timed out', 'TimeoutError')),
    );
    await expect(generateInvoicePdf(invoicePayload)).rejects.toThrow(
      'pdf service request failed: timed out',
    );
  });
});
