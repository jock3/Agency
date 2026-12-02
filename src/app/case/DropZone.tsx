"use client";

import { useRef, useState, type ReactNode } from "react";

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];

/** Filväljare för bilder i en ruta som också tar emot bilder som dras in. */
export default function DropZone({
  label,
  multiple = false,
  onFiles,
  onReject,
  className = "",
}: {
  label: ReactNode;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  onReject: (msg: string) => void;
  className?: string;
}) {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  function drop(list: FileList) {
    const files = Array.from(list).filter((f) => IMAGE_TYPES.includes(f.type));
    if (files.length === 0) return onReject("Den filen går inte att använda. Dra in en PNG, JPG eller WebP.");
    const used = multiple ? files : files.slice(0, 1);
    // Filnamnet visas i filväljaren, som när man väljer fil.
    const dt = new DataTransfer();
    used.forEach((f) => dt.items.add(f));
    if (input.current) input.current.files = dt.files;
    onFiles(used);
  }

  return (
    <label
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        // Att föra musen över en del inuti rutan räknas inte som att lämna den.
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        drop(e.dataTransfer.files);
      }}
      className={`block rounded border-2 border-dashed px-3 py-2 text-sm text-gray-700 ${over ? "border-plum-dark bg-peach/30" : "border-gray-300 bg-white"} ${className}`}
    >
      {label}
      <input ref={input} type="file" accept={IMAGE_TYPES.join(",")} multiple={multiple} onChange={(e) => onFiles(Array.from(e.target.files ?? []))} className="mt-1 block text-sm" />
      <span className="mt-1 block text-xs text-gray-600">eller dra in {multiple ? "bilder" : "en bild"} hit</span>
    </label>
  );
}
