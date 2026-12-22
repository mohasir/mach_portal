'use client';
import { Button, Card, Flex, Result, Statistic, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { useConsoleGlobalSummary } from '../hooks/useConsoleSummary';

const STATS = ['organizations', 'products', 'quotes', 'events'] as const;

export function ConsoleHomePage() {
  const { t } = useTranslation('console');
  const { data, isPending, isError, refetch, isRefetching } = useConsoleGlobalSummary();

  const header = (
    <div className="mb-4">
      <Typography.Title level={3} className="font-heading m-0">
        {t('home.title')}
      </Typography.Title>
      <Typography.Text type="secondary">{t('home.subtitle')}</Typography.Text>
    </div>
  );

  if (isError) {
    return (
      <>
        {header}
        <Result
          status="error"
          title={t('home.loadError')}
          extra={
            <Button type="primary" loading={isRefetching} onClick={() => void refetch()}>
              {t('home.retry')}
            </Button>
          }
        />
      </>
    );
  }

  return (
    <Flex vertical gap={16}>
      {header}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {STATS.map((key) => (
          <Card key={key} loading={isPending}>
            <Statistic title={t(`stats.${key}`)} value={data?.[key]} />
          </Card>
        ))}
      </div>
    </Flex>
  );
}
