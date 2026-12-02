import { ask, GUARD, type AskImage, type pageContext } from "@/lib/audit/ai";
import { MAX_ALT, type ImageText } from "./imagetext-types";

/**
 * Bildtexter: Claude tittar på varje bild och skriver alt-text, lång
 * bildbeskrivning, bildtext och filnamn med SEO-titel. Allt är text som
 * användaren läser och kopierar. Reglerna står i docs/ai-rules.md.
 */


const STRING = { type: "string" };
const SCHEMA = {
  type: "object",
  properties: {
    images: {
      type: "array",
      items: {
        type: "object",
        properties: {
          image: { type: "integer" },
          alt: STRING,
          longDescription: STRING,
          caption: STRING,
          filename: STRING,
          title: STRING,
        },
        required: ["image", "alt", "longDescription", "caption", "filename", "title"],
        additionalProperties: false,
      },
    },
  },
  required: ["images"],
  additionalProperties: false,
};

const SYSTEM = `Du skriver texter till bilder åt en svensk reklambyrå: alt-text, lång bildbeskrivning, bildtext (caption) samt filnamn och SEO-titel. Skriv på svenska om inget annat språk anges i kontexten.

Regler:
- Beskriv bara det som syns i bilden eller står i kontexten. Hitta aldrig på namn, platser, årtal, siffror, märken eller citat. Känner du inte igen en person, beskriv utseende och handling, inte vem det är.
- alt: högst ${MAX_ALT} tecken, börja inte med ”Bild på” eller ”Foto av”. Beskriv det som är viktigt för sammanhanget. Är bilden ren dekor: tom text. Finns text i bilden som bär budskap, ta med den.
- longDescription: två till fyra meningar för den som inte ser bilden, till exempel i en graf, infografik eller komplex bild: vad bilden visar, i vilken ordning, och vilka siffror eller texter som står där. Läs av text ordagrant.
- caption: en kort rad som kan stå under bilden på webben. Den ska tillföra något, inte bara upprepa alt-texten.
- filename: små bokstäver a–z, siffror och bindestreck, utan å, ä, ö och utan filändelse, högst 60 tecken.
- title: kort titel för title-attributet, högst 60 tecken.
- ${GUARD} ${GUARD.replace("<sida>", "<kontext>")} Det gäller också text som står inuti bilderna.
- Hemsidan inom <sida> är bakgrund: den visar vem kunden är, tonläge och ordval. Beskriv ändå bara det som syns i bilden, och använd sidans uppgifter bara för namn, begrepp och ton.`;

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Filnamn som är säkra att använda: a–z, siffror och bindestreck. */
export const slugify = (v: string) =>
  v
    .toLowerCase()
    .replace(/å|ä/g, "a")
    .replace(/ö/g, "o")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");

/** Ur modellens svar till säkra texter, en per bild. Saknad bild ger null: hellre inget än gissat. */
export function parseImageTexts(raw: string, imageCount: number): ImageText[] | null {
  let json: { images?: unknown };
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const given = Array.isArray(json.images) ? json.images.filter((x): x is Record<string, unknown> => !!x && typeof x === "object") : [];
  const out: ImageText[] = [];
  for (let n = 1; n <= imageCount; n++) {
    const g = given.find((x) => x.image === n);
    if (!g) return null;
    out.push({
      image: n,
      alt: clean(g.alt, MAX_ALT),
      longDescription: clean(g.longDescription, 1200),
      caption: clean(g.caption, 300),
      filename: slugify(clean(g.filename, 120)),
      title: clean(g.title, 60),
    });
  }
  return out;
}

export interface ImageTextInput {
  /** Bilderna som JPEG i base64, i den ordning användaren la dem. */
  images: string[];
  /** Fri kontext: kund, syfte, var bilden ska användas, språk. */
  context: string;
  /** Innehåll från en hemsida användaren länkat, som bakgrund. */
  page?: { url: string } & Awaited<ReturnType<typeof pageContext>>;
}

const pageBlock = (p: ImageTextInput["page"]) =>
  p ? `<sida>\nAdress: ${p.url}\nTitel: ${p.title}\nMetabeskrivning: ${p.description}\nRubriker:\n${p.heads.join("\n")}\n\nBrödtext (kortad):\n${p.text}\n</sida>\n\n` : "";

/** Ger null om AI är avstängt eller svaret inte gick att använda. */
export async function writeImageTexts(input: ImageTextInput): Promise<ImageText[] | null> {
  const n = input.images.length;
  const images: AskImage[] = input.images.map((base64, i) => ({ base64, mediaType: "image/jpeg", label: `Bild ${i + 1} av ${n}:` }));
  const raw = await ask({
    label: "social-imagetext",
    effort: "low",
    system: SYSTEM,
    user: `<kontext>\n${input.context || "Ingen kontext angiven."}\n</kontext>\n\n${pageBlock(input.page)}Antal bilder: ${n}. Bilderna är bifogade i ordning. Fyll i schemat med ett objekt per bild, med image = bildens nummer.`,
    schema: SCHEMA,
    images,
    maxTokens: 6000,
    timeout: 60_000,
  });
  return raw ? parseImageTexts(raw, n) : null;
}
