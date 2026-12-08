import { getAdultContext as getContext } from "@/lib/context";
import { talkEnabled } from "@/lib/talk";
import type { Category } from "@/lib/types";
import { Page } from "@/components/ui";
import { TalkClient } from "./talk-client";

export default async function TalkPage() {
  const { supabase, me, household, adults } = await getContext();
  const { data: cats } = await supabase.from("categories").select("*").eq("household_id", household.id).order("sort").order("name");
  const partner = adults.find((a) => a.id !== me.id);

  return (
    <Page title="Talk it out" kicker="Brain dump" back="/admin/dump" nav="dump">
      {talkEnabled() ? (
        <TalkClient
          categories={((cats ?? []) as Category[]).map((c) => ({ id: c.id, name: c.name }))}
          adults={adults.map((a) => ({ id: a.id, name: a.name }))}
          partnerName={partner?.name ?? null}
        />
      ) : (
        <p className="rounded-[20px] bg-white p-4 font-bold text-muted">
          Talk it out isn&apos;t switched on yet. It needs a Claude API key (see the setup guide).
        </p>
      )}
    </Page>
  );
}
