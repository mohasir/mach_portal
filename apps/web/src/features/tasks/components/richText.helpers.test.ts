import { describe, expect, it } from 'vitest';
import { isAllowedLinkUrl, normalizeLinkUrl, stripForeignImages } from './richText.helpers';

describe('normalizeLinkUrl', () => {
  it('adds https:// when the scheme is missing', () => {
    expect(normalizeLinkUrl('example.com/a')).toBe('https://example.com/a');
    expect(normalizeLinkUrl(' www.x.com ')).toBe('https://www.x.com');
  });
  it('keeps urls that already have a scheme', () => {
    expect(normalizeLinkUrl('http://a.com')).toBe('http://a.com');
    expect(normalizeLinkUrl('mailto:a@b.com')).toBe('mailto:a@b.com');
  });
});

describe('isAllowedLinkUrl', () => {
  it('accepts http, https and mailto only', () => {
    expect(isAllowedLinkUrl('https://a.com')).toBe(true);
    expect(isAllowedLinkUrl('HTTP://a.com')).toBe(true);
    expect(isAllowedLinkUrl('mailto:a@b.com')).toBe(true);
    for (const bad of ['javascript:alert(1)', 'tel:123', 'ftp://a.com', '#anchor', '/relative']) {
      expect(isAllowedLinkUrl(bad)).toBe(false);
    }
  });
});

describe('stripForeignImages', () => {
  const prefix = 'https://cdn.example/';
  it('keeps images served from the storage prefix', () => {
    const html = '<p>a</p><img src="https://cdn.example/tasks/1.png" alt="x">';
    expect(stripForeignImages(html, prefix)).toBe(html);
  });
  it('removes images from other origins and data uris, keeping the rest', () => {
    const html =
      '<p>a</p><img src="https://elsewhere.com/p.png"><img src=\'data:image/png;base64,AAA\'><p>b</p>';
    expect(stripForeignImages(html, prefix)).toBe('<p>a</p><p>b</p>');
  });
  it('removes images with no src', () => {
    expect(stripForeignImages('<img alt="x"><p>b</p>', prefix)).toBe('<p>b</p>');
  });
});
