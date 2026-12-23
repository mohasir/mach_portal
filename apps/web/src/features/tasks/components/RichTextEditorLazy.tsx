'use client';
import dynamic from 'next/dynamic';
import { Skeleton } from 'antd';

// TipTap is heavy and only needed where a task is written or edited.
export const RichTextEditorLazy = dynamic(
  () => import('./RichTextEditor').then((m) => m.RichTextEditor),
  { ssr: false, loading: () => <Skeleton active paragraph={{ rows: 3 }} title={false} /> },
);
