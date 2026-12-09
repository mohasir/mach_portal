import {
  FileText,
  FileType,
  Globe,
  Info,
  KeyRound,
  LifeBuoy,
  Palette,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  ToggleRight,
  UserCog,
  UserPen,
  type LucideIcon,
} from 'lucide-react';
import type { SettingsPageKey } from './contants';

export const SETTINGS_SECTION_ICONS: Record<SettingsPageKey, LucideIcon> = {
  profile: UserPen,
  userPreferences: Globe,
  security: Shield,
  members: UserCog,
  roles: ShieldCheck,
  permissions: KeyRound,
  organizationBranding: Palette,
  organizationDocument: FileType,
  general: SlidersHorizontal,
  preferences: ToggleRight,
  quotePdfTemplate: FileText,
  support: LifeBuoy,
  about: Info,
};
