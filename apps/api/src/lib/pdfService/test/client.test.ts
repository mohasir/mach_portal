import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateQuotePdf, PDF_SERVICE_TIMEOUT_MS } from '../client';
import type { QuotePdfRequest } from '../types';

const payload = {} as QuotePdfRequest;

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
});
