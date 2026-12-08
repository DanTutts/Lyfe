import { redirect } from "next/navigation";
import { createHousehold, joinHousehold, signOut } from "@/app/actions";
import { createClient } from "@/lib/supabase/server";
import { SubmitButton } from "@/components/submit-button";
import { Card, inputClass, primaryButton, secondaryButton } from "@/components/ui";

export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;

  // Already in a household: go straight to the app.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    const { data: existing } = await supabase.from("members").select("id").eq("user_id", user.id).limit(1);
    if (existing && existing.length > 0) redirect("/");
  }
  return (
    <main className="flex min-h-dvh flex-col gap-6 px-5 py-10">
      <div>
        <p className="font-display text-4xl font-semibold text-coral">Welcome to Lyfe</p>
        <p className="mt-2 text-muted">Start your family&apos;s space, or join one with an invite code.</p>
      </div>

      {error && <p className="rounded-2xl bg-coral-soft p-3 text-sm font-bold text-rust">{error}</p>}

      <Card className="flex flex-col gap-3">
        <h2 className="font-display text-xl font-semibold">Start a new household</h2>
        <form action={createHousehold} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 font-bold">
            Your first name
            <input name="name" required className={inputClass} />
          </label>
          <label className="flex flex-col gap-1 font-bold">
            Household name
            <input name="household" placeholder="e.g. The Smiths" className={inputClass} />
          </label>
          <SubmitButton className={primaryButton} pendingText="Setting up...">Create household</SubmitButton>
        </form>
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="font-display text-xl font-semibold">Join with a code</h2>
        <form action={joinHousehold} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 font-bold">
            Your first name
            <input name="name" required className={inputClass} />
          </label>
          <label className="flex flex-col gap-1 font-bold">
            Invite code
            <input name="code" required className={`${inputClass} uppercase tracking-widest`} />
          </label>
          <SubmitButton className={secondaryButton} pendingText="Joining...">Join household</SubmitButton>
        </form>
      </Card>

      <form action={signOut}>
        <button className="text-sm font-bold text-muted underline">Sign out</button>
      </form>
    </main>
  );
}
