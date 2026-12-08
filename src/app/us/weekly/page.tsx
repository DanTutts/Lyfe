import Link from "next/link";
import { getAdultContext as getContext } from "@/lib/context";
import { saveWeekly } from "@/app/actions";
import { addDays, dayNumber, prettyDay, weekStart, weekdayLetter } from "@/lib/dates";
import { TALK_PROMPTS } from "@/lib/spaces";
import type { Checkin } from "@/lib/types";
import { Card, Page, SectionTitle, inputClass, primaryButton } from "@/components/ui";

export default async function WeeklyPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const { saved } = await searchParams;
  const { supabase, me, household, adults, today } = await getContext();
  const week = weekStart(today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));

  const [{ data: session }, { data: checkinsData }, { data: picks }, { data: due }] = await Promise.all([
    supabase.from("weekly_sessions").select("*").eq("household_id", household.id).eq("week_start", week).maybeSingle(),
    supabase.from("checkins").select("*").eq("household_id", household.id).gte("day", days[0]).lte("day", today),
    supabase.from("today_picks").select("id").eq("household_id", household.id).eq("done", true).gte("day", days[0]).lte("day", today),
    supabase
      .from("items")
      .select("id, title, due_date")
      .eq("household_id", household.id)
      .in("state", ["inbox", "backlog", "snoozed"])
      .gte("due_date", today)
      .lte("due_date", addDays(today, 14))
      .order("due_date"),
  ]);

  const checkins = (checkinsData ?? []) as Checkin[];
  const bothDays = days.filter((d) => checkins.filter((c) => c.day === d).length >= adults.length).length;
  const wins = (session?.wins ?? {}) as Record<string, string>;
  const goals = ((session?.goals ?? []) as { text: string }[]).map((g) => g.text);
  const talkPrompt = session?.talk_prompt ?? TALK_PROMPTS[Math.floor(dayNumber(week) / 7) % TALK_PROMPTS.length];
  const moodBg = (m?: number) => (!m ? "#E9E4DD" : m >= 5 ? "#6F96E6" : m >= 4 ? "#9DBAF0" : m >= 3 ? "#C9D9F7" : "#E9E4DD");

  return (
    <Page title="State of us" kicker={`Week of ${prettyDay(week)} · about 15 min`} back="/us">
      {saved && <p className="-mt-2 rounded-2xl bg-[#E8F5EC] p-3 text-sm font-bold text-[#276140]">Saved.</p>}

      <Card className="flex flex-col gap-2.5">
        <p className="font-display text-lg font-semibold">The last 7 days</p>
        <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] items-center gap-1.5 text-center text-xs font-extrabold text-muted">
          <span />
          {days.map((d) => (
            <span key={d}>{weekdayLetter(d)}</span>
          ))}
          {adults.map((a) => (
            <Row key={a.id} name={a.name} colour={a.colour}>
              {days.map((d) => {
                const c = checkins.find((x) => x.member_id === a.id && x.day === d);
                return (
                  <span key={d} className="flex h-[30px] items-center justify-center rounded-full text-ink" style={{ background: moodBg(c?.mood) }}>
                    {c ? c.mood : "–"}
                  </span>
                );
              })}
            </Row>
          ))}
        </div>
        <p className="text-xs text-muted">Moods show for days you checked in too.</p>
      </Card>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-[20px] bg-sun p-3.5">
          <p className="font-display text-3xl font-semibold">{picks?.length ?? 0}</p>
          <p className="text-[13px] font-extrabold">to-dos done</p>
        </div>
        <div className="rounded-[20px] bg-ink p-3.5 text-white">
          <p className="font-display text-3xl font-semibold">{bothDays} of 7</p>
          <p className="text-[13px] font-extrabold text-[#D9D2E6]">days you both checked in</p>
        </div>
      </div>

      <form action={saveWeekly} className="flex flex-col gap-5">
        <section className="flex flex-col gap-2">
          <SectionTitle>Celebrate</SectionTitle>
          {adults
            .filter((a) => a.id !== me.id && wins[a.id])
            .map((a) => (
              <Card key={a.id}>
                <p className="text-xs font-extrabold uppercase text-muted">{a.name}&apos;s win</p>
                <p className="mt-1 font-semibold">{wins[a.id]}</p>
              </Card>
            ))}
          <label className="flex flex-col gap-1 text-[15px] font-extrabold">
            Your win this week
            <input name="my_win" defaultValue={wins[me.id] ?? ""} className={inputClass} />
          </label>
        </section>

        <section className="flex flex-col gap-2 rounded-[22px] bg-lilac p-4">
          <p className="text-xs font-extrabold uppercase tracking-wide text-plum">Talk it through</p>
          <input type="hidden" name="talk_prompt" value={talkPrompt} />
          <label htmlFor="talk_notes" className="font-display text-xl font-semibold leading-snug">{talkPrompt}</label>
          <textarea id="talk_notes" name="talk_notes" rows={3} defaultValue={session?.talk_notes ?? ""} placeholder="Jot down what you agreed" className="rounded-2xl bg-white p-3 outline-none" />
        </section>

        <section className="flex flex-col gap-2">
          <SectionTitle>Up to 3 goals for the week</SectionTitle>
          {[1, 2, 3].map((n) => (
            <label key={n} className="sr-only" htmlFor={`goal_${n}`}>Goal {n}</label>
          ))}
          {[1, 2, 3].map((n) => (
            <input key={n} id={`goal_${n}`} name={`goal_${n}`} defaultValue={goals[n - 1] ?? ""} placeholder={`Goal ${n}`} className={inputClass} />
          ))}
        </section>

        <section className="flex flex-col gap-2">
          <SectionTitle>Coming up in 14 days</SectionTitle>
          <Card className="flex flex-col gap-2.5">
            {(due ?? []).length === 0 && <p className="text-muted">Nothing due. Enjoy it.</p>}
            {(due ?? []).map((i) => (
              <Link key={i.id} href={`/admin/item/${i.id}?back=/us/weekly`} className="flex justify-between gap-3 text-[15px] font-bold">
                <span className="truncate">{i.title}</span>
                <span className="shrink-0 text-rust">{prettyDay(i.due_date!)}</span>
              </Link>
            ))}
          </Card>
        </section>

        <button className={primaryButton}>Save this week</button>
      </form>
    </Page>
  );
}

function Row({ name, colour, children }: { name: string; colour: string; children: React.ReactNode }) {
  return (
    <>
      <span className="truncate text-left" style={{ color: colour }}>{name}</span>
      {children}
    </>
  );
}
