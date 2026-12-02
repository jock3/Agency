import { NextRequest, NextResponse } from "next/server";
import { aiEnabled, pageContext } from "@/lib/audit/ai";
import { FetchError, normalizeUrl } from "@/lib/audit/fetch";
import { MAX_IMAGES } from "@/lib/social/checks";
import { writeImageTexts } from "@/lib/social/imagetext";

export const maxDuration = 90;

const MAX_IMAGE_BYTES = 1_500_000;
// Vercel tar emot högst 4,5 MB per anrop.
const MAX_TOTAL_BYTES = 4_000_000;
const MAX_CONTEXT = 1000;

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** JPEG börjar med FF D8 FF. Webbläsaren skickar alltid JPEG, så allt annat avvisas. */
const isJpeg = (b: Buffer) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

/**
 * Intern, bakom inloggning via proxy (hör till verktyget "social"). Skriver
 * alt-text, bildbeskrivning, bildtext och filnamn per bild. Ingenting sparas.
 */
export async function POST(request: NextRequest) {
  const form = await request.formData().catch(() => null);
  if (!form) return fail("BAD_REQUEST");

  const ctx = form.get("context");
  const context = typeof ctx === "string" ? ctx.trim().slice(0, MAX_CONTEXT) : "";

  const rawUrl = form.get("url");
  const link = typeof rawUrl === "string" ? rawUrl.trim().slice(0, 500) : "";

  const files = form.getAll("image").filter((f): f is File => typeof f !== "string");
  if (files.length === 0) return fail("EMPTY");
  if (files.length > MAX_IMAGES) return fail("TOO_MANY_IMAGES");

  const images: string[] = [];
  let total = 0;
  for (const f of files) {
    if (f.size > MAX_IMAGE_BYTES) return fail("IMAGE_TOO_LARGE", 413);
    total += f.size;
    if (total > MAX_TOTAL_BYTES) return fail("IMAGE_TOO_LARGE", 413);
    const buf = Buffer.from(await f.arrayBuffer());
    if (!isJpeg(buf)) return fail("BAD_IMAGE");
    images.push(buf.toString("base64"));
  }

  if (!aiEnabled()) return fail("AI_DISABLED", 503);

  // Hemsidan hämtas bara efter att allt annat är godkänt, och via den säkra hämtningen (blockerar interna adresser).
  let page;
  if (link) {
    try {
      const target = normalizeUrl(link);
      page = { url: target.href, ...(await pageContext(target.href)) };
    } catch (err) {
      return fail(err instanceof FetchError && (err.code === "INVALID_URL" || err.code === "BLOCKED_HOST") ? "BAD_URL" : "PAGE_FAILED");
    }
  }

  const texts = await writeImageTexts({ images, context, page });
  if (!texts) return fail("AI_FAILED", 502);
  return NextResponse.json({ texts });
}
