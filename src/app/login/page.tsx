"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/client";
import { inputClass, primaryButton } from "@/components/ui";

// Email and password sign-in. Works inside the home-screen app on iPhone
// without needing custom email templates.
export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const target = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
  const joining = target.startsWith("/join");
  const [mode, setMode] = useState<"signin" | "signup">(joining ? "signup" : "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setInfo("");
    const supabase = createClient();

    if (mode === "signup") {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
      });
      setBusy(false);
      if (error) return setError(error.message);
      if (!data.session) return setInfo("Check your email to confirm your address, then come back and sign in.");
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      setBusy(false);
      if (error) return setError(error.message === "Invalid login credentials" ? "That email and password don't match." : error.message);
    }
    router.replace(target);
    router.refresh();
  }

  return (
    <main className="flex min-h-dvh flex-col justify-center gap-8 px-6">
      <div>
        <p className="font-display text-5xl font-semibold text-coral">Lyfe</p>
        <p className="mt-2 text-lg text-muted">
          {joining ? "You've been invited. Create an account (or sign in) to join your family." : "Life admin, check-ins and family, together."}
        </p>
      </div>

      <div className="grid grid-cols-2 rounded-full bg-white p-1 shadow-[0_1px_0_var(--color-line)]">
        {(["signin", "signup"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`h-10 rounded-full text-sm font-extrabold ${mode === m ? "bg-ink text-white" : "text-muted"}`}
          >
            {m === "signin" ? "Sign in" : "Create account"}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="flex flex-col gap-3">
        <label htmlFor="email" className="font-extrabold">Email</label>
        <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
        <label htmlFor="password" className="font-extrabold">Password</label>
        <input
          id="password"
          type="password"
          required
          minLength={8}
          autoComplete={mode === "signin" ? "current-password" : "new-password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={inputClass}
        />
        {mode === "signup" && <p className="text-sm text-muted">At least 8 characters. Your phone can suggest and save one.</p>}
        <button disabled={busy} className={primaryButton}>
          {busy ? "One moment..." : mode === "signin" ? "Sign in" : "Create account"}
        </button>
      </form>

      {error && <p className="rounded-2xl bg-coral-soft p-3 text-sm font-bold text-rust">{error}</p>}
      {info && <p className="rounded-2xl bg-[#E8F5EC] p-3 text-sm font-bold text-[#276140]">{info}</p>}
    </main>
  );
}
