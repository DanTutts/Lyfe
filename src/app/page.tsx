import Link from "next/link";
import { getContext } from "@/lib/context";
import { SPACES } from "@/lib/spaces";
import { addDays, dueLabel, hourIn } from "@/lib/dates";
import { Avatar, BottomNav, Icon } from "@/components/ui";
import { KidHome } from "@/components/kid-home";
import type { Checkin } from "@/lib/types";

export default async function HomePage() {
  const ctx = await getContext();
  if (ctx.isChild) return <KidHome ctx={ctx} />;
  const { supabase, me, household, members, adults, today } = ctx;
  const kids = members.filter((m) => m.kind === "child" && m.user_id);

  const [{ data: spaces }, { data: checkins }, { data: picks }, { data: due }] = await Promise.all([
    supabase.from("spaces").select("key, enabled").eq("household_id", household.id),
    supabase.from("checkins").select("*").eq("household_id", household.id).eq("day", today),
    supabase.from("today_picks").select("done").eq("household_id", household.id).eq("day", today),
    supabase
      .from("items")
      .select("title, due_date")
      .eq("household_id", household.id)
      .in("state", ["inbox", "backlog", "snoozed"])
      .not("due_date", "is", null)
      .lte("due_date", addDays(today, 30))
      .order("due_date")
      .limit(1),
  ]);

  const enabled = new Set((spaces ?? []).filter((s) => s.enabled).map((s) => s.key));
  const checkedIn = new Set((checkins ?? []).map((c) => c.member_id));
  const partner = adults.find((a) => a.id !== me.id);
  const doneCount = (picks ?? []).filter((p) => p.done).length;
  const hour = hourIn(household.timezone);
  const greeting = hour < 12 ? "Morning" : hour < 17 ? "Afternoon" : "Evening";
  const next = due?.[0];

  return (
    <div className="flex min-h-dvh flex-col gap-5 px-5 pb-28 pt-[max(1.75rem,env(safe-area-inset-top))]">
      <div className="flex items-center justify-between">
        <p className="font-display text-[26px] font-semibold text-coral">Lyfe</p>
        <Link href="/settings" aria-label="Settings" className="flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-[0_1px_0_var(--color-line)]">
          <Icon name="gear" size={22} />
        </Link>
      </div>

      <h1 className="font-display text-[30px] font-semibold leading-tight">
        {greeting}, {me.name}
      </h1>

      <div className="flex gap-3.5">
        {members.map((m) => (
          <div key={m.id} className="flex w-14 flex-col items-center gap-1">
            <Avatar member={m} size={52} />
            <span className="w-full truncate text-center text-xs font-bold">{m.name}</span>
          </div>
        ))}
        <Link href="/settings#family" className="flex w-14 flex-col items-center gap-1 text-muted">
          <span className="flex h-[52px] w-[52px] items-center justify-center rounded-full border-2 border-dashed border-[#C9BBAA]">
            <Icon name="plus" size={22} />
          </span>
          <span className="text-xs font-bold">Add</span>
        </Link>
      </div>

      <Link href="/admin" className="flex flex-col gap-2 rounded-3xl bg-ink p-[18px] text-white">
        <span className="font-display text-[19px] font-semibold">Today at a glance</span>
        <span className="text-[15px] text-[#D9D2E6]">
          Check-in: {checkedIn.has(me.id) ? "you're done" : "you're not in yet"}
          {partner && `, ${partner.name} ${checkedIn.has(partner.id) ? "is done" : "is not yet"}`}
        </span>
        <span className="text-[15px] text-[#D9D2E6]">
          To-dos: {doneCount} of {picks?.length ?? 0} done
          {next?.due_date && ` · ${next.title}: ${dueLabel(next.due_date, today).toLowerCase()}`}
        </span>
      </Link>

      {kids.length > 0 && (
        <div className="flex flex-col gap-2 rounded-[22px] bg-white p-4 shadow-[0_1px_0_var(--color-line)]">
          <p className="font-display text-lg font-semibold">Kids today</p>
          {kids.map((k) => {
            const c = ((checkins ?? []) as Checkin[]).find((x) => x.member_id === k.id);
            return (
              <div key={k.id} className="flex items-start gap-3">
                <Avatar member={k} size={32} />
                <p className="text-[15px]">
                  <b>{k.name}</b>{" "}
                  {c ? `feels ${c.mood}/5${c.one_line ? `: ${c.one_line}` : ""}${c.needs.length ? ` · would like ${c.needs.join(", ").toLowerCase()}` : ""}` : "hasn't shared a check-in today"}
                </p>
              </div>
            );
          })}
        </div>
      )}

      <h2 className="font-display text-xl font-semibold">Your spaces</h2>
      <div className="grid grid-cols-2 gap-3">
        {SPACES.map((s) => {
          const live = enabled.has(s.key);
          const inner = (
            <>
              <Icon name={s.icon} size={30} color={live ? s.ink : "#8E8499"} />
              <div>
                <p className="font-extrabold">{s.name}</p>
                <p className="text-[13px] font-bold" style={{ color: live ? s.ink : "#6B5E7A" }}>
                  {live ? s.blurb : "Coming soon"}
                </p>
              </div>
            </>
          );
          return live ? (
            <Link key={s.key} href={s.href} className="flex h-[132px] flex-col justify-between rounded-[22px] p-4" style={{ background: s.tint }}>
              {inner}
            </Link>
          ) : (
            <div key={s.key} className="flex h-[132px] flex-col justify-between rounded-[22px] border-2 border-dashed border-[#E5D8C8] bg-white p-4">
              {inner}
            </div>
          );
        })}
      </div>
      <BottomNav active="home" />
    </div>
  );
}
