"use client";

import { useRef, useState } from "react";
import { InstagramPostMockup } from "@/components/case/social/InstagramPost";
import { LinkedInPostMockup } from "@/components/case/social/LinkedInPost";
import { TikTokPostMockup } from "@/components/case/social/TikTokPost";

export type Platform = "instagram" | "linkedin" | "tiktok";
/** Mallarna för sociala medier, i samma lista som enhetsmallarna. */
export const PLATFORMS: { id: Platform; label: string }[] = [
  { id: "instagram", label: "Instagram" },
  { id: "linkedin", label: "LinkedIn" },
  { id: "tiktok", label: "TikTok" },
];

/** Bredd och höjd i CSS-pixlar för inlägget och för telefonskärmen (iPhone X, 375 × 812). */
const POST_W = 375;
const SCREEN_H = 812;
/** Skärpa i den sparade bilden: 3 ger 1125 px bred, som en riktig iPhone-skärm. */
const PIXEL_RATIO = 3;

const num = (v: string) => Math.max(0, Math.floor(Number(v) || 0));

/** Längsta sidan på bilderna i inlägget. Skärmen är 1125 px bred; kamerafoton (6000 px) tappar Safari när inlägget blir bild. */
const MAX_SIDE = 2000;

/** Krymper en stor bild till MAX_SIDE och ger en lokal adress till den. */
async function shrink(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1) {
    bitmap.close();
    return URL.createObjectURL(file);
  }
  const c = document.createElement("canvas");
  c.width = Math.round(bitmap.width * scale);
  c.height = Math.round(bitmap.height * scale);
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, c.width, c.height);
  bitmap.close();
  // JPG förblir JPG; PNG och WebP blir PNG så att genomskinlighet finns kvar.
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, file.type === "image/jpeg" ? "image/jpeg" : "image/png", 0.92));
  return URL.createObjectURL(blob ?? file);
}

/**
 * Sociala inlägg (Instagram, LinkedIn, TikTok) med kundens bild och text. Siffror
 * visas bara om man fyller i dem: ett case ska inte visa påhittade resultat.
 */
export default function SocialPost({ platform, onUseInPhone, onError }: { platform: Platform; onUseInPhone: (img: HTMLImageElement) => void; onError: (msg: string) => void }) {
  const [username, setUsername] = useState("");
  const [headline, setHeadline] = useState("");
  const [text, setText] = useState("");
  const [time, setTime] = useState("");
  const [likes, setLikes] = useState("");
  const [comments, setComments] = useState("");
  const [media, setMedia] = useState<string[]>([]);
  const [avatar, setAvatar] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const post = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLDivElement>(null);

  function pick(files: FileList | null, use: (urls: string[]) => void) {
    Promise.all(Array.from(files ?? []).map(shrink))
      .then(use)
      .catch((e) => {
        console.error("case social bild", e);
        onError("Bilden gick inte att läsa. Använd PNG, JPG eller WebP.");
      });
  }

  function render(inScreen: boolean) {
    const common = { username: username || "kundnamn", userAvatar: avatar };
    if (platform === "instagram")
      return (
        <InstagramPostMockup
          {...common}
          location={headline}
          postDescription={text}
          timePosted={time}
          media={media}
          likesCount={num(likes)}
          commentsCount={num(comments)}
          showLikedBy={false}
          borderRadius={inScreen ? 0 : 12}
          // Komponenten byter hela style-objektet, så bakgrunden måste med.
          style={inScreen ? { background: "#fff", border: "none", borderRadius: 0 } : undefined}
        />
      );
    if (platform === "linkedin")
      return (
        <LinkedInPostMockup
          {...common}
          headline={headline}
          postText={text}
          timePosted={time || "1 tim"}
          mediaImage={media[0]}
          likesCount={num(likes)}
          commentsCount={num(comments)}
          borderRadius={inScreen ? 0 : 8}
        />
      );
    return (
      <TikTokPostMockup
        {...common}
        description={text}
        background={media[0]}
        likesCount={num(likes)}
        commentsCount={num(comments)}
        style={inScreen ? { height: "100%", aspectRatio: "auto", borderRadius: 0, background: "#111" } : undefined}
        topInset={inScreen ? 56 : 18}
      />
    );
  }

  async function toImage(node: HTMLElement | null): Promise<Blob | null> {
    if (!node) return null;
    const { toBlob } = await import("html-to-image");
    // skipFonts: inläggen använder systemets typsnitt, och sidans webbtypsnitt behöver inte bäddas in.
    const options = { pixelRatio: PIXEL_RATIO, skipFonts: true };
    // Safari ritar inte bilderna i inlägget första gången, så första varvet kastas.
    await toBlob(node, options);
    return toBlob(node, options);
  }

  async function download() {
    setBusy(true);
    try {
      const blob = await toImage(post.current);
      if (!blob) throw new Error("tom bild");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${platform}-inlagg.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (e) {
      console.error("case social", e);
      onError("Inlägget gick inte att spara som bild.");
    } finally {
      setBusy(false);
    }
  }

  async function usePhone() {
    setBusy(true);
    try {
      const blob = await toImage(screen.current);
      if (!blob) throw new Error("tom bild");
      const img = new Image();
      img.onload = () => onUseInPhone(img);
      img.src = URL.createObjectURL(blob);
    } catch (e) {
      console.error("case social", e);
      onError("Inlägget gick inte att lägga i telefonen.");
    } finally {
      setBusy(false);
    }
  }

  const input = "mt-1 block w-full rounded border border-gray-300 px-3 py-2 text-sm";
  const screenBg = platform === "linkedin" ? "#f4f2ee" : platform === "tiktok" ? "#111" : "#fff";

  return (
    <section aria-labelledby="socialt" className="space-y-4">
      <h2 id="socialt" className="font-bold text-plum-dark">
        2. Inlägget
      </h2>
      <div className="grid gap-8 md:grid-cols-[1fr_auto]">
        <div className="grid gap-3 sm:grid-cols-2 content-start">
          <label className="text-sm text-gray-700">
            Kontonamn
            <input value={username} onChange={(e) => setUsername(e.target.value)} className={input} />
          </label>
          {platform !== "tiktok" && (
            <label className="text-sm text-gray-700">
              {platform === "linkedin" ? "Rubrik under namnet" : "Plats"} (valfri)
              <input value={headline} onChange={(e) => setHeadline(e.target.value)} className={input} />
            </label>
          )}
          <label className="text-sm text-gray-700 sm:col-span-2">
            Text
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} className={input} />
          </label>
          <label className="text-sm text-gray-700">
            {platform === "instagram" ? "Bilder (flera blir karusell)" : platform === "tiktok" ? "Bild (stående 9:16)" : "Bild"}
            <input type="file" accept="image/png,image/jpeg,image/webp" multiple={platform === "instagram"} onChange={(e) => pick(e.target.files, setMedia)} className="mt-1 block text-sm" />
          </label>
          <label className="text-sm text-gray-700">
            Profilbild (valfri)
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => pick(e.target.files, (u) => setAvatar(u[0]))} className="mt-1 block text-sm" />
          </label>
          <label className="text-sm text-gray-700">
            Gilla-markeringar (tomt = visas inte)
            <input inputMode="numeric" value={likes} onChange={(e) => setLikes(e.target.value.replace(/\D/g, ""))} className={input} />
          </label>
          <label className="text-sm text-gray-700">
            Kommentarer (tomt = visas inte)
            <input inputMode="numeric" value={comments} onChange={(e) => setComments(e.target.value.replace(/\D/g, ""))} className={input} />
          </label>
          {platform !== "tiktok" && (
            <label className="text-sm text-gray-700">
              Tid (valfri, till exempel 2 dagar)
              <input value={time} onChange={(e) => setTime(e.target.value)} className={input} />
            </label>
          )}
          <div className="sm:col-span-2 flex flex-wrap gap-3 pt-2">
            <button onClick={() => void download()} disabled={busy || media.length === 0} className="milou-btn milou-btn-peach">
              Ladda ner inlägget (PNG)
            </button>
            <button onClick={() => void usePhone()} disabled={busy || media.length === 0} className="milou-btn milou-btn-outline">
              Lägg i iPhone-mallen
            </button>
          </div>
        </div>

        <div ref={post} style={{ width: POST_W }} className="self-start">
          {render(false)}
        </div>
      </div>

      {/* Telefonskärmen ritas utanför bild och blir sedan bilden i iPhone-mallen. */}
      <div aria-hidden inert className="fixed -left-[10000px] top-0">
        <div ref={screen} style={{ width: POST_W, height: SCREEN_H, background: screenBg, paddingTop: platform === "tiktok" ? 0 : 50 }}>
          {render(true)}
        </div>
      </div>
    </section>
  );
}

const THUMB_BG: Record<Platform, string> = {
  instagram: "linear-gradient(45deg,#f09433,#e6683c,#dc2743,#cc2366,#bc1888)",
  linkedin: "#0a66c2",
  tiktok: "linear-gradient(135deg,#111 60%,#25f4ee 60% 66%,#111 66% 80%,#fe2c55 80%)",
};

/**
 * Ruta för plattformen i mallistan. Inte en riktig förhandsvisning: komponenterna
 * har egna knappar, och en knapp får inte ligga i mallkortets knapp.
 */
export function SocialThumb({ platform }: { platform: Platform }) {
  const label = PLATFORMS.find((p) => p.id === platform)?.label;
  return (
    <div aria-hidden className="flex aspect-[4/3] items-center justify-center rounded text-2xl font-extrabold text-white" style={{ background: THUMB_BG[platform] }}>
      {label}
    </div>
  );
}
