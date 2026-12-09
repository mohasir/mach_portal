'use client';
import type { BrandingAdapter, BrandingData } from '../types';
import { BrandingForm } from './BrandingForm';
import { BrandingLogoField } from './BrandingLogoField';

export function BrandingPanel({
  branding,
  adapter,
  namePlaceholder,
  identifier,
  readOnly,
}: {
  branding: BrandingData;
  adapter: BrandingAdapter;
  namePlaceholder: string;
  /** The organization's unique, read-only identifier. */
  identifier?: string;
  readOnly?: boolean;
}) {
  return (
    <div className="flex flex-col gap-4">
      <BrandingLogoField
        logoUrl={branding.logoUrl}
        logo={adapter.logo}
        name={branding.displayName || namePlaceholder}
        readOnly={readOnly}
      />
      <BrandingForm
        branding={branding}
        adapter={adapter}
        namePlaceholder={namePlaceholder}
        identifier={identifier}
        readOnly={readOnly}
      />
    </div>
  );
}
