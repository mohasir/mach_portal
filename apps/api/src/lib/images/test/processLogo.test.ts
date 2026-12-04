import { randomBytes } from 'node:crypto';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { LogoTooLargeError, processLogo } from '../processLogo';
import { IMAGE_MAX_INPUT_PIXELS, InvalidImageError } from '../processImage';

const blank = (width: number, height: number, channels: 3 | 4) =>
  sharp({
    create: { width, height, channels, background: { r: 10, g: 120, b: 200, alpha: 0.5 } },
  });

describe('processLogo', () => {
  it('keeps transparency and fits a PNG inside the maximum side', async () => {
    const output = await processLogo(await blank(1600, 400, 4).png().toBuffer());
    const meta = await sharp(output).metadata();
    expect(meta).toMatchObject({ format: 'png', width: 800, height: 200, hasAlpha: true });
  });

  it('turns a JPEG into PNG', async () => {
    const output = await processLogo(await blank(200, 100, 3).jpeg().toBuffer());
    expect((await sharp(output).metadata()).format).toBe('png');
  });

  it.each([
    ['an SVG', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>')],
    ['random bytes', Buffer.from('not an image')],
  ])('rejects %s', async (_name, input) => {
    await expect(processLogo(input)).rejects.toBeInstanceOf(InvalidImageError);
  });

  it('rejects an image above the pixel limit', async () => {
    const side = Math.ceil(Math.sqrt(IMAGE_MAX_INPUT_PIXELS)) + 1;
    const huge = await blank(side, side, 3).png().toBuffer();
    await expect(processLogo(huge)).rejects.toBeInstanceOf(InvalidImageError);
  });

  // A photo-like WebP is small as input and far heavier as PNG.
  it('rejects a logo that is too heavy once converted', async () => {
    const noise = await sharp(randomBytes(800 * 800 * 4), {
      raw: { width: 800, height: 800, channels: 4 },
    })
      .webp({ quality: 30 })
      .toBuffer();
    await expect(processLogo(noise)).rejects.toBeInstanceOf(LogoTooLargeError);
  });
});
