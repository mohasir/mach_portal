'use client';
import { Empty, Form, Skeleton } from 'antd';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/shared/PageHeader';
import { WrapperCard } from '@/components/shared/WrapperCard';
import { useFeature } from '@/lib/auth/useFeature';
import { toClientFormValues, toClientPayload } from '../helpers';
import { useClient, useCreateClient, useUpdateClient } from '../hooks/useClients';
import type { ClientFormValues } from '../types';
import { ClientForm } from './ClientForm';

interface ClientFormPageProps {
  clientId?: string;
}

export function ClientFormPage({ clientId }: ClientFormPageProps) {
  const { t } = useTranslation('clients');
  const router = useRouter();
  const [form] = Form.useForm<ClientFormValues>();
  const taxData = useFeature('clientTaxData');
  const { data: client, isLoading } = useClient(clientId);
  const { createClient, isPending: isCreating } = useCreateClient(form);
  const { updateClient, isPending: isUpdating } = useUpdateClient(form);

  const isEdit = !!clientId;
  const backHref = isEdit ? `/admin/clients/${clientId}` : '/admin/clients';

  const onSubmit = async (values: ClientFormValues) => {
    try {
      if (client) {
        const options = { mode: 'edit', clientType: client.clientType, taxData } as const;
        await updateClient(client.id, toClientPayload(values, options));
        router.replace(backHref);
      } else {
        const clientType = values.clientType ?? 'natural';
        const options = { mode: 'create', clientType, taxData } as const;
        const created = await createClient(toClientPayload(values, options));
        router.replace(`/admin/clients/${created.id}`);
      }
    } catch {
      // The error is already notified by useApiError.
    }
  };

  return (
    <div>
      <PageHeader title={t(isEdit ? 'edit.title' : 'create.title')} backHref={backHref} />

      {isEdit && isLoading ? (
        <Skeleton active paragraph={{ rows: 10 }} />
      ) : isEdit && !client ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('empty')} className="mt-16" />
      ) : (
        <WrapperCard>
          <ClientForm
            key={clientId}
            form={form}
            initialValues={toClientFormValues(client)}
            isEdit={isEdit}
            onSubmit={onSubmit}
            isPending={isCreating || isUpdating}
          />
        </WrapperCard>
      )}
    </div>
  );
}
