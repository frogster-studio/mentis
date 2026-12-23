"use client";

import type { PropsWithChildren } from "react";

import { ModalDialog } from "./modal-dialog";
import { TonalButton } from "./tonal-button";

interface DeletionDialogProps extends PropsWithChildren {
  title: string;
  confirmLabel: string;
  isBusy: boolean;
  onDismiss: () => void;
  onConfirm: () => void;
}

export const DeletionDialog = ({
  title,
  confirmLabel,
  isBusy,
  onDismiss,
  onConfirm,
  children,
}: DeletionDialogProps) => {
  return (
    <ModalDialog title={title} width="max-w-md" isBusy={isBusy} onDismiss={onDismiss}>
      {children}
      <div className="flex justify-end gap-4">
        <button
          type="button"
          disabled={isBusy}
          onClick={onDismiss}
          className="text-sm text-zinc-500 disabled:opacity-50"
        >
          Annuler
        </button>
        <TonalButton type="button" isDisabled={isBusy} onClick={onConfirm}>
          {isBusy ? "Suppression…" : confirmLabel}
        </TonalButton>
      </div>
    </ModalDialog>
  );
};
