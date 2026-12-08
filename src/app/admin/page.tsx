import Link from "next/link";
import { getAdultContext as getContext } from "@/lib/context";
import { addDays, dueLabel, longDay } from "@/lib/dates";
import type { Pick } from "@/lib/types";
import { Card, Page, SectionTitle } from "@/components/ui";
import { PickRow } from "@/components/pick-row";

export default async function TodayPage() {
  const { supabase, me, household, adults, today } = await getContext();

  // Move anything unfinished from earlier days onto today.
  await supabase.rpc("roll_over", { p_household: household.id, p_day: today });

  const [{ data: picksData }, { data: upcoming }] = await Promise.all([
    supabase
      .from("today_picks")
      .select("*, items(*, categories(*))")
      .eq("household_id", household.id)
      .eq("day", today)
      .order("created_at"),
    supabase
      .from("items")
      .select("id, title, due_date")
      .eq("household_id", household.id)
      .in("state", ["inbox", "backlog", "snoozed"])
      .not("due_date", "is", null)
      .lte("due_date", addDays(today, 30))
      .order("due_date")
      .limit(5),
  ]);

  // "Just me" items belonging to someone else come back empty: leave them out.
  const picks = ((picksData ?? []) as Pick[]).filter((p) => p.items);
  const mine = picks.filter((p) => p.member_id === me.id);
  const lanes = [me, ...adults.filter((a) => a.id !== me.id)];
  const usPicks = picks.filter((p) => p.member_id === null);
  const pickedIds = new Set(picks.map((p) => p.item_id));

  return (
    <Page title={`Today, ${me.name}`} kicker={longDay(today)} nav="today">
      {mine.length === 0 && (
        <Link href="/admin/plan" className="flex flex-col gap-1 rounded-3xl bg-ink p-[18px] text-white">
          <span className="font-display text-xl font-semibold">Plan your day</span>
          <span className="text-[15px] text-[#D9D2E6]">Lyfe has a few suggestions ready. Takes 20 seconds.</span>
        </Link>
      )}

      {lanes.map((m) => {
        const lane = picks.filter((p) => p.member_id === m.id);
        if (m.id !== me.id && lane.length === 0) return null;
        return (
          <section key={m.id} className="flex flex-col gap-2">
            <SectionTitle right={<span className="text-[13px] font-bold text-muted">{lane.filter((p) => p.done).length} of {lane.length} done</span>}>
              <span style={{ color: m.colour }}>{m.id === me.id ? "Your list" : `${m.name} today`}</span>
            </SectionTitle>
            {lane.length > 0 && (
              <Card className="py-1">
                {lane.map((p) => (
                  <PickRow key={p.id} pick={p} colour={m.colour} today={today} />
                ))}
              </Card>
            )}
            {m.id === me.id && (
              <Link href="/admin/plan" className="text-sm font-extrabold text-rust">
                + Add from suggestions
              </Link>
            )}
          </section>
        );
      })}

      <section className="flex flex-col gap-2">
        <SectionTitle>Us today</SectionTitle>
        {usPicks.length > 0 ? (
          <div className="rounded-[20px] bg-lilac px-4 py-1">
            {usPicks.map((p) => (
              <PickRow key={p.id} pick={p} colour="#2B2340" today={today} />
            ))}
          </div>
        ) : (
          <Link href="/admin/plan" className="rounded-[20px] bg-lilac p-4 font-bold">
            Pick one small thing to do together today
          </Link>
        )}
      </section>

      {upcoming && upcoming.length > 0 && (
        <section className="flex flex-col gap-2">
          <SectionTitle>Coming up</SectionTitle>
          <Card className="flex flex-col gap-2.5">
            {upcoming.map((i) => (
              <Link key={i.id} href={`/admin/item/${i.id}?back=/admin`} className="flex justify-between gap-3 text-[15px] font-bold">
                <span className="truncate">
                  {i.title}
                  {pickedIds.has(i.id) && <span className="ml-1 text-muted">· on today</span>}
                </span>
                <span className="shrink-0 text-rust">{dueLabel(i.due_date!, today)}</span>
              </Link>
            ))}
          </Card>
        </section>
      )}
    </Page>
  );
}
