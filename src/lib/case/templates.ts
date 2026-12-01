import type { Quad } from "./mockup";

/**
 * Förberedda mockup-mallar. Filerna (bg.jpg, thumb.jpg, screen.png och
 * ljuslagren) ligger i den privata bucketen case-mockups under mallens id,
 * eftersom licenserna inte tillåter att de delas i det publika repot. Listan
 * skrivs ut av scripts/case-mockups/upload.mjs.
 */
export const MOCKUP_BUCKET = "case-mockups";

export interface MockupLayer {
  file: string;
  blend: GlobalCompositeOperation;
  opacity: number;
  /** Klipps mot mallens clip.png, som i Photoshop. */
  clipped: boolean;
}

export interface MockupTemplate {
  id: string;
  label: string;
  category: string;
  width: number;
  height: number;
  /** Smarta objektets fyra hörn i mallen (med perspektiv). */
  quad: Quad;
  /** Smarta objektets egna proportioner, bredd / höjd. */
  aspect: number;
  /** Hur kundens bild blandas med bakgrunden (multiply ger tygveck på flaggan). */
  blend: GlobalCompositeOperation;
  /** Skärmen är klippt mot ett annat lager (clip.png), som flaggans tyg mot flaggformen. */
  clip: boolean;
  /** Lager ovanför bilden, nedifrån och upp (reflexer, högdagrar). */
  layers: MockupLayer[];
}

export const TEMPLATES: MockupTemplate[] = [
  { id: "macbook-silver", label: "MacBook", category: "Dator", width: 3600, height: 2600, quad: [1081, 832, 2521, 832, 2521, 1732, 1081, 1732], aspect: 1.6, blend: "source-over", clip: false, layers: [] },
  { id: "imac-pro", label: "iMac", category: "Dator", width: 5800, height: 4600, quad: [1631, 1322, 4191, 1322, 4191, 2762, 1631, 2762], aspect: 1.7778, blend: "source-over", clip: false, layers: [] },
  { id: "ipad-landscape", label: "iPad liggande", category: "Surfplatta", width: 5400, height: 4800, quad: [1769.2, 1832.7, 3242.7, 1476.9, 3938, 2493.3, 2462, 3021], aspect: 1.3333, blend: "source-over", clip: false, layers: [] },
  { id: "iphone-x", label: "iPhone", category: "Mobil", width: 5400, height: 4800, quad: [2275, 1424, 3126, 1424, 3126, 3268, 2275, 3268], aspect: 0.4618, blend: "source-over", clip: true, layers: [] },
  { id: "flagga", label: "Beachflagga", category: "Print", width: 3000, height: 2300, quad: [1254, 193, 1827, 193, 1827, 1823, 1254, 1823], aspect: 0.3515, blend: "multiply", clip: true, layers: [{ file: "layer-0.png", blend: "screen", opacity: 1, clipped: true }] },
];

/** Filerna en mall behöver, i bucketen. */
export const templateFiles = (t: MockupTemplate) =>
  ["bg.jpg", "thumb.jpg", "screen.png", ...(t.clip ? ["clip.png"] : []), ...t.layers.map((l) => l.file)].map((f) => `${t.id}/${f}`);
