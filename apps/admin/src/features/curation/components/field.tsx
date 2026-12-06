import type { PropsWithChildren } from "react";

interface FieldProps extends PropsWithChildren {
  label: string;
  hint?: string;
}

export const Field = ({ label, hint, children }: FieldProps) => {
  return (
    <div className="flex flex-col gap-1">
      <span className="font-medium text-xs text-zinc-500 uppercase tracking-wide">
        {label}
        {hint ? (
          <span className="ml-2 font-normal text-zinc-400 normal-case tracking-normal">{hint}</span>
        ) : null}
      </span>
      <div className="text-sm text-zinc-900">{children}</div>
    </div>
  );
};
