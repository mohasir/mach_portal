import type { MenuProps } from 'antd';
import {
  ArrowLeftRight,
  Check,
  Building2,
  Clock,
  Languages,
  LayoutDashboard,
  LogOut,
  Settings,
} from 'lucide-react';
import { LOCALES, TIME_FORMATS, type AppLocale, type TimeFormat } from '@repo/schemas';

export interface UserMenuOptions {
  email: string;
  locale: AppLocale;
  timeFormat: TimeFormat;
  showSettings: boolean;
  showOrganization?: boolean;
  showConsole: boolean;
  showSwitchTenant: boolean;
  labels: {
    settings: string;
    organization?: string;
    language: string;
    timeFormat: string;
    console: string;
    switchTenant: string;
    logout: string;
    locales: Record<AppLocale, string>;
    timeFormats: Record<TimeFormat, string>;
  };
  onSettings: () => void;
  onOrganization?: () => void;
  onConsole: () => void;
  onSwitchTenant: () => void;
  onLocale: (locale: AppLocale) => void;
  onTimeFormat: (timeFormat: TimeFormat) => void;
  onLogout: () => void;
}

const choices = <T extends string>(
  prefix: string,
  values: readonly T[],
  current: T,
  labels: Record<T, string>,
  onPick: (value: T) => void,
) =>
  values.map((value) => ({
    key: `${prefix}:${value}`,
    label: labels[value],
    extra: value === current ? <Check size={14} /> : undefined,
    onClick: () => onPick(value),
  }));

export function buildUserMenuItems({
  email,
  locale,
  timeFormat,
  showSettings,
  showOrganization = false,
  showConsole,
  showSwitchTenant,
  labels,
  onSettings,
  onOrganization,
  onConsole,
  onSwitchTenant,
  onLocale,
  onTimeFormat,
  onLogout,
}: UserMenuOptions): NonNullable<MenuProps['items']> {
  return [
    { type: 'group', key: 'email', label: email },
    { type: 'divider' },
    ...(showSettings
      ? [
          {
            key: 'settings',
            icon: <Settings size={16} />,
            label: labels.settings,
            onClick: onSettings,
          },
        ]
      : []),
    ...(showOrganization && onOrganization
      ? [
          {
            key: 'organization',
            icon: <Building2 size={16} />,
            label: labels.organization,
            onClick: onOrganization,
          },
        ]
      : []),
    {
      key: 'language',
      icon: <Languages size={16} />,
      label: labels.language,
      children: choices('locale', LOCALES, locale, labels.locales, onLocale),
    },
    {
      key: 'timeFormat',
      icon: <Clock size={16} />,
      label: labels.timeFormat,
      children: choices('timeFormat', TIME_FORMATS, timeFormat, labels.timeFormats, onTimeFormat),
    },
    ...(showConsole
      ? [
          {
            key: 'console',
            icon: <LayoutDashboard size={16} />,
            label: labels.console,
            onClick: onConsole,
          },
        ]
      : []),
    ...(showSwitchTenant
      ? [
          {
            key: 'switchTenant',
            icon: <ArrowLeftRight size={16} />,
            label: labels.switchTenant,
            onClick: onSwitchTenant,
          },
        ]
      : []),
    { type: 'divider' },
    {
      key: 'logout',
      icon: <LogOut size={16} />,
      label: labels.logout,
      danger: true,
      onClick: onLogout,
    },
  ];
}
