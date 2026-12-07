'use client';
import { useQuery } from '@tanstack/react-query';
import { Input, Select, Space } from 'antd';
import {
  defaultCountries,
  FlagImage,
  parseCountry,
  usePhoneInput,
  type CountryData,
} from 'react-international-phone';
import 'react-international-phone/style.css';
import { formatPhone, getCountry, isDialCodeOnly, toE164, type CountryCode } from '@repo/geo';
import { useTRPC } from '@/lib/trpc/client';

const FALLBACK_COUNTRY: CountryCode = 'US';

// The countries the platform operates in, with their masks.
const PHONE_COUNTRIES: CountryData[] = defaultCountries.flatMap((data) => {
  const { name, iso2, dialCode } = parseCountry(data);
  const supported = getCountry(iso2.toUpperCase());
  return supported ? [[name, iso2, dialCode, supported.phoneMask]] : [];
});

const COUNTRY_OPTIONS = PHONE_COUNTRIES.map((data) => {
  const { name, iso2, dialCode } = parseCountry(data);
  return {
    value: iso2,
    title: name,
    label: (
      <span className="flex items-center gap-1">
        <FlagImage iso2={iso2} className="size-5" />+{dialCode}
      </span>
    ),
  };
});

interface PhoneInputProps {
  value?: string;
  onChange?: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  /**
   * Country an empty field starts at. Left out, it is the one of the active organization;
   * pass null outside an organization.
   */
  defaultCountry?: string | null;
}

/** A stored phone number as it is shown, e.g. "+1 (212) 555-0100". */
export function FormattedPhone({ value }: { value?: string | null }) {
  if (!value || isDialCodeOnly(value)) return null;
  return <>{formatPhone(value)}</>;
}

export function PhoneInput({ defaultCountry, ...props }: PhoneInputProps) {
  const trpc = useTRPC();
  const { data } = useQuery({
    ...trpc.locationSettings.get.queryOptions(),
    enabled: defaultCountry === undefined,
  });
  const country =
    getCountry((defaultCountry === undefined ? data?.country : defaultCountry) ?? '')?.code ??
    FALLBACK_COUNTRY;

  // The field reads its starting country only on mount, and it may arrive later.
  return <PhoneField key={country} country={country} {...props} />;
}

function PhoneField({
  country: startCountry,
  value,
  onChange,
  disabled,
  placeholder,
}: Omit<PhoneInputProps, 'defaultCountry'> & { country: CountryCode }) {
  const { inputValue, country, setCountry, handlePhoneValueChange } = usePhoneInput({
    defaultCountry: startCountry.toLowerCase(),
    value: toE164(value ?? '', startCountry),
    countries: PHONE_COUNTRIES,
    forceDialCode: true,
    // The field emits its prefix even with nothing typed: that is an empty value, and an
    // untouched one must not mark the form as changed.
    onChange: (data) => {
      const next = isDialCodeOnly(data.phone) ? '' : data.phone;
      if (next !== (value ?? '')) onChange?.(next);
    },
  });

  return (
    <Space.Compact className="w-full">
      <Select
        className="w-28 shrink-0"
        value={country.iso2}
        options={COUNTRY_OPTIONS}
        onChange={(iso2) => setCountry(iso2)}
        popupMatchSelectWidth={false}
        disabled={disabled}
        aria-label={country.name}
      />
      <Input
        className="flex-1"
        type="tel"
        value={inputValue}
        onChange={handlePhoneValueChange}
        disabled={disabled}
        placeholder={placeholder}
      />
    </Space.Compact>
  );
}
