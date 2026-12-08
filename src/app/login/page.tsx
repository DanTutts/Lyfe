"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { inputClass, primaryButton } from "@/components/ui";

// Sign in with a 6-digit code sent by email. A code (rather than a link) keeps
// you signed in inside the home-screen app on iPhone.
export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setBusy(false);
    if (error) setError(error.message);
    else setStep("code");
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const supabase = createClient();
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "email" });
    setBusy(false);
    if (error) setError(error.message);
    else {
      router.replace("/");
      router.refresh();
    }
  }

  return (
    <main className="flex min-h-dvh flex-col justify-center gap-8 px-6">
      <div>
        <p className="font-display text-5xl font-semibold text-coral">Lyfe</p>
        <p className="mt-2 text-lg text-muted">Life admin, check-ins and family, together.</p>
      </div>

      {step === "email" ? (
        <form onSubmit={sendCode} className="flex flex-col gap-3">
          <label htmlFor="email" className="font-extrabold">Your email</label>
          <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} placeholder="you@example.com" />
          <button disabled={busy} className={primaryButton}>{busy ? "Sending..." : "Email me a code"}</button>
        </form>
      ) : (
        <form onSubmit={verify} className="flex flex-col gap-3">
          <label htmlFor="code" className="font-extrabold">Enter the code we emailed to {email}</label>
          <input id="code" inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} className={`${inputClass} text-center text-2xl tracking-[0.4em]`} placeholder="000000" />
          <button disabled={busy} className={primaryButton}>{busy ? "Checking..." : "Sign in"}</button>
          <button type="button" onClick={() => setStep("email")} className="text-sm font-bold text-muted underline">Use a different email</button>
        </form>
      )}

      {error && <p className="rounded-2xl bg-coral-soft p-3 text-sm font-bold text-rust">{error}</p>}
    </main>
  );
}
