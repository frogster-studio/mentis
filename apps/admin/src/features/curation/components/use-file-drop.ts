import { useEffect, useState } from "react";

const carriesFiles = (event: DragEvent): event is DragEvent & { dataTransfer: DataTransfer } =>
  event.dataTransfer?.types.includes("Files") ?? false;

// Listens on the window, so the header and the rail take the drop too.
export const useFileDrop = (onDropFiles: (files: File[]) => void): boolean => {
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);

  useEffect(() => {
    const acceptDrag = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
      setIsDraggingFiles(true);
    };
    const endDrag = (event: DragEvent) => {
      const hasLeftWindow = event.relatedTarget === null;
      if (hasLeftWindow) setIsDraggingFiles(false);
    };
    const drop = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      setIsDraggingFiles(false);
      onDropFiles(Array.from(event.dataTransfer.files));
    };
    window.addEventListener("dragover", acceptDrag);
    window.addEventListener("dragleave", endDrag);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", acceptDrag);
      window.removeEventListener("dragleave", endDrag);
      window.removeEventListener("drop", drop);
    };
  }, [onDropFiles]);

  return isDraggingFiles;
};
