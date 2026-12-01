import type { Layer, Psd } from "ag-psd";

/**
 * Mockups ur PSD (proof of concept). Bakgrunden är PSD:ns egen sammanslagna
 * bild, som Photoshop har ritat med alla effekter. Kundens bild läggs sedan
 * i det smarta objektets rektangel. Det blir rätt bara om inget syns ovanför
 * det smarta objektet och det är en rak rektangel med vanlig blandning, så
 * allt annat avvisas med ett skäl i stället för att ritas fel.
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type ScreenResult = { ok: true; name: string; rect: Rect } | { ok: false; reason: string };

interface Leaf {
  layer: Layer;
  visible: boolean;
  /** Någon grupp ovanför lagret är halvgenomskinlig eller har annan blandning än genomsläpp/normal. */
  groupEffect: boolean;
}

/** Alla lager utan barn, nedifrån och upp (ag-psd listar barnen nedifrån och upp). */
function leaves(layers: Layer[] | undefined, visible = true, groupEffect = false, out: Leaf[] = []): Leaf[] {
  for (const layer of layers ?? []) {
    const v = visible && !layer.hidden;
    if (layer.children) {
      const fx = groupEffect || (layer.opacity ?? 1) < 1 || !["pass through", "normal", undefined].includes(layer.blendMode);
      leaves(layer.children, v, fx, out);
    } else out.push({ layer, visible: v, groupEffect });
  }
  return out;
}

const shows = (l: Leaf) => l.visible && (l.layer.opacity ?? 1) > 0;

/** Ytan där kundens bild ska in: det översta synliga smarta objektet, om PSD:n går att använda. */
export function findScreen(psd: Pick<Psd, "children">, hasComposite: boolean): ScreenResult {
  if (!hasComposite) return { ok: false, reason: "PSD:n saknar sammanslagen bild. Spara om den i Photoshop med Maximera kompatibilitet påslaget." };
  const all = leaves(psd.children);
  const index = all.findLastIndex((l) => shows(l) && l.layer.placedLayer);
  if (index < 0) return { ok: false, reason: "Hittar inget synligt smart objekt att lägga bilden i." };
  const { layer, groupEffect } = all[index];
  const above = all.slice(index + 1).filter(shows);
  if (above.length) return { ok: false, reason: `Lager ovanför skärmen (${above.map((l) => l.layer.name).join(", ")}) stöds inte än.` };
  if ((layer.blendMode ?? "normal") !== "normal" || (layer.opacity ?? 1) < 1 || groupEffect)
    return { ok: false, reason: "Skärmen har en blandning eller genomskinlighet som inte stöds än." };
  if (layer.mask) return { ok: false, reason: "Skärmen har en mask, som inte stöds än." };
  const placed = layer.placedLayer!;
  if (placed.warp && placed.warp.style && placed.warp.style !== "none") return { ok: false, reason: "Skärmen är förvrängd (warp), som inte stöds än." };
  const t = placed.transform;
  if (!t || t.length !== 8) return { ok: false, reason: "Hittar inte skärmens hörn." };
  const [x0, y0, x1, y1, x2, y2, x3, y3] = t;
  const near = (a: number, b: number) => Math.abs(a - b) <= 1;
  if (!(near(y0, y1) && near(x1, x2) && near(y2, y3) && near(x3, x0)) || x1 <= x0 || y3 <= y0)
    return { ok: false, reason: "Skärmen står snett (perspektiv), som inte stöds än." };
  return { ok: true, name: layer.name ?? "", rect: { x: x0, y: y0, w: x1 - x0, h: y3 - y0 } };
}

/**
 * Del av bilden som fyller rektangeln utan att töjas: skalas tills den täcker,
 * centreras i sidled och börjar uppifrån (en skärmdump av en sajt ska visa toppen).
 */
export function coverCrop(imgW: number, imgH: number, rect: Rect): Rect {
  const scale = Math.max(rect.w / imgW, rect.h / imgH);
  const w = rect.w / scale;
  const h = rect.h / scale;
  return { x: (imgW - w) / 2, y: 0, w, h };
}
