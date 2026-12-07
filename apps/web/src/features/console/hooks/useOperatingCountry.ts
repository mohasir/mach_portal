'use client';
import { useQuery } from '@tanstack/react-query';
import { useTRPC } from '@/lib/trpc/client';

export function useOperatingCountry(organizationId: string) {
  const trpc = useTRPC();
  const { data } = useQuery(
    trpc.console.branding.operatingCountry.queryOptions({ organizationId }),
  );
  return data?.country ?? null;
}
