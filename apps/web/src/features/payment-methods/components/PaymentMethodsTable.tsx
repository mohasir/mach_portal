'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Empty } from 'antd';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { DataTable } from '@/components/shared/DataTable';
import { useCan } from '@/lib/auth/useCan';
import { moveId } from '../helpers';
import {
  usePaymentMethodsList,
  useReorderPaymentMethods,
  useTogglePaymentMethodActive,
} from '../hooks/usePaymentMethods';
import type { PaymentMethodItem } from '../types';
import { usePaymentMethodsColumns } from './columns';
import type { PaymentMethodOrdering } from './OrderButtons';
import { PaymentMethodCard } from './PaymentMethodCard';

const LOADING_ROWS = 5;

interface PaymentMethodsTableProps {
  onCreate?: () => void;
}

export function PaymentMethodsTable({ onCreate }: PaymentMethodsTableProps) {
  const router = useRouter();
  const { t } = useTranslation('paymentMethods');
  const { t: tc } = useTranslation('common');
  const can = useCan();
  const { data, isLoading } = usePaymentMethodsList();
  const { toggleActive } = useTogglePaymentMethodActive();
  const { reorder, isPending } = useReorderPaymentMethods();
  const [search, setSearch] = useState('');

  const term = search.trim().toLowerCase();
  const rows = term ? data?.filter((method) => method.name.toLowerCase().includes(term)) : data;
  const ids = data?.map((method) => method.id) ?? [];
  const canOrder = can({ [RESOURCES.PAYMENT_METHOD]: [ACTIONS.UPDATE] }) && !term && ids.length > 1;
  const ordering: PaymentMethodOrdering | undefined = canOrder
    ? { ids, isPending, onMove: (id, offset) => reorder(moveId(ids, id, offset)) }
    : undefined;

  const onEdit = (method: PaymentMethodItem) =>
    router.push(`/admin/payment-methods/${method.id}/edit`);
  const onToggleActive = (method: PaymentMethodItem) =>
    void toggleActive(method.id, !method.isActive).catch(() => {});
  const columns = usePaymentMethodsColumns({ onEdit, onToggleActive, ordering });

  return (
    <DataTable<PaymentMethodItem>
      rowKey="id"
      columns={columns}
      mobileRenderType="card"
      renderCard={(method) => (
        <PaymentMethodCard
          method={method}
          ordering={ordering}
          onEdit={onEdit}
          onToggleActive={onToggleActive}
        />
      )}
      dataSource={rows}
      loading={isLoading}
      // The catalog is shown whole, so that moving a method never sends it to another page.
      pageSize={data?.length || LOADING_ROWS}
      onSearch={setSearch}
      searchPlaceholder={tc('table.search')}
      locale={{
        emptyText: (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={term ? t('emptySearch') : t('empty')}
          >
            {!term && onCreate && (
              <Button type="primary" icon={<Plus size={16} />} onClick={onCreate}>
                {t('index.add')}
              </Button>
            )}
          </Empty>
        ),
      }}
    />
  );
}
