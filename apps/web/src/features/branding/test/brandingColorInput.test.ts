import { BRAND_DEFAULT_COLORS } from '@repo/schemas';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BrandingColorInput } from '../components/BrandingColorInput';

describe('BrandingColorInput without a color', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the PDF default without AntD warning about its alpha', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    const html = renderToString(
      createElement(BrandingColorInput, { fallback: BRAND_DEFAULT_COLORS.colorPrimary }),
    );

    expect(error.mock.calls.flat().join(' ')).not.toContain('disabledAlpha');
    expect(html).toContain('rgb(31,41,55)');
  });
});
