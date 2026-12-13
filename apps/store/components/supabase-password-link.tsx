"use client";

import { createClient } from "@supabase/supabase-js";
import { useEffect, useState, type FormEvent } from "react";

type PasswordLink = {
  type: "invite" | "recovery";
  access_token: string;
  refresh_token: string;
};

function readPasswordLink(): PasswordLink | null {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const type = params.get("type");
  const access_token = params.get("access_token");
  const refresh_token = params.get("refresh_token");
  if ((type !== "invite" && type !== "recovery") || !access_token || !refresh_token) return null;
  window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  return { type, access_token, refresh_token };
}

export function SupabasePasswordLink({ lang }: { lang: string }) {
  const [link, setLink] = useState<PasswordLink | null>(null);
  const [destination, setDestination] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setLink(readPasswordLink()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  if (!link && !destination) return null;

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!link || pending) return;
    const password = new FormData(event.currentTarget).get("password");
    if (typeof password !== "string" || password.length < 8 || password.length > 128) return;

    setPending(true);
    setError("");
    try {
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
        { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
      );
      const { error: sessionError } = await supabase.auth.setSession({
        access_token: link.access_token,
        refresh_token: link.refresh_token,
      });
      if (sessionError) throw sessionError;
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      const admin = process.env.NEXT_PUBLIC_ADMIN_URL;
      setDestination(link.type === "invite" && admin ? new URL("/login", admin).href : "/" + lang + "/auth/login");
      setLink(null);
    } catch {
      setError("Could not set the password. Try a stronger password or request a fresh link.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[100] grid place-items-center bg-black/55 p-4">
      <section role="dialog" aria-modal="true" aria-labelledby="password-link-title"
        className="bg-background text-foreground w-full max-w-sm rounded-lg p-6 shadow-xl">
        <h1 id="password-link-title" className="mb-4 text-xl font-semibold">Set your password</h1>
        {destination ? (
          <a className="font-medium underline" href={destination}>Password saved. Sign in</a>
        ) : (
          <form onSubmit={savePassword} className="grid gap-3">
            <label htmlFor="password-link-input">New password</label>
            <input id="password-link-input" name="password" type="password" autoComplete="new-password"
              minLength={8} maxLength={128} required className="rounded-md border px-3 py-2" />
            {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
            <button type="submit" disabled={pending}
              className="bg-primary text-primary-foreground rounded-md px-4 py-2 font-medium">
              {pending ? "Saving…" : "Save password"}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
