"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAdminContext, getContext } from "@/lib/context";
import { addDays, nextDue, weekStart } from "@/lib/dates";
import { sendToMembers } from "@/lib/push";
import { MAX_RAMBLE, proposeItems, talkEnabled, type Proposal, type TalkInput } from "@/lib/talk";

const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();
const orNull = (v: string) => (v === "" ? null : v);

function done(path?: string) {
  revalidatePath("/", "layout");
  if (path) redirect(path);
}

// ---------------------------------------------------------------- household

export async function createHousehold(fd: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_household", {
    p_name: str(fd, "household") || "Our family",
    p_my_name: str(fd, "name"),
  });
  if (error) redirect(`/welcome?error=${encodeURIComponent(error.message)}`);
  done("/");
}

export async function joinHousehold(fd: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("join_household", {
    p_code: str(fd, "code"),
    p_my_name: str(fd, "name"),
  });
  if (error) {
    const from = str(fd, "from");
    redirect(from === "join" ? `/join?code=${encodeURIComponent(str(fd, "code"))}&error=${encodeURIComponent(error.message)}` : `/welcome?error=${encodeURIComponent(error.message)}`);
  }
  done("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

// ---------------------------------------------------------------- items

export async function addItem(fd: FormData) {
  const { supabase, me, household, isChild } = await getContext();
  const title = str(fd, "title");
  if (!title) return;
  const category = orNull(str(fd, "category_id"));
  await supabase.from("items").insert({
    household_id: household.id,
    title,
    category_id: category,
    // Children's ideas go to a parent to approve first.
    state: isChild ? "suggested" : category ? "backlog" : "inbox",
    created_by: me.id,
  });
  done();
}

export async function updateItem(fd: FormData) {
  const { supabase, me, today } = await getContext();
  const id = str(fd, "id");
  const category = orNull(str(fd, "category_id"));
  const repeat = orNull(str(fd, "repeat_rule"));
  let due = orNull(str(fd, "due_date"));
  if (repeat && !due) due = nextDue(today, repeat);
  await supabase
    .from("items")
    .update({
      title: str(fd, "title"),
      notes: orNull(str(fd, "notes")),
      category_id: category,
      owner_id: orNull(str(fd, "owner_id")),
      size: orNull(str(fd, "size")),
      due_date: due,
      repeat_rule: repeat,
      private_to: fd.get("just_me") ? me.id : null,
      state: category ? "backlog" : "inbox",
    })
    .eq("id", id);
  done(str(fd, "back") || "/admin/dump");
}

export async function deleteItem(fd: FormData) {
  const { supabase } = await getContext();
  await supabase.from("items").delete().eq("id", str(fd, "id"));
  done(str(fd, "back") || "/admin/dump");
}

// ---------------------------------------------------------------- today list

export async function addPick(fd: FormData) {
  const { supabase, household, today } = await getContext();
  await supabase.from("today_picks").upsert(
    {
      household_id: household.id,
      item_id: str(fd, "item_id"),
      member_id: orNull(str(fd, "member_id")),
      day: today,
    },
    { onConflict: "item_id,day" },
  );
  done(orNull(str(fd, "back")) ?? undefined);
}

export async function addUsIdea(fd: FormData) {
  const { supabase, household, me, today } = await getContext();
  const { data: usCat } = await supabase
    .from("categories")
    .select("id")
    .eq("household_id", household.id)
    .eq("name", "Us")
    .maybeSingle();
  const { data: item } = await supabase
    .from("items")
    .insert({
      household_id: household.id,
      title: str(fd, "text"),
      category_id: usCat?.id ?? null,
      state: "backlog",
      created_by: me.id,
    })
    .select("id")
    .single();
  if (item) {
    await supabase.from("today_picks").insert({ household_id: household.id, item_id: item.id, member_id: null, day: today });
  }
  done();
}

export async function togglePick(fd: FormData) {
  const { supabase, household, today } = await getContext();
  const { data: pick } = await supabase.from("today_picks").select("*, items(*)").eq("id", str(fd, "id")).single();
  if (!pick) return;
  const item = pick.items;

  if (!pick.done) {
    await supabase.from("today_picks").update({ done: true }).eq("id", pick.id);
    await supabase.from("items").update({ state: "done", done_at: new Date().toISOString() }).eq("id", item.id);
    if (item.repeat_rule) {
      // A repeating item comes back with its next due date.
      await supabase.from("items").insert({
        household_id: household.id,
        title: item.title,
        notes: item.notes,
        category_id: item.category_id,
        owner_id: item.owner_id,
        size: item.size,
        repeat_rule: item.repeat_rule,
        due_date: nextDue(item.due_date ?? today, item.repeat_rule),
        state: "backlog",
        created_by: item.created_by,
      });
    }
  } else {
    await supabase.from("today_picks").update({ done: false }).eq("id", pick.id);
    await supabase.from("items").update({ state: "backlog", done_at: null }).eq("id", item.id);
  }
  done();
}

export async function resolveRollover(fd: FormData) {
  const { supabase, today } = await getContext();
  const id = str(fd, "item_id");
  const choice = str(fd, "choice");
  if (choice === "keep") {
    await supabase.from("items").update({ rollover_count: 0 }).eq("id", id);
  } else {
    await supabase.from("today_picks").delete().eq("item_id", id).eq("day", today);
    if (choice === "snooze") {
      await supabase
        .from("items")
        .update({ state: "snoozed", snoozed_until: addDays(today, 7), rollover_count: 0 })
        .eq("id", id);
    } else if (choice === "drop") {
      await supabase.from("items").update({ state: "dropped" }).eq("id", id);
    }
  }
  if (choice === "break") done(`/admin/item/${id}?back=/admin/plan`);
  done();
}

// ---------------------------------------------------------------- check-ins

export async function saveCheckin(fd: FormData) {
  const { supabase, household, me, adults, today } = await getContext();
  const { data: before } = await supabase.from("checkins").select("id").eq("member_id", me.id).eq("day", today).maybeSingle();
  const needs = fd.getAll("needs").map(String);
  const other = str(fd, "need_other");
  if (other) needs.push(other);

  await supabase.from("checkins").upsert(
    {
      household_id: household.id,
      member_id: me.id,
      day: today,
      mood: Number(str(fd, "mood") || 3),
      energy: orNull(str(fd, "energy")),
      one_line: orNull(str(fd, "one_line")),
      appreciate: orNull(str(fd, "appreciate")),
      needs,
      question: orNull(str(fd, "question")),
      answer: orNull(str(fd, "answer")),
    },
    { onConflict: "member_id,day" },
  );

  const note = str(fd, "private_note");
  if (note) {
    await supabase.from("private_notes").upsert({ day: today, body: note }, { onConflict: "user_id,day" });
  }

  // First check-in of the day from the last person in: tell the others it's time to reveal.
  if (!before) {
    const { data: todays } = await supabase.from("checkins").select("member_id").eq("household_id", household.id).eq("day", today);
    const inNow = new Set((todays ?? []).map((c) => c.member_id));
    const others = adults.filter((a) => a.id !== me.id);
    if (others.length > 0 && others.every((a) => inNow.has(a.id))) {
      await sendToMembers(
        others.map((a) => a.id),
        { title: "You've both checked in", body: `Tap to see what ${me.name} said.`, url: "/us" },
      ).catch(() => 0);
    }
  }
  done("/us");
}

export async function react(fd: FormData) {
  const { supabase, household, me } = await getContext();
  const kind = str(fd, "kind");
  const body = str(fd, "body");
  if (kind === "reply" && !body) return;
  await supabase.from("reactions").insert({
    household_id: household.id,
    checkin_id: str(fd, "checkin_id"),
    member_id: me.id,
    kind,
    body: orNull(body),
  });
  done();
}

// ---------------------------------------------------------------- weekly

export async function saveWeekly(fd: FormData) {
  const { supabase, household, me, today } = await getContext();
  const week = weekStart(today);
  const { data: existing } = await supabase
    .from("weekly_sessions")
    .select("wins")
    .eq("household_id", household.id)
    .eq("week_start", week)
    .maybeSingle();

  const wins = { ...(existing?.wins ?? {}), [me.id]: str(fd, "my_win") };
  const goals = [1, 2, 3].map((n) => str(fd, `goal_${n}`)).filter(Boolean).map((text) => ({ text }));

  await supabase.from("weekly_sessions").upsert(
    {
      household_id: household.id,
      week_start: week,
      wins,
      talk_prompt: orNull(str(fd, "talk_prompt")),
      talk_notes: orNull(str(fd, "talk_notes")),
      goals,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "household_id,week_start" },
  );
  done("/us/weekly?saved=1");
}

// ---------------------------------------------------------------- settings

export async function updateMe(fd: FormData) {
  const { supabase, me } = await getContext();
  await supabase
    .from("members")
    .update({
      name: str(fd, "name") || me.name,
      colour: str(fd, "colour") || me.colour,
      plan_time: str(fd, "plan_time") || me.plan_time,
      checkin_time: str(fd, "checkin_time") || me.checkin_time,
    })
    .eq("id", me.id);
  done("/settings?saved=1");
}

export async function addCategory(fd: FormData) {
  const { supabase, household } = await getContext();
  const name = str(fd, "name");
  if (!name) return;
  await supabase.from("categories").insert({
    household_id: household.id,
    name,
    colour: str(fd, "colour") || "#E3F0FB",
    sort: 50,
  });
  done();
}

export async function addPrompt(fd: FormData) {
  const { supabase, household, me } = await getContext();
  const text = str(fd, "text");
  if (!text) return;
  await supabase.from("prompts").insert({
    household_id: household.id,
    kind: str(fd, "kind") === "us" ? "us" : "question",
    text,
    added_by: me.id,
  });
  done();
}

export async function retirePrompt(fd: FormData) {
  const { supabase } = await getContext();
  await supabase.from("prompts").update({ active: false }).eq("id", str(fd, "id"));
  done();
}

// ---------------------------------------------------------------- notifications

export async function savePushSubscription(sub: { endpoint: string; keys: { p256dh: string; auth: string } }) {
  const { supabase, me } = await getContext();
  await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  const { error } = await supabase.from("push_subscriptions").insert({
    member_id: me.id,
    endpoint: sub.endpoint,
    p256dh: sub.keys.p256dh,
    auth: sub.keys.auth,
  });
  return { ok: !error };
}

export async function removePushSubscription(endpoint: string) {
  const { supabase } = await getContext();
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  return { ok: true };
}

export async function sendTestPush() {
  const { me } = await getContext();
  const reached = await sendToMembers([me.id], { title: "Lyfe is set up", body: "Nudges will arrive at your chosen times.", url: "/" });
  return { reached };
}

// ---------------------------------------------------------------- talk it out

const TALK_DAILY_LIMIT = Number(process.env.TALK_DAILY_LIMIT || 40);

export async function talkItOut(input: TalkInput): Promise<{ proposal?: Proposal; error?: string }> {
  if (!talkEnabled()) return { error: "Talk it out isn't switched on yet." };
  if (!input.ramble.trim()) return { error: "Say or type something first." };
  if (input.ramble.length > MAX_RAMBLE) return { error: "That's a lot! Try it in two goes." };

  const { supabase, me, household, members, adults, today } = await getContext();
  const { data: allowed } = await supabase.rpc("use_ai_quota", {
    p_household: household.id,
    p_day: today,
    p_limit: TALK_DAILY_LIMIT,
  });
  if (!allowed) return { error: "You've reached today's Talk it out limit. Add things by hand until tomorrow." };

  const { data: cats } = await supabase.from("categories").select("name").eq("household_id", household.id).order("sort");
  try {
    const proposal = await proposeItems(input, {
      me: me.name,
      partner: adults.find((a) => a.id !== me.id)?.name ?? null,
      adults: adults.map((a) => a.name),
      family: members.map((m) => m.name),
      categories: (cats ?? []).map((c) => c.name),
      today,
    });
    return { proposal };
  } catch {
    return { error: "Couldn't sort that just now. Try again in a minute." };
  }
}

export type TalkItem = {
  title: string;
  category_id: string | null;
  owner_id: string | null;
  due_date: string | null;
  repeat_rule: string | null;
  size: string | null;
  just_me: boolean;
};

export async function saveTalkItems(items: TalkItem[]) {
  const { supabase, me, household } = await getContext();
  const rows = items
    .filter((i) => i.title.trim())
    .slice(0, 25)
    .map((i) => ({
      household_id: household.id,
      title: i.title.trim().slice(0, 200),
      category_id: i.category_id,
      owner_id: i.owner_id,
      due_date: i.due_date,
      repeat_rule: i.repeat_rule,
      size: i.size,
      private_to: i.just_me ? me.id : null,
      state: i.category_id ? "backlog" : "inbox",
      created_by: me.id,
    }));
  if (rows.length) await supabase.from("items").insert(rows);
  done("/admin/dump?added=" + rows.length);
}

// ---------------------------------------------------------------- family

const COLOURS = { adult: "#E8613C", child: "#2A9D8F" };

export async function addPerson(fd: FormData) {
  const { supabase, household, me } = await getAdminContext();
  const name = str(fd, "name");
  const type = str(fd, "type"); // adult | child_login | child_no_login
  if (!name) return;

  if (type === "child_no_login") {
    const { data } = await supabase
      .from("members")
      .insert({ household_id: household.id, name, kind: "child", colour: COLOURS.child })
      .select("id")
      .single();
    done(data ? `/settings/people/${data.id}?new=1` : "/settings");
  }

  const { data: invite, error } = await supabase
    .from("invites")
    .insert({
      household_id: household.id,
      name,
      email: orNull(str(fd, "email")),
      kind: type === "child_login" ? "child" : "adult",
      make_admin: type === "adult" && fd.get("make_admin") === "on",
      created_by: me.id,
    })
    .select("id")
    .single();
  if (error || !invite) redirect(`/settings/people/new?error=${encodeURIComponent(error?.message ?? "Couldn't create the invite")}`);
  done(`/settings/invite/${invite.id}`);
}

export async function inviteExistingChild(fd: FormData) {
  const { supabase, household, me } = await getAdminContext();
  const memberId = str(fd, "member_id");
  const { data: child } = await supabase.from("members").select("name").eq("id", memberId).single();
  if (!child) return;
  const { data: invite } = await supabase
    .from("invites")
    .insert({ household_id: household.id, name: child.name, email: orNull(str(fd, "email")), kind: "child", member_id: memberId, created_by: me.id })
    .select("id")
    .single();
  done(invite ? `/settings/invite/${invite.id}` : "/settings");
}

export async function cancelInvite(fd: FormData) {
  const { supabase } = await getAdminContext();
  await supabase.from("invites").delete().eq("id", str(fd, "id"));
  done("/settings#family");
}

export async function updateMember(fd: FormData) {
  const { supabase, me } = await getAdminContext();
  const id = str(fd, "id");
  const { data: m } = await supabase.from("members").select("kind").eq("id", id).single();
  if (!m) return;
  const update: Record<string, unknown> = {
    name: str(fd, "name"),
    colour: str(fd, "colour") || undefined,
  };
  if (m.kind === "child") {
    update.can_see_spaces = fd.getAll("spaces").map(String);
    update.can_see_categories = fd.getAll("categories").map(String);
  } else if (id !== me.id && m) {
    update.role = fd.get("admin") === "on" ? "admin" : "member";
  }
  await supabase.from("members").update(update).eq("id", id);
  done("/settings?saved=1#family");
}

export async function removeMember(fd: FormData) {
  const { supabase, me } = await getAdminContext();
  const id = str(fd, "id");
  if (id === me.id) return;
  await supabase.from("members").delete().eq("id", id);
  done("/settings#family");
}

// ---------------------------------------------------------------- kids

export async function approveSuggestion(fd: FormData) {
  const { supabase } = await getContext();
  const { data: item } = await supabase.from("items").select("category_id").eq("id", str(fd, "id")).single();
  await supabase
    .from("items")
    .update({ state: item?.category_id ? "backlog" : "inbox" })
    .eq("id", str(fd, "id"));
  done();
}

export async function declineSuggestion(fd: FormData) {
  const { supabase } = await getContext();
  await supabase.from("items").update({ state: "dropped" }).eq("id", str(fd, "id"));
  done();
}

export async function suggestChange(fd: FormData) {
  const { supabase, household, me } = await getContext();
  const note = str(fd, "note");
  if (!note) return;
  await supabase.from("items").insert({
    household_id: household.id,
    title: `Change to "${str(fd, "title")}"`,
    notes: note,
    category_id: orNull(str(fd, "category_id")),
    state: "suggested",
    created_by: me.id,
  });
  done(`${str(fd, "back") || "/admin/dump"}?suggested=1`);
}

export async function saveKidCheckin(fd: FormData) {
  const { supabase, household, me, today } = await getContext();
  const needs = fd.getAll("needs").map(String);
  await supabase.from("checkins").upsert(
    {
      household_id: household.id,
      member_id: me.id,
      day: today,
      mood: Number(str(fd, "mood") || 3),
      one_line: orNull(str(fd, "one_line")),
      needs,
      question: orNull(str(fd, "question")),
      answer: orNull(str(fd, "answer")),
      shared: str(fd, "shared") !== "no",
    },
    { onConflict: "member_id,day" },
  );
  done("/me?saved=1");
}
