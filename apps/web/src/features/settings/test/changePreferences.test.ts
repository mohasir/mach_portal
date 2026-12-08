import { describe, expect, it, vi } from 'vitest';
import { changePreferences } from '../helpers';

const deps = () => ({
  currentLocale: 'es' as const,
  save: vi.fn(async () => undefined),
  applyLocale: vi.fn(async () => undefined),
  applyTimeFormat: vi.fn(),
});

describe('changePreferences', () => {
  it('saves a new language and then applies it', async () => {
    const d = deps();
    await changePreferences({ locale: 'en' }, d);
    expect(d.save).toHaveBeenCalledWith({ locale: 'en' });
    expect(d.applyLocale).toHaveBeenCalledWith('en');
    expect(d.applyTimeFormat).not.toHaveBeenCalled();
  });

  it('does not re-apply the language already in use', async () => {
    const d = deps();
    await changePreferences({ locale: 'es', timeFormat: '24h' }, d);
    expect(d.applyLocale).not.toHaveBeenCalled();
    expect(d.applyTimeFormat).toHaveBeenCalledWith('24h');
  });

  it('applies nothing when saving fails', async () => {
    const d = deps();
    d.save.mockRejectedValueOnce(new Error('nope'));
    await expect(changePreferences({ locale: 'en', timeFormat: '24h' }, d)).rejects.toThrow('nope');
    expect(d.applyLocale).not.toHaveBeenCalled();
    expect(d.applyTimeFormat).not.toHaveBeenCalled();
  });

  it('applies on this browser only when there is nowhere to save', async () => {
    const d = deps();
    await changePreferences({ locale: 'en' }, { ...d, save: undefined });
    expect(d.save).not.toHaveBeenCalled();
    expect(d.applyLocale).toHaveBeenCalledWith('en');
  });
});
