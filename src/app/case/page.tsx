"use client";

import { useEffect, useRef, useState } from "react";
import PageHeader from "@/components/PageHeader";
import { coverCrop, findScreen, type Rect } from "@/lib/case/mockup";

interface Mockup {
  name: string;
  composite: HTMLCanvasElement;
  rect: Rect;
}

const saveBlob = (blob: Blob, name: string) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

/** Case (proof of concept): PSD-mockup + kundens bild blir en PNG eller JPG. Allt sker i webbläsaren och inget sparas. */
export default function CasePage() {
  const [mockup, setMockup] = useState<Mockup | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  async function loadPsd(file: File) {
    setError(null);
    setMockup(null);
    setBusy(true);
    try {
      // Läses bara här, så att resten av Agency inte bär PSD-läsaren.
      const { readPsd } = await import("ag-psd");
      const psd = readPsd(await file.arrayBuffer(), { skipLayerImageData: true, skipThumbnail: true, skipLinkedFilesData: true });
      const screen = findScreen(psd, Boolean(psd.canvas));
      if (!screen.ok) return setError(screen.reason);
      setMockup({ name: file.name.replace(/\.psd$/i, ""), composite: psd.canvas!, rect: screen.rect });
    } catch (e) {
      console.error("case psd", e);
      setError("PSD-filen gick inte att läsa.");
    } finally {
      setBusy(false);
    }
  }

  function loadImage(file: File) {
    setError(null);
    const img = new Image();
    img.onload = () => setImage(img);
    img.onerror = () => setError("Bilden gick inte att läsa. Använd PNG, JPG eller WebP.");
    img.src = URL.createObjectURL(file);
  }

  useEffect(() => {
    const c = canvas.current;
    if (!c || !mockup) return;
    const { composite, rect } = mockup;
    c.width = composite.width;
    c.height = composite.height;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(composite, 0, 0);
    if (!image) return;
    // Vit botten först, så att en genomskinlig bild inte släpper fram mallens platshållare.
    ctx.fillStyle = "#fff";
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    const crop = coverCrop(image.naturalWidth, image.naturalHeight, rect);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, crop.x, crop.y, crop.w, crop.h, rect.x, rect.y, rect.w, rect.h);
  }, [mockup, image]);

  function download(type: "image/png" | "image/jpeg") {
    canvas.current?.toBlob(
      (blob) => {
        if (!blob) return setError("Mockupen gick inte att spara som bild.");
        saveBlob(blob, `${mockup?.name ?? "mockup"}.${type === "image/png" ? "png" : "jpg"}`);
      },
      type,
      0.92,
    );
  }

  return (
    <div className="min-h-full bg-gray-50">
      <PageHeader title="Case" description="Lägg kundens bild i en av era PSD-mockups och ladda ner den till caset. Inget sparas." />
      <main className="max-w-7xl mx-auto px-6 md:px-8 pt-12 pb-16 space-y-8">
        <div className="grid gap-6 md:grid-cols-2">
          <label className="block">
            <span className="font-bold text-plum-dark">1. PSD-mockup</span>
            <span className="block text-sm text-gray-600 mb-2">Med ett smart objekt för skärmen, till exempel en MacBook eller iPad rakt framifrån.</span>
            <input type="file" accept=".psd" disabled={busy} onChange={(e) => e.target.files?.[0] && void loadPsd(e.target.files[0])} className="block text-sm" />
          </label>
          <label className="block">
            <span className="font-bold text-plum-dark">2. Bild till skärmen</span>
            <span className="block text-sm text-gray-600 mb-2">Fyller skärmen utan att töjas och visas från toppen. Passar en skärmdump av en sajt.</span>
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => e.target.files?.[0] && loadImage(e.target.files[0])} className="block text-sm" />
          </label>
        </div>

        {busy && <p role="status" className="text-gray-700">Läser PSD-filen …</p>}
        {error && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}

        {mockup && (
          <section className="space-y-4">
            <div className="flex flex-wrap gap-3">
              <button onClick={() => download("image/png")} disabled={!image} className="milou-btn milou-btn-peach">
                Ladda ner PNG
              </button>
              <button onClick={() => download("image/jpeg")} disabled={!image} className="milou-btn milou-btn-outline">
                Ladda ner JPG
              </button>
            </div>
            <canvas ref={canvas} aria-label={`Förhandsvisning av ${mockup.name}`} className="w-full h-auto rounded-lg border border-gray-200 bg-white" />
          </section>
        )}
      </main>
    </div>
  );
}
