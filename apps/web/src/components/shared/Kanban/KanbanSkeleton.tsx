import { Skeleton } from 'antd';

export function KanbanSkeleton({ columns }: { columns: number }) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:auto-cols-fr lg:grid-flow-col">
      {Array.from({ length: columns }, (_, i) => (
        <Skeleton key={i} active paragraph={{ rows: 4 }} />
      ))}
    </div>
  );
}
