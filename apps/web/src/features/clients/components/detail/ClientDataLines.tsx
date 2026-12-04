'use client';
import type { ReactNode } from 'react';
import { Typography } from 'antd';
import { Building2, Cake, IdCard, UserRound, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useFeature } from '@/lib/auth/useFeature';
import { useDateFormatter } from '@/lib/hooks/useDateFormatter';
import type { ClientDetail } from '../../types';

/** The type, document and personal data a client has loaded. */
export function ClientDataLines({ client }: { client: ClientDetail }) {
  const { t } = useTranslation('clients');
  const { date } = useDateFormatter();
  const taxData = useFeature('clientTaxData');
  const { documentType, documentNumber, birthDate, gender } = client;

  const document = [documentType && t(`documentTypes.${documentType}`), documentNumber]
    .filter(Boolean)
    .join(' ');

  return (
    <>
      {taxData && client.clientType === 'legal' && (
        <Line icon={Building2}>{t('clientTypes.legal')}</Line>
      )}
      {taxData && document && <Line icon={IdCard}>{document}</Line>}
      {birthDate && <Line icon={Cake}>{date(birthDate)}</Line>}
      {gender && <Line icon={UserRound}>{t(`genders.${gender}`)}</Line>}
    </>
  );
}

function Line({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <Typography.Text type="secondary" className="flex items-center gap-2 text-base">
      <Icon size={14} className="shrink-0" /> {children}
    </Typography.Text>
  );
}
