"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getContext } from "@/lib/context";
import { addDays, nextDue, weekStart } from "@/lib/dates";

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
  if (error) redirect(`/welcome?error=${encodeURIComponent(error.message)}`);
  done("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

// ---------------------------------------------------------------- items

export async function addItem(fd: FormData) {
  const { supabase, me, household } = await getContext();
  const title = str(fd, "title");
  if (!title) return;
  const category = orNull(str(fd, "category_id"));
  await supabase.from("items").insert({
    household_id: household.id,
    title,
    category_id: category,
    state: category ? "backlog" : "inbox",
    created_by: me.id,
  });
  done();
}

export async function updateItem(fd: FormData) {
  const { supabase, today } = await getContext();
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
  const { supabase, household, me, today } = await getContext();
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

export async function addMember(fd: FormData) {
  const { supabase, household } = await getContext();
  const name = str(fd, "name");
  if (!name) return;
  await supabase.from("members").insert({
    household_id: household.id,
    name,
    kind: "child",
    colour: str(fd, "colour") || "#2A9D8F",
  });
  done();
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
