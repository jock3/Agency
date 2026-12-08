"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Blocks, Lightbulb, Library, LogOut, SlidersHorizontal } from "lucide-react";
import type { AppUser } from "@/lib/types";
import MilouLogo from "./MilouLogo";
import { HIDDEN_TOOLS_EVENT } from "@/lib/access/tools";
import { TOOLS, type ToolLink } from "./tools";

// På smala skärmar visas bara ikonerna, så att alla verktyg får plats.
function NavLink({ href, label, Icon, active }: ToolLink & { active: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      aria-label={label}
      title={label}
      className={`px-2.5 lg:px-3 h-8 flex items-center gap-2 whitespace-nowrap text-sm font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-peach ${
        active ? "bg-peach text-gray-800" : "text-white hover:text-peach"
      }`}
    >
      <Icon className="w-4 h-4 shrink-0" strokeWidth={2} aria-hidden />
      <span className="hidden xl:inline">{label}</span>
    </Link>
  );
}

export default function TopBanner() {
  const pathname = usePathname();
  const hidden = pathname.startsWith("/login") || pathname.startsWith("/share");
  const [user, setUser] = useState<AppUser | null>(null);

  // Hämtas om vid inloggning, efter ändringar i kontrollcentret (sidbyte) och när
  // verktygsväljaren på startsidan ändrar valet.
  const [reloadTick, setReloadTick] = useState(0);
  useEffect(() => {
    if (hidden) return;
    let live = true;
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((data) => live && setUser(data.user ?? null))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [hidden, pathname, reloadTick]);

  useEffect(() => {
    const onChange = () => setReloadTick((n) => n + 1);
    window.addEventListener(HIDDEN_TOOLS_EVENT, onChange);
    return () => window.removeEventListener(HIDDEN_TOOLS_EVENT, onChange);
  }, []);

  if (hidden) return null;

  // Menyn visas först när åtkomsten är känd, så att ingen ser verktyg hon inte får öppna.
  // Verktyg användaren själv har dolt (startsidans verktygsväljare) visas inte heller,
  // utom det verktyg hon står i just nu.
  const hiddenTools: string[] = user?.hiddenTools ?? [];
  const tools = user?.tools
    ? TOOLS.filter(
        (t) => user.tools!.includes(t.href.slice(1)) && (!hiddenTools.includes(t.href.slice(1)) || pathname.startsWith(t.href)),
      )
    : [];

  return (
    // Under md ligger verktygen på en egen rad under logga och ikoner, så att de inte trängs ihop.
    // Höjden (h-20 / h-14) används av Uppgiftstavlan (todo/page.tsx).
    <div className="bg-gray-900 text-white h-20 md:h-14 flex flex-wrap md:flex-nowrap content-center items-center gap-x-1 gap-y-2 md:gap-x-6 px-4 sm:px-8 shrink-0">
      {!pathname.startsWith("/audit/intern") && (
        <Link
          href="/"
          aria-label="Till AI-hubben"
          className="shrink-0 mr-auto md:mr-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-peach"
        >
          <MilouLogo className="h-[18px] w-auto text-white" />
        </Link>
      )}
      <nav className="order-last w-full md:order-none md:w-auto md:flex-1 min-w-0 flex items-center gap-1 overflow-x-auto scrollbar-none">
        {tools.map((t) => (
          <NavLink key={t.href} {...t} active={pathname.startsWith(t.href)} />
        ))}
      </nav>
      {user && (
        <Link
          href="/resurser"
          aria-current={pathname.startsWith("/resurser") ? "page" : undefined}
          aria-label="Resurser"
          title="Resurser"
          className={`shrink-0 h-8 px-2.5 flex items-center gap-2 text-sm font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-peach ${
            pathname.startsWith("/resurser") ? "bg-peach text-gray-800" : "text-gray-400 hover:text-white"
          }`}
        >
          <Library className="w-4 h-4" aria-hidden />
          <span className="hidden 2xl:inline">Resurser</span>
        </Link>
      )}
      {user && (
        // Vanlig länk: MilouUI är statiska filer, inte en sida i appen.
        <a
          href="/milou-ui"
          aria-label="MilouUI"
          title="MilouUI"
          className="shrink-0 h-8 px-2.5 flex items-center gap-2 text-sm font-bold text-gray-400 hover:text-white transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-peach"
        >
          <Blocks className="w-4 h-4" aria-hidden />
          <span className="hidden 2xl:inline">MilouUI</span>
        </a>
      )}
      {user && (
        <Link
          href="/forslag"
          aria-current={pathname.startsWith("/forslag") ? "page" : undefined}
          aria-label="Förslag"
          title="Förslag"
          className={`shrink-0 h-8 px-2.5 flex items-center gap-2 text-sm font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-peach ${
            pathname.startsWith("/forslag") ? "bg-peach text-gray-800" : "text-gray-400 hover:text-white"
          }`}
        >
          <Lightbulb className="w-4 h-4" aria-hidden />
          <span className="hidden 2xl:inline">Förslag</span>
        </Link>
      )}
      {user?.isAdmin && (
        <Link
          href="/admin"
          aria-current={pathname.startsWith("/admin") ? "page" : undefined}
          aria-label="Kontrollcenter"
          title="Kontrollcenter"
          className={`shrink-0 h-8 px-2.5 flex items-center gap-2 text-sm font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-peach ${
            pathname.startsWith("/admin") ? "bg-peach text-gray-800" : "text-gray-400 hover:text-white"
          }`}
        >
          <SlidersHorizontal className="w-4 h-4" aria-hidden />
          <span className="hidden 2xl:inline">Kontrollcenter</span>
        </Link>
      )}
      <a
        href="/api/auth/logout"
        aria-label="Logga ut"
        title="Logga ut"
        className="shrink-0 h-8 px-2.5 md:px-3 flex items-center text-sm text-gray-400 hover:text-white transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-peach"
      >
        <LogOut className="w-4 h-4 md:hidden" aria-hidden />
        <span className="hidden md:inline">Logga ut</span>
      </a>
    </div>
  );
}
