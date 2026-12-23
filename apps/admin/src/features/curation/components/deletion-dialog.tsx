"use client";

import { type PropsWithChildren, type SyntheticEvent, useEffect, useRef } from "react";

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
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    const focused = document.activeElement;
    element?.showModal();
    return () => {
      element?.close();
      if (focused instanceof HTMLElement) focused.focus();
    };
  }, []);

  const dismissUnlessBusy = (event: SyntheticEvent) => {
    event.preventDefault();
    if (!isBusy) onDismiss();
  };

  return (
    <dialog
      ref={dialog}
      aria-label={title}
      aria-busy={isBusy}
      onCancel={dismissUnlessBusy}
      className="m-auto w-full max-w-md rounded-lg bg-white p-6 shadow-xl backdrop:bg-zinc-900/40"
    >
      <div className="flex flex-col gap-5">
        <h2 className="wrap-anywhere text-lg text-zinc-900">{title}</h2>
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
      </div>
    </dialog>
  );
};
