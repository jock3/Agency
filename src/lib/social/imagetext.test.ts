import { describe, expect, it } from "vitest";
import { parseImageTexts, slugify } from "./imagetext";
import { MAX_ALT } from "./imagetext-types";

const item = (image: number, over: Record<string, unknown> = {}) => ({
  image,
  alt: "En röd cykel",
  longDescription: "Lång text.",
  caption: "Cykeln",
  filename: "Röd Cykel Å",
  title: "Röd cykel",
  ...over,
});

describe("slugify", () => {
  it("ger säkra filnamn utan åäö", () => {
    expect(slugify("Röd Cykel Å – 2026!")).toBe("rod-cykel-a-2026");
    expect(slugify("   ")).toBe("");
  });
});

describe("parseImageTexts", () => {
  it("ger en text per bild och kortar för långa alt-texter", () => {
    const raw = JSON.stringify({ images: [item(2), item(1, { alt: "x".repeat(300) })] });
    const out = parseImageTexts(raw, 2);
    expect(out?.map((t) => t.image)).toEqual([1, 2]);
    expect(out?.[0].alt.length).toBe(MAX_ALT);
    expect(out?.[1].filename).toBe("rod-cykel-a");
  });

  it("ger null om en bild saknas eller svaret är trasigt", () => {
    expect(parseImageTexts(JSON.stringify({ images: [item(1)] }), 2)).toBeNull();
    expect(parseImageTexts("inte json", 1)).toBeNull();
  });
});
