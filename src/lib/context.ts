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

  // If someone belongs to more than one household (for example after a double
  // tap on "Create household"), use the first one they joined.
  const { data: memberships } = await supabase
    .from("members")
    .select("*, households(*)")
    .eq("user_id", user.id)
    .order("created_at")
    .limit(1);
  const me = memberships?.[0];
  if (!me) redirect("/welcome");

  const household = me.households as Household;
  const { data: members } = await supabase
    .from("members")
    .select("*")
    .eq("household_id", household.id)
    .order("created_at");

  const family = (members ?? []) as Member[];
  const self = me as Member;
  return {
    supabase,
    user,
    me: self,
    isAdmin: self.role === "admin",
    isChild: self.kind === "child",
    household,
    members: family,
    adults: family.filter((m) => m.kind === "adult" && m.user_id),
    today: todayIn(household.timezone),
  };
}

export type Context = Awaited<ReturnType<typeof getContext>>;

// Pages only grown-ups use: send children back to their home screen.
export async function getAdultContext() {
  const ctx = await getContext();
  if (ctx.isChild) redirect("/");
  return ctx;
}

export async function getAdminContext() {
  const ctx = await getContext();
  if (!ctx.isAdmin) redirect("/settings");
  return ctx;
}
