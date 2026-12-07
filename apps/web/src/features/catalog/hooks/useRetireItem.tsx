'use client';
import { useState } from 'react';
import { useActionConfirm } from '@/components/shared/ConfirmDialogs';
import { RetireDialog } from '../components/RetireDialog';
import { retireChoices } from '../helpers';

interface UseRetireItemOptions {
  isActive: boolean;
  canDisable: boolean;
  canDelete: boolean;
  disableConfirm: { title: string; content: string };
  deleteConfirm: { title: string; content: string };
  onDisable: () => Promise<unknown>;
  onDelete: () => Promise<unknown>;
}

/** The trash action of a catalog item. `retire` is undefined when the user can do neither. */
export function useRetireItem({
  isActive,
  canDisable,
  canDelete,
  disableConfirm,
  deleteConfirm,
  onDisable,
  onDelete,
}: UseRetireItemOptions) {
  const [open, setOpen] = useState(false);
  const [confirm, confirmContextHolder] = useActionConfirm();
  const choices = retireChoices({ isActive, canDisable, canDelete });

  const confirmDelete = () => confirm({ ...deleteConfirm, danger: true, onOk: onDelete });

  const start = () => {
    if (choices.length > 1) setOpen(true);
    else if (choices[0] === 'delete') confirmDelete();
    else confirm({ ...disableConfirm, danger: true, onOk: onDisable });
  };

  const holder = (
    <>
      <RetireDialog
        open={open}
        onClose={() => setOpen(false)}
        onDisable={() => {
          setOpen(false);
          // Failures are already notified by the mutation.
          void onDisable().catch(() => undefined);
        }}
        onDelete={() => {
          setOpen(false);
          confirmDelete();
        }}
      />
      {confirmContextHolder}
    </>
  );

  return { choices, retire: choices.length > 0 ? start : undefined, holder };
}
