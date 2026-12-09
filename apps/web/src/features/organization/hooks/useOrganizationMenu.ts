'use client';
import { useTranslation } from 'react-i18next';
import { ACTIONS, RESOURCES } from '@repo/guards';
import type { SectionMenuItem } from '@/components/shared/SectionMenu';
import { useCan } from '@/lib/auth/useCan';
import { NAV_ITEMS } from '@/lib/navigation/constants/items';
import type { OrganizationPageKey } from '../contants';

export interface OrganizationMenuItem extends SectionMenuItem {
  key: OrganizationPageKey;
}

/** The organization settings entries the active role may open. */
export function useOrganizationMenu(): OrganizationMenuItem[] {
  const { t } = useTranslation('settings');
  const can = useCan();

  return [
    ...(can({ [RESOURCES.ORGANIZATION_PROFILE]: [ACTIONS.VIEW] })
      ? [
          {
            key: 'general' as const,
            label: t('organizationGeneral.title'),
          },
          {
            key: 'legal' as const,
            label: t('organizationLegal.title'),
          },
          {
            key: 'document' as const,
            label: t('organizationDocument.title'),
          },
        ]
      : []),
    ...(can(NAV_ITEMS.USERS.guard!) ? [{ key: 'members' as const, label: t('access.users') }] : []),
  ];
}
