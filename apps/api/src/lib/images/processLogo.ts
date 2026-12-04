import { BRAND_LOGO_MAX_SIZE_BYTES } from '@repo/schemas';
import { IMAGE_ALLOWED_FORMATS, IMAGE_MAX_INPUT_PIXELS, InvalidImageError } from './processImage';

export const BRAND_LOGO_MAX_SIDE = 800;

export class LogoTooLargeError extends Error {
  constructor() {
    super('The converted logo exceeds the size limit');
    this.name = 'LogoTooLargeError';
  }
}

// PNG keeps transparency. The PDF service rejects heavier files, so the limit applies to the
// converted logo and not only to the upload.
export async function processLogo(input: Buffer): Promise<Buffer> {
  const { default: sharp } = await import('sharp');
  let output: Buffer;
  try {
    const { format } = await sharp(input, { limitInputPixels: IMAGE_MAX_INPUT_PIXELS }).metadata();
    if (!format || !IMAGE_ALLOWED_FORMATS.includes(format)) {
      throw new Error(`Image format ${format ?? 'unknown'} is not allowed`);
    }
    output = await sharp(input, { limitInputPixels: IMAGE_MAX_INPUT_PIXELS, failOn: 'truncated' })
      .autoOrient()
      .resize({
        width: BRAND_LOGO_MAX_SIDE,
        height: BRAND_LOGO_MAX_SIDE,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .png()
      .toBuffer();
  } catch (error) {
    throw new InvalidImageError(error);
  }
  if (output.length > BRAND_LOGO_MAX_SIZE_BYTES) throw new LogoTooLargeError();
  return output;
}
