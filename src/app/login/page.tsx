"use client";

import { useState } from "react";
import MilouLogo from "@/components/MilouLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const ERROR_MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: "Fel namn eller PIN-kod.",
  ACCOUNT_LOCKED: "Kontot är tillfälligt låst efter för många felaktiga försök. Be en admin låsa upp det, eller försök igen om 15 minuter.",
  INVALID_PIN: "PIN-koden måste vara exakt 6 siffror.",
  INVALID_INPUT: "Något gick fel. Försök igen.",
  INVALID_NAME: "Skriv förnamn och efternamn med bokstäver, högst 40 tecken var.",
  NAME_TAKEN: "Det finns redan ett konto med det namnet. Logga in i stället.",
};

function errorText(code: string | null): string | null {
  if (!code) return null;
  return ERROR_MESSAGES[code] ?? "Något gick fel. Försök igen.";
}

export default function LoginPage() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!/^[0-9]{6}$/.test(pin)) {
      setError(errorText("INVALID_PIN"));
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(mode === "login" ? "/api/auth/login" : "/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "login" ? { name, pin } : { firstName, lastName, pin }),
      });
      const data = await res.json();
      if (data.ok) {
        window.location.href = "/";
      } else {
        setError(errorText(data.error) ?? data.error);
      }
    } catch {
      setError("Kunde inte nå servern. Försök igen.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 text-white flex items-center">
      <div className="w-full max-w-[1112px] mx-auto px-6 md:px-8 py-12 grid gap-12 lg:grid-cols-[1fr_400px] lg:items-center">
        <div>
          <MilouLogo className="h-6 w-auto text-white" />
          <p className="milou-kicker mt-12 lg:mt-16">Milou AI-hub</p>
          <h1 className="milou-display mt-4">
            Logga in.
            <span className="block text-blush">Verktygen väntar.</span>
          </h1>
        </div>

        <form onSubmit={handleSubmit} className="bg-white text-gray-900 shadow-plate-peach p-6 sm:p-8 flex flex-col gap-5 ml-5 lg:ml-0">
          <p className="text-gray-600">
            {mode === "login" ? "Ange namn och PIN-kod." : "Skapa ett konto. Du loggar sedan in med för- och efternamn och din PIN-kod."}
          </p>

          {error && (
            <p role="alert" className="text-sm text-milou-600 bg-milou-50 border-l-4 border-milou-500 px-3 py-2">
              {error}
            </p>
          )}

          {mode === "login" ? (
            <div>
              <Label htmlFor="login-name">
                Namn
              </Label>
              <Input
                id="login-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
                autoComplete="name"
                required
              />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="signup-first">
                  Förnamn
                </Label>
                <Input
                  id="signup-first"
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  autoFocus
                  autoComplete="given-name"
                  maxLength={40}
                  required
                />
              </div>
              <div>
                <Label htmlFor="signup-last">
                  Efternamn
                </Label>
                <Input
                  id="signup-last"
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  autoComplete="family-name"
                  maxLength={40}
                  required
                />
              </div>
            </div>
          )}

          <div>
            <Label htmlFor="login-pin">
              PIN-kod (6 siffror)
            </Label>
            <Input
              id="login-pin"
              type="password"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              required
              className="tracking-[0.3em]"
            />
          </div>

          <Button type="submit" disabled={submitting} className="w-full mt-1">
            {submitting ? "Skickar..." : mode === "login" ? "Logga in" : "Skapa konto"}
          </Button>

          <Button
            type="button"
            variant="link"
            onClick={() => {
              setMode(mode === "login" ? "signup" : "login");
              setError(null);
            }}
          >
            {mode === "login" ? "Inget konto? Skapa ett" : "Har du redan ett konto? Logga in"}
          </Button>
        </form>
      </div>
    </div>
  );
}
