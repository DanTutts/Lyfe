import Link from "next/link";
import type { Context } from "@/lib/context";
import { SPACES } from "@/lib/spaces";
import { addItem } from "@/app/actions";
import { hourIn } from "@/lib/dates";
import { BottomNav, Icon } from "@/components/ui";

// What a child sees when they open Lyfe: their check-in, the spaces a parent
// has allowed, and a quick way to suggest something.
export async function KidHome({ ctx }: { ctx: Context }) {
  const { supabase, me, household, today } = ctx;
  const [{ data: spaces }, { data: checkin }, { data: mine }] = await Promise.all([
    supabase.from("spaces").select("key, enabled").eq("household_id", household.id),
    supabase.from("checkins").select("mood, shared").eq("member_id", me.id).eq("day", today).maybeSingle(),
    supabase.from("items").select("id, title, state").eq("created_by", me.id).eq("state", "suggested").order("created_at", { ascending: false }).limit(5),
  ]);
  const enabled = new Set((spaces ?? []).filter((s) => s.enabled).map((s) => s.key));
  const allowed = SPACES.filter((s) => s.key !== "us" && me.can_see_spaces.includes(s.key));
  const hour = hourIn(household.timezone);
  const greeting = hour < 12 ? "Morning" : hour < 17 ? "Hi" : "Evening";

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

      <Link href="/me" className="flex flex-col gap-1 rounded-3xl bg-ink p-[18px] text-white">
        <span className="font-display text-xl font-semibold">{checkin ? "You've checked in today" : "How are you today?"}</span>
        <span className="text-[15px] text-[#D9D2E6]">
          {checkin ? (checkin.shared ? "Shared with Mum and Dad. Tap to change it." : "Kept just for you. Tap to change it.") : "Do your check-in. You choose who sees it."}
        </span>
      </Link>

      <form action={addItem} className="flex flex-col gap-2 rounded-[22px] bg-sun-soft p-4">
        <label htmlFor="suggest" className="font-display text-lg font-semibold">Suggest something</label>
        <p className="-mt-1 text-sm text-muted">An idea, a job that needs doing, or something you need. Mum or Dad will see it.</p>
        <div className="flex gap-2">
          <input id="suggest" name="title" required autoComplete="off" placeholder="e.g. Can we go camping?" className="h-12 min-w-0 flex-1 rounded-2xl bg-white px-3.5 outline-none" />
          <button className="h-12 shrink-0 rounded-full bg-ink px-4 text-sm font-extrabold text-white">Send</button>
        </div>
        {(mine ?? []).length > 0 && (
          <div className="mt-1 flex flex-col gap-1 text-sm">
            <p className="font-extrabold text-muted">Waiting for Mum or Dad</p>
            {(mine ?? []).map((i) => (
              <p key={i.id}>· {i.title}</p>
            ))}
          </div>
        )}
      </form>

      {allowed.length > 0 && <h2 className="font-display text-xl font-semibold">Your spaces</h2>}
      <div className="grid grid-cols-2 gap-3">
        {allowed.map((s) => {
          const live = enabled.has(s.key);
          const name = s.key === "admin" ? "Family to-dos" : s.name;
          return live ? (
            <Link key={s.key} href={s.key === "admin" ? "/admin/dump" : s.href} className="flex h-[132px] flex-col justify-between rounded-[22px] p-4" style={{ background: s.tint }}>
              <Icon name={s.icon} size={30} color={s.ink} />
              <p className="font-extrabold">{name}</p>
            </Link>
          ) : (
            <div key={s.key} className="flex h-[132px] flex-col justify-between rounded-[22px] border-2 border-dashed border-[#E5D8C8] bg-white p-4">
              <Icon name={s.icon} size={30} color="#8E8499" />
              <div>
                <p className="font-extrabold">{name}</p>
                <p className="text-[13px] font-bold text-muted">Coming soon</p>
              </div>
            </div>
          );
        })}
      </div>
      <BottomNav active="home" kid />
    </div>
  );
}
