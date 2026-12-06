import { InvoiceDetailPage } from '@/features/invoices';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function Page({ params }: PageProps) {
  const { id } = await params;
  return <InvoiceDetailPage invoiceId={id} />;
}
