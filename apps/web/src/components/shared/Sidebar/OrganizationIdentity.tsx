import { Avatar } from 'antd';

export interface OrganizationIdentityProps {
  name: string;
  logoUrl: string | null;
  collapsed?: boolean;
}

/** The organization's logo, or its initial on a filled square, with its name beside it. */
export function OrganizationIdentity({
  name,
  logoUrl,
  collapsed = false,
}: OrganizationIdentityProps) {
  const initial = Array.from(name.trim())[0]?.toLocaleUpperCase();

  return (
    <span className="flex min-w-0 items-center gap-2" title={name}>
      <Avatar
        shape="square"
        size={32}
        src={logoUrl ?? undefined}
        alt={name}
        className={`shrink-0 rounded-[8px] ${logoUrl ? 'bg-transparent [&>img]:object-contain' : 'bg-navy'}`}
      >
        {initial}
      </Avatar>
      {!collapsed && (
        <span className="font-heading text-foreground truncate text-base font-semibold">
          {name}
        </span>
      )}
    </span>
  );
}
