import { describe, expect, it } from "vitest";
import type { Layer } from "ag-psd";
import { coverCrop, findScreen, invert3, project, rectOf, squareToQuad, type Quad } from "./mockup";

const screen = (extra: Partial<Layer> = {}): Layer => ({
  name: "PUT YOUR SCREEN HERE",
  blendMode: "normal",
  opacity: 1,
  placedLayer: { id: "x", type: "raster", transform: [1081, 832, 2521, 832, 2521, 1732, 1081, 1732] },
  ...extra,
});

describe("findScreen", () => {
  it("hittar skärmen i en MacBook-mockup", () => {
    const res = findScreen({ children: [{ name: "bg" }, { name: "MacBook", children: [{ name: "shape" }] }, screen()] }, true);
    expect(res).toMatchObject({ ok: true, name: "PUT YOUR SCREEN HERE", quad: [1081, 832, 2521, 832, 2521, 1732, 1081, 1732] });
  });

  it("avvisar PSD utan sammanslagen bild", () => {
    expect(findScreen({ children: [screen()] }, false).ok).toBe(false);
  });

  it("avvisar när ett synligt lager ligger ovanför skärmen", () => {
    const res = findScreen({ children: [screen(), { name: "Layer 2", opacity: 1 }] }, true);
    expect(res).toMatchObject({ ok: false, reason: expect.stringContaining("Layer 2") });
  });

  it("bryr sig inte om dolda lager ovanför", () => {
    expect(findScreen({ children: [screen(), { name: "dold", hidden: true }, { name: "tom", opacity: 0 }] }, true).ok).toBe(true);
  });

  it("tar perspektivet ur nonAffineTransform och proportionerna ur smarta objektet", () => {
    const tilted = screen();
    tilted.placedLayer!.nonAffineTransform = [1769, 1833, 3243, 1477, 3938, 2493, 2462, 3021];
    tilted.placedLayer!.width = 2048;
    tilted.placedLayer!.height = 1536;
    expect(findScreen({ children: [tilted] }, true)).toMatchObject({ ok: true, quad: [1769, 1833, 3243, 1477, 3938, 2493, 2462, 3021], aspect: 2048 / 1536 });
  });

  it("avvisar mask, warp och annan blandning", () => {
    expect(findScreen({ children: [screen({ mask: {} })] }, true).ok).toBe(false);
    expect(findScreen({ children: [screen({ blendMode: "linear burn" })] }, true).ok).toBe(false);
    const warped = screen();
    warped.placedLayer!.warp = { style: "custom" };
    expect(findScreen({ children: [warped] }, true).ok).toBe(false);
  });
});

describe("perspektiv", () => {
  const q: Quad = [1769, 1833, 3243, 1477, 3938, 2493, 2462, 3021];

  it("hörnen i bilden blir hörnen i enhetskvadraten", () => {
    const inv = invert3(squareToQuad(q));
    const corners = [[0, 0], [1, 0], [1, 1], [0, 1]];
    corners.forEach(([u, v], i) => {
      const [pu, pv] = project(inv, q[i * 2], q[i * 2 + 1]);
      expect(pu).toBeCloseTo(u, 6);
      expect(pv).toBeCloseTo(v, 6);
    });
  });

  it("rak rektangel känns igen, sned gör det inte", () => {
    expect(rectOf([10, 20, 110, 20, 110, 70, 10, 70])).toEqual({ x: 10, y: 20, w: 100, h: 50 });
    expect(rectOf(q)).toBeNull();
  });
});

describe("coverCrop", () => {
  it("lång skärmdump: full bredd, från toppen", () => {
    expect(coverCrop(1440, 5000, 1440, 900)).toEqual({ x: 0, y: 0, w: 1440, h: 900 });
  });

  it("bred bild: centreras i sidled utan att töjas", () => {
    const c = coverCrop(3000, 900, 1440, 900);
    expect(c).toEqual({ x: 780, y: 0, w: 1440, h: 900 });
    expect(c.w / c.h).toBeCloseTo(1440 / 900);
  });
});
