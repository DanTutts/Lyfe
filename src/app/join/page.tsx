import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { joinHousehold } from "@/app/actions";
import { SubmitButton } from "@/components/submit-button";
import { Card, inputClass, primaryButton } from "@/components/ui";

// Where an invite link lands: lyfe.app/join?code=ABCD1234
export default async function JoinPage({ searchParams }: { searchParams: Promise<{ code?: string; error?: string }> }) {
  const { code = "", error } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/join?code=${code}`)}`);

  const { data: existing } = await supabase.from("members").select("id").eq("user_id", user.id).limit(1);
  if (existing && existing.length > 0) redirect("/");

  const { data } = code ? await supabase.rpc("invite_details", { p_code: code }) : { data: null };
  const invite = (data as { household: string; name: string; kind: string }[] | null)?.[0];

  return (
    <main className="flex min-h-dvh flex-col justify-center gap-6 px-5 py-10">
      <p className="font-display text-4xl font-semibold text-coral">Lyfe</p>
      {error && <p className="rounded-2xl bg-coral-soft p-3 text-sm font-bold text-rust">{error}</p>}
      {invite ? (
        <Card className="flex flex-col gap-4 p-5">
          <h1 className="font-display text-2xl font-semibold leading-tight">
            Join {invite.household}
          </h1>
          <p className="text-muted">You&apos;ve been invited to the family&apos;s Lyfe. Check your name, then join.</p>
          <form action={joinHousehold} className="flex flex-col gap-3">
            <input type="hidden" name="code" value={code} />
            <input type="hidden" name="from" value="join" />
            <label className="flex flex-col gap-1 font-bold">
              Your name
              <input name="name" defaultValue={invite.name} required className={inputClass} />
            </label>
            <SubmitButton className={primaryButton} pendingText="Joining...">Join</SubmitButton>
          </form>
        </Card>
      ) : (
        <Card className="flex flex-col gap-3 p-5">
          <h1 className="font-display text-2xl font-semibold">That invite didn&apos;t work</h1>
          <p className="text-muted">It may have expired or already been used. Ask for a new one, or enter a code below.</p>
          <form action={joinHousehold} className="flex flex-col gap-3">
            <input type="hidden" name="from" value="join" />
            <label className="flex flex-col gap-1 font-bold">
              Your name
              <input name="name" required className={inputClass} />
            </label>
            <label className="flex flex-col gap-1 font-bold">
              Invite code
              <input name="code" defaultValue={code} required className={`${inputClass} uppercase tracking-widest`} />
            </label>
            <SubmitButton className={primaryButton} pendingText="Joining...">Join</SubmitButton>
          </form>
        </Card>
      )}
    </main>
  );
}
