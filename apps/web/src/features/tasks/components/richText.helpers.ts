const SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i;
const ALLOWED_LINK_RE = /^(https?:|mailto:)/i;
const IMG_TAG_RE = /<img\b[^>]*>/gi;
const SRC_RE = /\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')/i;

export const normalizeLinkUrl = (input: string) => {
  const url = input.trim();
  return SCHEME_RE.test(url) ? url : `https://${url}`;
};

// Same rule the API enforces on link marks; keeping the editor inside it avoids saves that fail.
export const isAllowedLinkUrl = (url: string) => ALLOWED_LINK_RE.test(url);

// Pasted HTML (web pages, Docs, mail) can carry images from anywhere; the API only accepts the
// ones served from its own storage, so the rest are dropped instead of failing the whole save.
export function stripForeignImages(html: string, allowedPrefix: string) {
  return html.replace(IMG_TAG_RE, (tag) => {
    const match = SRC_RE.exec(tag);
    const src = match?.[1] ?? match?.[2] ?? '';
    return src.startsWith(allowedPrefix) ? tag : '';
  });
}
