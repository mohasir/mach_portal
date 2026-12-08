import { randomUUID } from 'node:crypto';
import { runInBackground } from '../background';
import { AppError, ErrorCodes } from '../errors';
import { LogoTooLargeError, processLogo } from '../images/processLogo';
import { InvalidImageError } from '../images/processImage';
import { getStorageProvider } from '../storage';

export type BrandLogo = { logoUrl: string; logoKey: string } | { logoUrl: null; logoKey: null };

type Commit<T> = (logo: BrandLogo) => Promise<{ previousKey: string | null; result: T }>;

const deleteInBackground = (key: string) =>
  runInBackground('storage delete failed', () => getStorageProvider().delete(key));

// `image: null` removes the logo. The image is converted and uploaded with no transaction open;
// `commit` stores the keys in the caller's own transaction and reports the key it replaced, whose
// file is deleted only once that has committed.
export async function swapBrandLogo<T>(
  tenantId: string,
  image: Buffer | null,
  commit: Commit<T>,
): Promise<T> {
  const logo = image ? await uploadLogo(tenantId, image) : { logoUrl: null, logoKey: null };
  try {
    const { previousKey, result } = await commit(logo);
    if (previousKey) deleteInBackground(previousKey);
    return result;
  } catch (error) {
    if (logo.logoKey) deleteInBackground(logo.logoKey);
    throw error;
  }
}

async function uploadLogo(tenantId: string, image: Buffer) {
  const png = await processLogo(image).catch((error: unknown) => {
    if (error instanceof InvalidImageError) throw new AppError(ErrorCodes.branding.INVALID_LOGO);
    if (error instanceof LogoTooLargeError) throw new AppError(ErrorCodes.branding.LOGO_TOO_LARGE);
    throw error;
  });
  // A new key per upload: the PDF service caches logos by URL.
  const key = `tenant/${tenantId}/brand/${randomUUID()}.png`;
  const { url } = await getStorageProvider().upload({ key, body: png, contentType: 'image/png' });
  return { logoUrl: url, logoKey: key };
}
