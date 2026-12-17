"use client";

import Image from "next/image";
import { type CSSProperties, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { type ImageRule, selectedImageError } from "../image-rule";

const PREVIEW_LONG_SIDE_REM = 15;
const PATRON_LONG_SIDE_REM = 2.5;

const frameOf = (rule: ImageRule, longSideRem: number): CSSProperties => ({
  width: `${longSideRem * Math.min(1, rule.width / rule.height)}rem`,
  aspectRatio: `${rule.width} / ${rule.height}`,
});

interface ImageDropZoneProps {
  rule: ImageRule;
  imageUrl: string | null;
  imageAlt: string;
  emptyFrameLabel?: string;
  file: File | null;
  isBusy: boolean;
  onFileChange: (file: File | null) => void;
  caption?: ReactNode;
  children?: ReactNode;
}

export const ImageDropZone = ({
  rule,
  imageUrl,
  imageAlt,
  emptyFrameLabel,
  file,
  isBusy,
  onFileChange,
  caption,
  children,
}: ImageDropZoneProps) => {
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const generation = useRef(0);
  const dragDepth = useRef(0);
  const helpId = useId();

  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(
    () => () => {
      generation.current += 1;
    },
    [],
  );

  const pick = async (files: File[]) => {
    if (isBusy || files.length === 0) return;
    const current = ++generation.current;
    const ruleError = await selectedImageError(files, rule);
    if (current !== generation.current) return;
    setError(ruleError);
    if (ruleError === null) onFileChange(files[0]);
  };

  const shownUrl = preview ?? imageUrl;
  const previewFrame = frameOf(rule, PREVIEW_LONG_SIDE_REM);

  return (
    <div className="flex flex-col gap-3">
      <fieldset
        aria-label="Importer une image"
        data-dragging={isDragging}
        onDragEnter={(event) => {
          event.preventDefault();
          if (!isBusy) {
            dragDepth.current += 1;
            setIsDragging(true);
          }
        }}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = isBusy ? "none" : "copy";
        }}
        onDragLeave={(event) => {
          event.preventDefault();
          dragDepth.current = Math.max(0, dragDepth.current - 1);
          if (!dragDepth.current) setIsDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          dragDepth.current = 0;
          setIsDragging(false);
          void pick(Array.from(event.dataTransfer.files));
        }}
        className={`relative grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 rounded-lg border border-dashed p-4 transition-colors focus-within:border-sky-500 focus-within:bg-sky-50 ${isDragging ? "border-sky-500 bg-sky-50" : "border-zinc-300 bg-zinc-50 hover:border-sky-400 hover:bg-sky-50"}`}
      >
        <button
          type="button"
          disabled={isBusy}
          onClick={() => input.current?.click()}
          aria-describedby={helpId}
          className="flex w-full flex-col items-center gap-3 rounded-lg text-sm text-zinc-600 outline-none disabled:cursor-wait"
        >
          {shownUrl ? (
            <span className="relative block max-w-full" style={previewFrame}>
              <Image
                src={shownUrl}
                alt={file ? "Aperçu de l’image sélectionnée" : imageAlt}
                fill
                sizes={`${PREVIEW_LONG_SIDE_REM}rem`}
                unoptimized
                className="rounded-lg object-contain"
              />
            </span>
          ) : (
            <span
              className="flex max-w-full items-center justify-center rounded-lg border border-dashed border-zinc-300"
              style={previewFrame}
            >
              {emptyFrameLabel}
            </span>
          )}
          <span>
            {isDragging ? "Déposez votre image ici" : "Glissez une image ou choisissez un fichier"}
          </span>
        </button>
        <div className="flex flex-col items-center gap-2">
          <span
            aria-hidden="true"
            className="pointer-events-none grid grid-cols-[auto_auto] items-center gap-1 text-xs text-zinc-400"
          >
            <span className="text-center">{rule.width}</span>
            <span
              className="row-start-2 border border-zinc-400"
              style={frameOf(rule, PATRON_LONG_SIDE_REM)}
            />
            <span className="row-start-2">{rule.height}</span>
          </span>
          {imageUrl ? (
            <a
              href={`${imageUrl}?download=${encodeURIComponent(imageUrl.split("/").at(-1) ?? "")}`}
              download
              title="Télécharger l’image"
              className="flex size-6 items-center justify-center rounded-lg text-sky-700 transition-colors hover:bg-sky-100"
            >
              <svg
                viewBox="0 0 16 16"
                aria-hidden="true"
                className="size-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M8 2.5v8M4.5 7 8 10.5 11.5 7M3 13.5h10" />
              </svg>
              <span className="sr-only">Télécharger l’image</span>
            </a>
          ) : null}
        </div>
        <input
          ref={input}
          type="file"
          accept=".webp,image/webp"
          disabled={isBusy}
          className="sr-only"
          aria-label="Choisir une image"
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = "";
            void pick(files);
          }}
        />
      </fieldset>
      {caption}
      <p id={helpId} className="text-xs text-zinc-500">
        Image <strong>WebP</strong> · <strong>{`${rule.width} × ${rule.height} px`}</strong> ·{" "}
        <strong>{rule.maxKilobytes} Ko</strong> maximum.
      </p>
      {file ? (
        <div className="flex flex-col gap-2 text-xs text-zinc-600">
          <p>{file.name} — aperçu local. L’image sera enregistrée après SAVE.</p>
          <button
            type="button"
            disabled={isBusy}
            className="self-start text-sky-700 hover:underline disabled:opacity-50"
            onClick={() => {
              generation.current += 1;
              onFileChange(null);
              setError(null);
            }}
          >
            Annuler la sélection
          </button>
        </div>
      ) : null}
      {children}
      <p role="alert" className="text-sm text-zinc-700 min-h-6 border-b-zinc-300 border-b-[1px]">
        {error ? <span>{error}</span> : null}
      </p>
    </div>
  );
};
