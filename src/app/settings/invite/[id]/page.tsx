import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getAdminContext } from "@/lib/context";
import { cancelInvite } from "@/app/actions";
import type { Invite } from "@/lib/types";
import { ShareInvite } from "@/components/share-invite";
import { Card, Page } from "@/components/ui";

export default async function InvitePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, me, household } = await getAdminContext();
  const { data } = await supabase.from("invites").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const invite = data as Invite;

  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? "https";
  const link = `${proto}://${host}/join?code=${invite.code}`;
  const child = invite.kind === "child";

  const message = child
    ? `Hi ${invite.name}! You're invited to our family's Lyfe app. Open this link, create an account and you're in: ${link} (code ${invite.code})`
    : `Hi ${invite.name}, I've set up Lyfe for us. Open this on your phone, create an account and you'll join ${household.name}: ${link} (invite code ${invite.code}). Then add it to your home screen: Share, then Add to Home Screen. ${me.name}`;

  return (
    <Page title={`Invite ${invite.name}`} kicker="Family" back="/settings#family">
      <p className="-mt-3 text-[15px] text-muted">
        Send this to {invite.name}. They open the link, create an account, and join as {child ? "a child" : "an adult"}. It works once and lasts 14 days.
      </p>

      <Card className="flex flex-col gap-1 text-center">
        <p className="text-xs font-extrabold uppercase tracking-wide text-muted">Invite code</p>
        <p className="font-display text-4xl font-semibold tracking-[0.2em] text-coral">{invite.code}</p>
        <p className="break-all text-sm text-muted">{link}</p>
      </Card>

      <ShareInvite link={link} message={message} email={invite.email} subject={`Join ${household.name} on Lyfe`} />

      <form action={cancelInvite}>
        <input type="hidden" name="id" value={invite.id} />
        <button className="h-11 w-full text-sm font-extrabold text-rust">Cancel this invite</button>
      </form>
    </Page>
  );
}
