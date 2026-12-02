import type { Layer, Psd } from "ag-psd";

/**
 * Mockups. Bakgrunden är ritad av Photoshop: en förberedd mall eller en
 * uppladdad PSD:s sammanslagna bild. Kundens bild läggs i det smarta objektets
 * fyra hörn, med perspektiv. En uppladdad PSD blir rätt bara om inget syns
 * ovanför det smarta objektet och det har vanlig blandning utan mask och
 * warp, så allt annat avvisas med ett skäl i stället för att ritas fel.
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Fyra hörn: uppe till vänster, uppe till höger, nere till höger, nere till vänster (x, y efter varandra). */
export type Quad = [number, number, number, number, number, number, number, number];

export type ScreenResult = { ok: true; name: string; quad: Quad; aspect: number } | { ok: false; reason: string };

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
  // Perspektiv ligger i nonAffineTransform; transform är då bara den omslutande rektangeln.
  const t = placed.nonAffineTransform ?? placed.transform;
  if (!t || t.length !== 8) return { ok: false, reason: "Hittar inte skärmens hörn." };
  const aspect = placed.width && placed.height ? placed.width / placed.height : edges(t as Quad).w / edges(t as Quad).h;
  return { ok: true, name: layer.name ?? "", quad: [...t] as Quad, aspect };
}

const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(bx - ax, by - ay);

/** Längsta övre/undre och vänstra/högra kanten. */
export function edges(q: Quad) {
  return { w: Math.max(dist(q[0], q[1], q[2], q[3]), dist(q[6], q[7], q[4], q[5])), h: Math.max(dist(q[0], q[1], q[6], q[7]), dist(q[2], q[3], q[4], q[5])) };
}

/** Rak rektangel (inom en pixel)? Då räcker en vanlig drawImage. */
export function rectOf(q: Quad): Rect | null {
  const near = (a: number, b: number) => Math.abs(a - b) <= 1;
  const [x0, y0, x1, y1, x2, y2, x3, y3] = q;
  if (!(near(y0, y1) && near(x1, x2) && near(y2, y3) && near(x3, x0)) || x1 <= x0 || y3 <= y0) return null;
  return { x: x0, y: y0, w: x1 - x0, h: y3 - y0 };
}

/**
 * Matris (3×3, radvis) som för enhetskvadraten (u, v) till hörnen i q
 * (Heckbert, square-to-quad). (0,0) → hörn 0, (1,0) → 1, (1,1) → 2, (0,1) → 3.
 */
export function squareToQuad(q: Quad): number[] {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = q;
  const sx = x0 - x1 + x2 - x3;
  const sy = y0 - y1 + y2 - y3;
  const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / den;
  const h = (dx1 * sy - sx * dy1) / den;
  return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
}

export function invert3(m: number[]): number[] {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  return [A, -(b * i - c * h), b * f - c * e, B, a * i - c * g, -(a * f - c * d), C, -(a * h - b * g), a * e - b * d].map((v) => v / det);
}

/** Punkten (x, y) i bilden som (u, v) i enhetskvadraten, via den inverterade matrisen. */
export function project(m: number[], x: number, y: number): [number, number] {
  const w = m[6] * x + m[7] * y + m[8];
  return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w];
}

/** Ritar källan i fyrhörningen pixel för pixel (canvas klarar inte perspektiv själv). */
function warpInto(ctx: CanvasRenderingContext2D, src: HTMLCanvasElement, q: Quad) {
  const xs = [q[0], q[2], q[4], q[6]], ys = [q[1], q[3], q[5], q[7]];
  const bx = Math.max(0, Math.floor(Math.min(...xs))), by = Math.max(0, Math.floor(Math.min(...ys)));
  const bw = Math.min(ctx.canvas.width, Math.ceil(Math.max(...xs))) - bx, bh = Math.min(ctx.canvas.height, Math.ceil(Math.max(...ys))) - by;
  if (bw <= 0 || bh <= 0) return;
  const inv = invert3(squareToQuad(q));
  const sw = src.width, sh = src.height;
  const s = src.getContext("2d")!.getImageData(0, 0, sw, sh).data;
  const out = ctx.createImageData(bw, bh);
  const d = out.data;
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const [u, v] = project(inv, bx + x + 0.5, by + y + 0.5);
      if (u < 0 || u > 1 || v < 0 || v > 1) continue;
      // Bilinjär sampling.
      const fx = Math.min(sw - 1, Math.max(0, u * sw - 0.5)), fy = Math.min(sh - 1, Math.max(0, v * sh - 0.5));
      const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(sw - 1, x0 + 1), y1 = Math.min(sh - 1, y0 + 1);
      const ax = fx - x0, ay = fy - y0;
      const i00 = (y0 * sw + x0) * 4, i10 = (y0 * sw + x1) * 4, i01 = (y1 * sw + x0) * 4, i11 = (y1 * sw + x1) * 4;
      const o = (y * bw + x) * 4;
      for (let k = 0; k < 4; k++) {
        const top = s[i00 + k] + (s[i10 + k] - s[i00 + k]) * ax;
        const bottom = s[i01 + k] + (s[i11 + k] - s[i01 + k]) * ax;
        d[o + k] = top + (bottom - top) * ay;
      }
    }
  }
  ctx.putImageData(out, bx, by);
}

/** En mockup redo att ritas: en förberedd mall eller en uppladdad PSD. */
export interface Mockup {
  name: string;
  width: number;
  height: number;
  bg: CanvasImageSource;
  quad: Quad;
  /** Smarta objektets egna proportioner (bredd / höjd), som bilden beskärs till. */
  aspect: number;
  /** Skärmens form (vit med genomskinlighet). Saknas den används hela fyrhörningen. */
  screen?: CanvasImageSource;
  /** Formen som skärmen och klippta lager klipps mot (som en klippmask i Photoshop). */
  clip?: CanvasImageSource;
  blend: GlobalCompositeOperation;
  layers: { img: CanvasImageSource; blend: GlobalCompositeOperation; opacity: number; clipped?: boolean }[];
}

/** Behåller bara det i canvasen som täcks av formen. */
function keepInside(c: HTMLCanvasElement, shape: CanvasImageSource) {
  const ctx = c.getContext("2d")!;
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(shape, 0, 0, c.width, c.height);
  ctx.globalCompositeOperation = "source-over";
}

/**
 * Ritar mockupen, med kundens bild i skärmen om den finns. Körs i webbläsaren.
 * tint färgar bakgrunden (multiply), så att skuggor och mönster i fotot finns kvar.
 */
export function drawMockup(target: HTMLCanvasElement, m: Mockup, image: HTMLImageElement | null, tint?: string) {
  target.width = m.width;
  target.height = m.height;
  const ctx = target.getContext("2d")!;
  ctx.drawImage(m.bg, 0, 0, m.width, m.height);
  if (tint) {
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, m.width, m.height);
    ctx.globalCompositeOperation = "source-over";
  }
  if (!image) return;
  // Bilden ritas först på ett eget lager, klipps till skärmens form och blandas sedan in.
  const layer = document.createElement("canvas");
  layer.width = m.width;
  layer.height = m.height;
  const lc = layer.getContext("2d")!;
  // Bilden beskärs till skärmens proportioner i ungefär den storlek den får i mockupen.
  const e = edges(m.quad);
  const sw = Math.round(Math.min(4096, Math.max(e.w, e.h * m.aspect)));
  const sh = Math.round(sw / m.aspect);
  const src = document.createElement("canvas");
  src.width = sw;
  src.height = sh;
  const sc = src.getContext("2d")!;
  // Vit botten först, så att en genomskinlig bild inte släpper fram bakgrunden.
  sc.fillStyle = "#fff";
  sc.fillRect(0, 0, sw, sh);
  const crop = coverCrop(image.naturalWidth, image.naturalHeight, sw, sh);
  sc.imageSmoothingQuality = "high";
  sc.drawImage(image, crop.x, crop.y, crop.w, crop.h, 0, 0, sw, sh);
  const rect = rectOf(m.quad);
  if (rect) {
    lc.imageSmoothingQuality = "high";
    lc.drawImage(src, rect.x, rect.y, rect.w, rect.h);
  } else warpInto(lc, src, m.quad);
  if (m.screen) keepInside(layer, m.screen);
  if (m.clip) keepInside(layer, m.clip);
  ctx.globalCompositeOperation = m.blend;
  ctx.drawImage(layer, 0, 0);
  for (const l of m.layers) {
    let img: CanvasImageSource = l.img;
    if (l.clipped && m.clip) {
      lc.clearRect(0, 0, m.width, m.height);
      lc.drawImage(l.img, 0, 0, m.width, m.height);
      keepInside(layer, m.clip);
      img = layer;
    }
    ctx.globalCompositeOperation = l.blend;
    ctx.globalAlpha = l.opacity;
    ctx.drawImage(img, 0, 0, m.width, m.height);
  }
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
}

/**
 * Del av bilden som fyller en yta på w × h utan att töjas: skalas tills den täcker,
 * centreras i sidled och börjar uppifrån (en skärmdump av en sajt ska visa toppen).
 */
export function coverCrop(imgW: number, imgH: number, targetW: number, targetH: number): Rect {
  const scale = Math.max(targetW / imgW, targetH / imgH);
  const w = targetW / scale;
  const h = targetH / scale;
  return { x: (imgW - w) / 2, y: 0, w, h };
}
