import { describe, expect, it, vi } from 'vitest';
import { buildUserMenuItems, type UserMenuOptions } from '../menuItems';

type Item = {
  key?: string;
  type?: string;
  label?: unknown;
  danger?: boolean;
  extra?: unknown;
  onClick?: () => void;
  children?: Item[];
};

const options = (overrides: Partial<UserMenuOptions> = {}): UserMenuOptions => ({
  email: 'ana@example.com',
  locale: 'es',
  timeFormat: '12h',
  showSettings: true,
  showConsole: false,
  showSwitchTenant: false,
  labels: {
    settings: 'Settings',
    language: 'Language',
    timeFormat: 'Time format',
    console: 'Console',
    switchTenant: 'Switch',
    logout: 'Log out',
    locales: { es: 'Español', en: 'English' },
    timeFormats: { '12h': '12 h', '24h': '24 h' },
  },
  onSettings: vi.fn(),
  onConsole: vi.fn(),
  onSwitchTenant: vi.fn(),
  onLocale: vi.fn(),
  onTimeFormat: vi.fn(),
  onLogout: vi.fn(),
  ...overrides,
});

const build = (o: UserMenuOptions) => buildUserMenuItems(o) as Item[];
const shape = (items: Item[]) => items.map((i) => (i.type === 'divider' ? '---' : i.key));
const find = (items: Item[], key: string) => items.find((i) => i.key === key)!;

describe('buildUserMenuItems', () => {
  it('groups the email, the account options and the logout', () => {
    const items = build(options({ showConsole: true, showSwitchTenant: true }));
    expect(shape(items)).toEqual([
      'email',
      '---',
      'settings',
      'language',
      'timeFormat',
      'console',
      'switchTenant',
      '---',
      'logout',
    ]);
    expect(items[0]).toMatchObject({ type: 'group', label: 'ana@example.com' });
    expect(find(items, 'logout').danger).toBe(true);
  });

  it('leaves out what the user cannot use', () => {
    expect(shape(build(options({ showSettings: false })))).toEqual([
      'email',
      '---',
      'language',
      'timeFormat',
      '---',
      'logout',
    ]);
  });

  it('marks the current language and time format, and picks another', () => {
    const o = options({ locale: 'en', timeFormat: '24h' });
    const languages = find(build(o), 'language').children!;
    const formats = find(build(o), 'timeFormat').children!;
    expect(languages.filter((i) => i.extra).map((i) => i.label)).toEqual(['English']);
    expect(formats.filter((i) => i.extra).map((i) => i.label)).toEqual(['24 h']);

    languages[0]!.onClick!();
    formats[0]!.onClick!();
    expect(o.onLocale).toHaveBeenCalledWith('es');
    expect(o.onTimeFormat).toHaveBeenCalledWith('12h');
  });

  it('adds the organization entry only when asked and keeps its handler', () => {
    const onOrganization = vi.fn();
    const without = build(options());
    expect(without.some((i) => i.key === 'organization')).toBe(false);

    const withIt = build(
      options({
        showOrganization: true,
        onOrganization,
        labels: { ...options().labels, organization: 'Organization settings' },
      }),
    );
    const entry = find(withIt, 'organization');
    entry.onClick?.();
    expect(entry.label).toBe('Organization settings');
    expect(onOrganization).toHaveBeenCalledOnce();
  });
});
