import { Building2, FileType, Scale, UserCog, type LucideIcon } from 'lucide-react';
import type { OrganizationPageKey } from './contants';

export const ORGANIZATION_SECTION_ICONS: Record<OrganizationPageKey, LucideIcon> = {
  general: Building2,
  legal: Scale,
  document: FileType,
  members: UserCog,
};
