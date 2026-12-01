import { describe, expect, it } from "vitest";
import type { Layer } from "ag-psd";
import { coverCrop, findScreen } from "./mockup";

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
    expect(res).toEqual({ ok: true, name: "PUT YOUR SCREEN HERE", rect: { x: 1081, y: 832, w: 1440, h: 900 } });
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

  it("avvisar mask, warp, annan blandning och perspektiv", () => {
    expect(findScreen({ children: [screen({ mask: {} })] }, true).ok).toBe(false);
    expect(findScreen({ children: [screen({ blendMode: "linear burn" })] }, true).ok).toBe(false);
    const warped = screen();
    warped.placedLayer!.warp = { style: "custom" };
    expect(findScreen({ children: [warped] }, true).ok).toBe(false);
    const skew = screen();
    skew.placedLayer!.transform = [100, 100, 500, 120, 500, 400, 100, 380];
    expect(findScreen({ children: [skew] }, true).ok).toBe(false);
  });
});

describe("coverCrop", () => {
  it("lång skärmdump: full bredd, från toppen", () => {
    expect(coverCrop(1440, 5000, { x: 0, y: 0, w: 1440, h: 900 })).toEqual({ x: 0, y: 0, w: 1440, h: 900 });
  });

  it("bred bild: centreras i sidled utan att töjas", () => {
    const c = coverCrop(3000, 900, { x: 0, y: 0, w: 1440, h: 900 });
    expect(c).toEqual({ x: 780, y: 0, w: 1440, h: 900 });
    expect(c.w / c.h).toBeCloseTo(1440 / 900);
  });
});
