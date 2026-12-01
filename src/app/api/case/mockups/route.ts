import { NextResponse } from "next/server";
import { currentUserWithTools } from "@/lib/access/current";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { MOCKUP_BUCKET, TEMPLATES, templateFiles } from "@/lib/case/templates";

/** Mallarna med kortlivade signerade adresser till filerna. Proxyn släpper bara in den som har verktyget Case. */
export async function GET() {
  const user = await currentUserWithTools();
  if (!user?.tools.includes("case")) return NextResponse.json({ error: "NO_TOOL_ACCESS" }, { status: 403 });
  const paths = TEMPLATES.flatMap(templateFiles);
  const { data, error } = await getSupabaseAdminClient().storage.from(MOCKUP_BUCKET).createSignedUrls(paths, 3600);
  if (error) {
    console.error("case mockups", error.message);
    return NextResponse.json({ error: "STORAGE" }, { status: 502 });
  }
  const urls: Record<string, string> = {};
  for (const s of data ?? []) if (s.path && s.signedUrl) urls[s.path] = s.signedUrl;
  return NextResponse.json({ templates: TEMPLATES, urls });
}
