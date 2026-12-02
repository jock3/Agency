"use client";

import { useEffect, useRef, useState } from "react";
import PageHeader from "@/components/PageHeader";
import { drawMockup, findScreen, type Mockup } from "@/lib/case/mockup";
import type { MockupTemplate } from "@/lib/case/templates";
import DropZone from "./DropZone";
import SocialPost, { PLATFORMS, SocialThumb, type Platform } from "./SocialPost";

const saveBlob = (blob: Blob, name: string) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

/** Milou-färger för iPhone-mallens bakgrund. Ingen färg = fotots egen grå. */
const TINTS: { label: string; color?: string }[] = [
  { label: "Grå (original)" },
  { label: "Ljusbeige", color: "#FFDED0" },
  { label: "Persika", color: "#FFBFB6" },
  { label: "Ljusröd", color: "#FF999C" },
  { label: "Milou-röd", color: "#E60330" },
  { label: "Lila", color: "#5B173C" },
  { label: "Mörklila", color: "#35132B" },
];

/** Bild från en signerad adress, läsbar för canvas (annars går mockupen inte att spara). */
const loadUrl = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(src));
    img.src = src;
  });

/** Case: kundens bild i en mockup, som PNG eller JPG. Mallarna är förberedda; en egen PSD går också. Inget sparas. */
export default function CasePage() {
  const [templates, setTemplates] = useState<MockupTemplate[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [mockup, setMockup] = useState<Mockup | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tint, setTint] = useState<string | undefined>();
  const canvas = useRef<HTMLCanvasElement>(null);
  const social = PLATFORMS.find((p) => `social:${p.id}` === selected)?.id ?? null;

  function pickSocial(p: Platform) {
    setError(null);
    setSelected(`social:${p}`);
    setMockup(null);
    setImage(null);
  }

  useEffect(() => {
    fetch("/api/case/mockups")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { templates: MockupTemplate[]; urls: Record<string, string> }) => {
        setTemplates(d.templates);
        setUrls(d.urls);
      })
      .catch(() => setError("Mallarna gick inte att hämta. Ladda om sidan."));
  }, []);

  /** Laddar en mall. Från ett socialt inlägg laddas iPhone-mallen utan att valet i listan byts. */
  async function pickTemplate(t: MockupTemplate, select = true) {
    setError(null);
    if (select) {
      // Bilden från ett socialt inlägg hör inte hemma i en annan mall.
      if (social) setImage(null);
      setSelected(t.id);
    }
    setBusy("Hämtar mallen …");
    try {
      const url = (f: string) => urls[`${t.id}/${f}`] ?? "";
      const [bg, screen, clip, ...layers] = await Promise.all([
        loadUrl(url("bg.jpg")),
        loadUrl(url("screen.png")),
        t.clip ? loadUrl(url("clip.png")) : undefined,
        ...t.layers.map((l) => loadUrl(url(l.file))),
      ]);
      setMockup({
        name: t.id,
        width: t.width,
        height: t.height,
        bg,
        quad: t.quad,
        aspect: t.aspect,
        screen,
        clip,
        blend: t.blend,
        layers: t.layers.map((l, i) => ({ img: layers[i]!, blend: l.blend, opacity: l.opacity, clipped: l.clipped })),
      });
    } catch (e) {
      console.error("case template", e);
      setError("Mallen gick inte att hämta. Ladda om sidan och försök igen.");
    } finally {
      setBusy(null);
    }
  }

  async function loadPsd(file: File) {
    setError(null);
    setSelected(null);
    setBusy("Läser PSD-filen …");
    try {
      // Läses bara här, så att resten av Agency inte bär PSD-läsaren.
      const { readPsd } = await import("ag-psd");
      const psd = readPsd(await file.arrayBuffer(), { skipLayerImageData: true, skipThumbnail: true, skipLinkedFilesData: true });
      const screen = findScreen(psd, Boolean(psd.canvas));
      if (!screen.ok) return setError(screen.reason);
      setMockup({ name: file.name.replace(/\.psd$/i, ""), width: psd.width, height: psd.height, bg: psd.canvas!, quad: screen.quad, aspect: screen.aspect, blend: "source-over", layers: [] });
    } catch (e) {
      console.error("case psd", e);
      setError("PSD-filen gick inte att läsa.");
    } finally {
      setBusy(null);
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
    // Färgen gäller bara iPhone-mallen, vars bakgrund annars är grå.
    if (canvas.current && mockup) drawMockup(canvas.current, mockup, image, mockup.name === "iphone-x" ? tint : undefined);
  }, [mockup, image, tint]);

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
      <PageHeader title="Case" description="Lägg kundens bild i en mockup och ladda ner den till caset. Inget sparas." />
      <main className="max-w-7xl mx-auto px-6 md:px-8 pt-12 pb-16 space-y-10">
        <section aria-labelledby="mall">
          <h2 id="mall" className="font-bold text-plum-dark">
            1. Välj mall
          </h2>
          <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {templates.map((t) => (
              <button
                key={t.id}
                onClick={() => void pickTemplate(t)}
                aria-pressed={selected === t.id}
                disabled={Boolean(busy)}
                className={`bg-white rounded-lg text-left p-2 border-2 ${selected === t.id ? "border-plum-dark" : "border-gray-200"}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- signerad adress, ingen bildoptimering */}
                <img src={urls[`${t.id}/thumb.jpg`]} alt="" className="w-full aspect-[4/3] object-cover rounded" />
                <span className="block mt-2 text-xs text-gray-600">{t.category}</span>
                <span className="block font-bold text-plum-dark">{t.label}</span>
              </button>
            ))}
            {PLATFORMS.map((p) => (
              <button
                key={p.id}
                onClick={() => pickSocial(p.id)}
                aria-pressed={social === p.id}
                disabled={Boolean(busy)}
                className={`bg-white rounded-lg text-left p-2 border-2 ${social === p.id ? "border-plum-dark" : "border-gray-200"}`}
              >
                <SocialThumb platform={p.id} />
                <span className="block mt-2 text-xs text-gray-600">Sociala medier</span>
                <span className="block font-bold text-plum-dark">{p.label}</span>
              </button>
            ))}
          </div>
          <label className="block mt-4 text-sm text-gray-700">
            Eller en egen PSD med ett smart objekt rakt framifrån:{" "}
            <input type="file" accept=".psd" disabled={Boolean(busy)} onChange={(e) => e.target.files?.[0] && void loadPsd(e.target.files[0])} className="text-sm" />
          </label>
        </section>

        {social ? (
          <SocialPost
            platform={social}
            onError={setError}
            onUseInPhone={(img) => {
              const phone = templates.find((t) => t.id === "iphone-x");
              if (!phone) return setError("iPhone-mallen saknas.");
              setImage(img);
              void pickTemplate(phone, false).then(() => canvas.current?.scrollIntoView({ behavior: "smooth" }));
            }}
          />
        ) : (
          <DropZone
            className="max-w-xl"
            label={
              <>
                <span className="font-bold text-plum-dark">2. Bild till skärmen</span>
                <span className="block text-sm text-gray-600">Fyller ytan utan att töjas och visas från toppen. Passar en skärmdump av en sajt eller ett tryckoriginal.</span>
              </>
            }
            onFiles={(f) => f[0] && loadImage(f[0])}
            onReject={setError}
          />
        )}

        {busy && (
          <p role="status" className="text-gray-700">
            {busy}
          </p>
        )}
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
            {mockup.name === "iphone-x" && (
              <fieldset className="flex flex-wrap items-center gap-2">
                <legend className="text-sm text-gray-700 mb-2">Bakgrundsfärg</legend>
                {TINTS.map((t) => (
                  <button
                    key={t.label}
                    onClick={() => setTint(t.color)}
                    aria-pressed={tint === t.color}
                    title={t.label}
                    className={`h-9 w-9 rounded-full border-2 ${tint === t.color ? "border-plum-dark ring-2 ring-plum-dark ring-offset-2" : "border-gray-300"}`}
                    style={{ background: t.color ?? "#eaeaea" }}
                  >
                    <span className="sr-only">{t.label}</span>
                  </button>
                ))}
              </fieldset>
            )}
            <canvas ref={canvas} aria-label={`Förhandsvisning av ${mockup.name}`} className="w-full h-auto rounded-lg border border-gray-200 bg-white" />
          </section>
        )}
      </main>
    </div>
  );
}
