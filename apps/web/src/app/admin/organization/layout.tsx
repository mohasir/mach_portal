import { OrganizationShell } from '@/features/organization/components/OrganizationShell';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <OrganizationShell>{children}</OrganizationShell>;
}
