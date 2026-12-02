"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Sparkles, X } from "lucide-react";
import { MAX_IMAGES } from "@/lib/social/checks";
import { MAX_ALT, type ImageText } from "@/lib/social/imagetext-types";
import { CopyButton, prepare, type Picked } from "../utvardering/EvaluationTool";

const ERRORS: Record<string, string> = {
  EMPTY: "Lägg in minst en bild.",
  TOO_MANY_IMAGES: `Högst ${MAX_IMAGES} bilder åt gången.`,
  IMAGE_TOO_LARGE: "Bilderna är för stora tillsammans. Ta bort någon bild.",
  BAD_IMAGE: "En av bilderna gick inte att läsa. Prova en annan fil.",
  BAD_REQUEST: "Något gick fel med uppladdningen. Försök igen.",
  BAD_URL: "Adressen går inte att använda. Skriv en hel webbadress, till exempel milou.se.",
  PAGE_FAILED: "Kunde inte läsa hemsidan. Kontrollera adressen eller ta bort den.",
  AI_DISABLED: "AI är avstängt. Lägg in ANTHROPIC_API_KEY i miljövariablerna.",
  AI_FAILED: "Kunde inte ta fram texterna just nu. Försök igen om en stund.",
};
const FALLBACK = "Något gick fel. Försök igen.";

export default function ImageTextTool({ aiOn }: { aiOn: boolean }) {
  const [images, setImages] = useState<Picked[]>([]);
  const [context, setContext] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Resultatet hör till de bilder som skickades, inte till listan som kan ändras efteråt.
  const [result, setResult] = useState<{ texts: ImageText[]; shown: Picked[] } | null>(null);
  const resultRef = useRef<HTMLElement>(null);
  const imagesRef = useRef(images);
  imagesRef.current = images;
  const shownRef = useRef<Picked[]>([]);
  shownRef.current = result?.shown ?? [];

  useEffect(
    () => () => {
      const all = new Set([...imagesRef.current, ...shownRef.current]);
      all.forEach((i) => URL.revokeObjectURL(i.previewUrl));
    },
    [],
  );

  async function addFiles(list: FileList | File[]) {
    const files = [...list].filter((f) => f.type.startsWith("image/"));
    if (files.length === 0) {
      setError("Bara bilder går att lägga till här.");
      return;
    }
    const room = MAX_IMAGES - imagesRef.current.length;
    if (room <= 0) {
      setError(`Högst ${MAX_IMAGES} bilder åt gången.`);
      return;
    }
    setError(files.length > room ? `Högst ${MAX_IMAGES} bilder åt gången. Resten lades inte till.` : null);
    setReading(true);
    const added: Picked[] = [];
    for (const f of files.slice(0, room)) {
      try {
        added.push(await prepare(f));
      } catch {
        setError("En bild gick inte att läsa. Använd JPG, PNG, WebP eller GIF.");
      }
    }
    setImages((prev) => [...prev, ...added]);
    setReading(false);
  }

  function removeImage(id: string) {
    setImages((prev) => {
      // Bilder som visas i resultatet behåller sin förhandsvisning.
      prev.filter((i) => i.id === id && !result?.shown.includes(i)).forEach((i) => URL.revokeObjectURL(i.previewUrl));
      return prev.filter((i) => i.id !== id);
    });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || reading) return;
    if (images.length === 0) {
      setError(ERRORS.EMPTY);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const sent = images;
      const form = new FormData();
      form.set("context", context);
      form.set("url", url);
      sent.forEach((i, n) => form.append("image", i.blob, `bild-${n + 1}.jpg`));
      const res = await fetch("/api/social/bildtexter", { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(ERRORS[data.error] ?? FALLBACK);
      } else {
        // Förra resultatets bilder som inte längre finns kvar i listan frigörs.
        result?.shown.filter((i) => !sent.includes(i)).forEach((i) => URL.revokeObjectURL(i.previewUrl));
        setResult({ texts: data.texts as ImageText[], shown: sent });
        setTimeout(() => resultRef.current?.focus(), 50);
      }
    } catch {
      setError(FALLBACK);
    } finally {
      setBusy(false);
    }
  }

  const input = "w-full border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:border-milou-500";

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:gap-10 lg:items-start">
      <form onSubmit={submit} className="space-y-6" aria-busy={busy}>
        <div>
          <p id="images-label" className="font-bold mb-2">
            Bilder <span className="font-normal text-gray-600">(upp till {MAX_IMAGES})</span>
          </p>
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void addFiles(e.dataTransfer.files);
            }}
            className={`flex flex-col items-center justify-center gap-1 px-4 py-8 border-2 border-dashed cursor-pointer text-sm text-center focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-milou-500 ${
              dragging ? "border-milou-500 bg-peach/30" : "border-gray-300 bg-white hover:border-milou-500"
            }`}
          >
            {reading ? <Loader2 className="w-6 h-6 animate-spin text-milou-500" aria-hidden /> : <ImagePlus className="w-6 h-6 text-milou-500" aria-hidden />}
            <span className="font-bold">{reading ? "Läser bilderna …" : "Välj bilder eller dra dem hit"}</span>
            <span className="text-xs text-gray-600">JPG, PNG, WebP eller GIF.</span>
            <input
              type="file"
              accept="image/*"
              multiple
              aria-labelledby="images-label"
              className="sr-only"
              onChange={(e) => {
                if (e.target.files) void addFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          {images.length > 0 && (
            <ul className="mt-3 grid grid-cols-3 gap-3">
              {images.map((img, n) => (
                <li key={img.id} className="relative bg-white border border-gray-200">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.previewUrl} alt={`Bild ${n + 1}`} className="w-full aspect-square object-cover" />
                  <p className="px-2 py-1 text-xs text-gray-600 truncate">{img.name}</p>
                  <button
                    type="button"
                    onClick={() => removeImage(img.id)}
                    aria-label={`Ta bort bild ${n + 1}`}
                    className="absolute top-1 right-1 w-6 h-6 flex items-center justify-center bg-gray-900/80 text-white hover:bg-milou-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
                  >
                    <X className="w-4 h-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <label htmlFor="context" className="font-bold block mb-2">
            Sammanhang <span className="font-normal text-gray-600">(valfritt)</span>
          </label>
          <textarea
            id="context"
            value={context}
            onChange={(e) => setContext(e.target.value)}
            maxLength={1000}
            rows={4}
            className={`${input} resize-y`}
            placeholder="Till exempel: kund, var bilden ska användas, önskat språk eller tonläge."
          />
        </div>

        <div>
          <label htmlFor="url" className="font-bold block mb-2">
            Hemsida <span className="font-normal text-gray-600">(valfritt)</span>
          </label>
          <input id="url" type="text" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} maxLength={500} className={input} placeholder="Till exempel: milou.se" />
          <p className="mt-1 text-xs text-gray-600">Sidans text läses för att få rätt namn och ton. Lägg till om bilderna hör till en kund.</p>
        </div>

        <div>
          <button
            type="submit"
            disabled={busy || reading}
            className="flex items-center gap-2 font-bold bg-milou-500 hover:bg-milou-600 disabled:opacity-50 text-white px-5 py-3"
          >
            {busy ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden /> : <Sparkles className="w-5 h-5" aria-hidden />}
            {busy ? "Skriver …" : "Skriv bildtexter"}
          </button>
          {!aiOn && <p className="mt-2 text-sm text-gray-600">AI är avstängt här, så verktyget kan inte skriva texter.</p>}
          <p role="alert" className="mt-2 text-sm text-milou-600 empty:hidden">
            {error}
          </p>
          <p className="mt-3 text-xs text-gray-600">Inget sparas: varken bilder eller texter.</p>
        </div>
      </form>

      <section ref={resultRef} tabIndex={-1} aria-label="Resultat" className="mt-10 lg:mt-0 outline-none">
        {!result ? (
          <div className="bg-white border border-dashed border-gray-300 px-6 py-12 text-gray-600">
            <h2 className="font-display font-extrabold text-xl text-gray-900 mb-2">Vad du får</h2>
            <ul className="list-disc pl-5 space-y-1 text-sm max-w-[60ch]">
              <li>Alt-text på högst {MAX_ALT} tecken, för skärmläsare och sök.</li>
              <li>Lång bildbeskrivning för grafer, infografik och bilder med mycket text.</li>
              <li>Bildtext att ha under bilden på webben.</li>
              <li>Filnamn och titel som går att använda direkt.</li>
              <li>Läs igenom texterna: AI:n kan tolka en bild fel, och ska aldrig hitta på fakta.</li>
            </ul>
          </div>
        ) : (
          <ul className="space-y-6">
            {result.texts.map((t, n) => (
              <li key={t.image} className="bg-white border border-gray-200 p-5 sm:flex sm:gap-5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={result.shown[n]?.previewUrl} alt={`Bild ${t.image}`} className="w-32 h-32 object-cover shrink-0 mb-4 sm:mb-0" />
                <dl className="space-y-3 min-w-0 flex-1 text-sm">
                  <Field label="Alt-text" value={t.alt} empty="Tom: bilden bedöms som ren dekor." extra={`${[...t.alt].length} tecken`} />
                  <Field label="Lång bildbeskrivning" value={t.longDescription} />
                  <Field label="Bildtext" value={t.caption} />
                  <Field label="Filnamn" value={t.filename} />
                  <Field label="Titel" value={t.title} />
                </dl>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Field({ label, value, empty = "—", extra }: { label: string; value: string; empty?: string; extra?: string }) {
  return (
    <div>
      <dt className="flex items-center justify-between gap-3">
        <span className="font-bold">
          {label} {extra && <span className="font-normal text-xs text-gray-600 tabular-nums">· {extra}</span>}
        </span>
        {value && <CopyButton value={value} />}
      </dt>
      <dd className={value ? "text-gray-900 break-words" : "text-gray-600"}>{value || empty}</dd>
    </div>
  );
}
