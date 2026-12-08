import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { todayIn } from "@/lib/dates";
import type { Household, Member } from "@/lib/types";

// Loads who is signed in, their household and family. Sends them to
// /login or /welcome if they aren't set up yet.
export async function getContext() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: me } = await supabase
    .from("members")
    .select("*, households(*)")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!me) redirect("/welcome");

  const household = me.households as Household;
  const { data: members } = await supabase
    .from("members")
    .select("*")
    .eq("household_id", household.id)
    .order("created_at");

  const family = (members ?? []) as Member[];
  return {
    supabase,
    user,
    me: me as Member,
    household,
    members: family,
    adults: family.filter((m) => m.kind === "adult" && m.user_id),
    today: todayIn(household.timezone),
  };
}

export type Context = Awaited<ReturnType<typeof getContext>>;
