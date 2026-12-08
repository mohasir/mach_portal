'use client';
import type { BrandingAdapter, BrandingData } from '../types';
import { BrandingForm } from './BrandingForm';
import { BrandingLogoField } from './BrandingLogoField';

export function BrandingPanel({
  branding,
  adapter,
  namePlaceholder,
  defaultCountry,
  readOnly,
}: {
  branding: BrandingData;
  adapter: BrandingAdapter;
  namePlaceholder: string;
  defaultCountry: string | null;
  readOnly?: boolean;
}) {
  return (
    <div className="flex flex-col gap-4">
      <BrandingLogoField logoUrl={branding.logoUrl} logo={adapter.logo} readOnly={readOnly} />
      <BrandingForm
        branding={branding}
        adapter={adapter}
        namePlaceholder={namePlaceholder}
        defaultCountry={defaultCountry}
        readOnly={readOnly}
      />
    </div>
  );
}
