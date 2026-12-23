"use client";

import { type PropsWithChildren, type SyntheticEvent, useEffect, useRef } from "react";

interface ModalDialogProps extends PropsWithChildren {
  title: string;
  width: "max-w-md" | "max-w-3xl";
  isBusy?: boolean;
  onDismiss: () => void;
}

export const ModalDialog = ({
  title,
  width,
  isBusy = false,
  onDismiss,
  children,
}: ModalDialogProps) => {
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
      className={`m-auto w-full ${width} rounded-lg bg-white p-6 shadow-xl backdrop:bg-zinc-900/40`}
    >
      <div className="flex flex-col gap-5">
        <h2 className="wrap-anywhere text-lg text-zinc-900">{title}</h2>
        {children}
      </div>
    </dialog>
  );
};
