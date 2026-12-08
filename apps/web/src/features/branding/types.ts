import type { FormInstance } from 'antd';
import type { UpdateBrandingSectionInput } from '@repo/schemas';
import type { RouterOutputs } from '@/lib/trpc/types';

export type BrandingData = RouterOutputs['console']['branding']['get'];

export interface BrandingLogoActions {
  uploadUrl: string;
  onUploaded: () => void;
  onUploadError: (errorCode: string | undefined) => void;
  remove: () => Promise<unknown>;
  isRemoving: boolean;
}

/** Where a branding comes from and goes to: the console or the organization itself. */
export interface BrandingAdapter {
  /** A hook, so that API field errors land on the form that is saving. */
  useSave: (
    form: FormInstance,
    successMessage: string,
  ) => { save: (input: UpdateBrandingSectionInput) => Promise<BrandingData>; isSaving: boolean };
  logo: BrandingLogoActions;
}
