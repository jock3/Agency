// Steg 3 av 3: gör tumnaglar (sips, macOS), laddar upp mallarna till den privata
// bucketen case-mockups och skriver ut raderna till TEMPLATES i
// src/lib/case/templates.ts.
// Kör från repots rot: node --env-file=.env.local scripts/case-mockups/upload.mjs

import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";

const OUT = `${homedir()}/.case-mockups`;
const BUCKET = "case-mockups";
const BLEND = { "BlendMode.NORMAL": "source-over", "BlendMode.MULTIPLY": "multiply", "BlendMode.SCREEN": "screen", "BlendMode.OVERLAY": "overlay", "BlendMode.SOFTLIGHT": "soft-light", "BlendMode.LIGHTEN": "lighten", "BlendMode.DARKEN": "darken", "BlendMode.HARDLIGHT": "hard-light" };

const config = JSON.parse(await readFile(`${OUT}/config.json`, "utf8"));
const result = JSON.parse(await readFile(`${OUT}/result.json`, "utf8"));
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
// Storage-API:t direkt: supabase-js kräver WebSocket, som saknas i Node 20.
async function upload(path, body, contentType) {
  const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${KEY}`, apikey: KEY, "x-upsert": "true", "Content-Type": contentType },
    body,
  });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
}

const blendOf = (ps, what) => {
  if (!BLEND[ps]) throw new Error(`${what}: blandningen ${ps} finns inte i canvas`);
  return BLEND[ps];
};

const manifest = [];
for (const t of config) {
  const r = result.find((x) => x.id === t.id);
  if (!r?.ok) throw new Error(`${t.id}: exporten misslyckades (${r?.error ?? "saknas"})`);
  execFileSync("sips", ["-Z", "640", `${t.dir}/bg.jpg`, "--out", `${t.dir}/thumb.jpg`], { stdio: "ignore" });
  if (r.layers.some((l) => l.clipped) && !r.clipped) throw new Error(`${t.id}: lager är klippta men inte skärmen, stöds inte`);
  const files = ["bg.jpg", "thumb.jpg", "screen.png", ...(r.clipped ? ["clip.png"] : []), ...r.layers.map((l) => l.file)];
  for (const f of files) {
    const body = await readFile(`${t.dir}/${f}`);
    await upload(`${t.id}/${f}`, body, f.endsWith(".png") ? "image/png" : "image/jpeg");
  }
  manifest.push({
    id: t.id,
    label: t.label,
    category: t.category,
    width: t.width,
    height: t.height,
    quad: t.quad.map((n) => Math.round(n * 10) / 10),
    aspect: Math.round(t.aspect * 10000) / 10000,
    blend: blendOf(r.soBlend, t.id),
    clip: r.clipped,
    layers: r.layers.map((l) => ({ file: l.file, blend: blendOf(l.blend, `${t.id}/${l.name}`), opacity: l.opacity / 100, clipped: l.clipped })),
  });
  console.error(`${t.id}: ${files.length} filer uppladdade${r.skipped.length ? `, hoppade över ${r.skipped.join(", ")}` : ""}`);
}
// En rad per mall, i samma form som TEMPLATES.
const ts = (v) => (Array.isArray(v) ? `[${v.map(ts).join(", ")}]` : v && typeof v === "object" ? `{ ${Object.entries(v).map(([k, x]) => `${k}: ${ts(x)}`).join(", ")} }` : JSON.stringify(v));
console.log(manifest.map((m) => `  ${ts(m)},`).join("\n"));
