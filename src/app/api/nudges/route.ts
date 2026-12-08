import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { pushEnabled, sendToMembers, type PushMessage } from "@/lib/push";
import { addDays, todayIn } from "@/lib/dates";

// Called every 15 minutes by Supabase's scheduler (see supabase/nudges-schedule.sql).
// Sends each person their morning plan, evening check-in, due-date and Sunday nudges,
// at their own times, at most once a day each.

const WINDOW = 60; // minutes after the set time in which a nudge may still go out
const SUNDAY_SESSION = 9 * 60; // 9:00 am

function clockIn(timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hour12: false,
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "0";
  return { minutes: (Number(get("hour")) % 24) * 60 + Number(get("minute")), weekday: get("weekday") };
}

const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const due = (now: number, at: number) => now - at >= 0 && now - at < WINDOW;

async function handle(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  }
  if (!pushEnabled()) return NextResponse.json({ skipped: "Notification keys are not set" });

  const admin = createAdminClient();
  const { data: households } = await admin.from("households").select("id, timezone");
  const sent: string[] = [];

  for (const hh of households ?? []) {
    const today = todayIn(hh.timezone);
    const { minutes, weekday } = clockIn(hh.timezone);

    const [{ data: adults }, { data: checkins }, { data: dueItems }] = await Promise.all([
      admin.from("members").select("*").eq("household_id", hh.id).eq("kind", "adult").not("user_id", "is", null),
      admin.from("checkins").select("member_id").eq("household_id", hh.id).eq("day", today),
      admin
        .from("items")
        .select("title, due_date, owner_id, private_to")
        .eq("household_id", hh.id)
        .in("state", ["inbox", "backlog", "snoozed"])
        .in("due_date", [addDays(today, 7), addDays(today, 30)]),
    ]);
    const checkedIn = new Set((checkins ?? []).map((c) => c.member_id));

    for (const m of adults ?? []) {
      const partner = (adults ?? []).find((a) => a.id !== m.id);

      // Only send a kind of nudge once per person per day.
      const once = async (kind: string, message: PushMessage) => {
        const { data } = await admin
          .from("nudge_log")
          .upsert({ member_id: m.id, kind, day: today }, { onConflict: "member_id,kind,day", ignoreDuplicates: true })
          .select();
        if (data && data.length > 0) {
          await sendToMembers([m.id], message);
          sent.push(`${m.name}:${kind}`);
        }
      };

      if (due(minutes, toMinutes(m.plan_time))) {
        await once("plan", { title: `Your day is ready, ${m.name}`, body: "A few suggestions are waiting. Takes 20 seconds.", url: "/admin/plan" });

        const mine = (dueItems ?? []).filter(
          (i) => (i.owner_id === null || i.owner_id === m.id) && (i.private_to === null || i.private_to === m.id),
        );
        if (mine.length > 0) {
          const first = mine[0];
          const days = first.due_date === addDays(today, 7) ? 7 : 30;
          await once("due", {
            title: `${first.title}: due in ${days} days`,
            body: mine.length > 1 ? `Plus ${mine.length - 1} more coming up.` : days === 30 ? "Time to book it in." : "Worth doing this week.",
            url: "/admin",
          });
        }
      }

      if (due(minutes, toMinutes(m.checkin_time)) && !checkedIn.has(m.id)) {
        await once("checkin", {
          title: partner && checkedIn.has(partner.id) ? `${partner.name} is waiting to see your check-in` : "Time for your check-in",
          body: "About a minute. Your answers unlock together.",
          url: "/us/checkin",
        });
      }

      if (weekday === "Sun" && due(minutes, SUNDAY_SESSION)) {
        await once("weekly", { title: "State of us this morning", body: "Look back, celebrate, plan the week.", url: "/us/weekly" });
      }
    }
  }

  return NextResponse.json({ sent });
}

export const GET = handle;
export const POST = handle;
