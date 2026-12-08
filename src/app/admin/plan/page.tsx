import Link from "next/link";
import { getAdultContext as getContext } from "@/lib/context";
import { addPick, addUsIdea, resolveRollover } from "@/app/actions";
import { daysBetween, dayNumber, dueLabel } from "@/lib/dates";
import type { Item, Pick, Prompt } from "@/lib/types";
import { Chip, Icon, Page, primaryButton } from "@/components/ui";

const DAILY_TARGET = 3;

// Why an item is being suggested, and how urgent it is (lower = first).
function reason(item: Item, today: string): { rank: number; label: string; bg: string } {
  if (item.due_date && daysBetween(today, item.due_date) <= 7)
    return { rank: 0, label: dueLabel(item.due_date, today), bg: "#FFE8D6" };
  if (item.rollover_count > 0) return { rank: 1, label: "Rolled over", bg: "#F1ECFA" };
  const waited = daysBetween(item.created_at.slice(0, 10), today);
  if (item.size === "quick") return { rank: 2, label: `Quick · waiting ${waited} days`, bg: "#E8F5EC" };
  return { rank: 3, label: `Waiting ${waited} days`, bg: "#F3EAE0" };
}

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ skip?: string; us?: string }> }) {
  const { skip = "", us = "0" } = await searchParams;
  const skipped = new Set(skip.split(",").filter(Boolean));
  const { supabase, me, household, today } = await getContext();

  const [{ data: itemsData }, { data: picksData }, { data: usCat }, { data: promptsData }] = await Promise.all([
    supabase
      .from("items")
      .select("*, categories(*)")
      .eq("household_id", household.id)
      .in("state", ["inbox", "backlog"]),
    supabase.from("today_picks").select("*, items(*)").eq("household_id", household.id).eq("day", today),
    supabase.from("categories").select("id").eq("household_id", household.id).eq("name", "Us").maybeSingle(),
    supabase.from("prompts").select("*").eq("household_id", household.id).eq("kind", "us").eq("active", true).order("created_at"),
  ]);

  const items = (itemsData ?? []) as Item[];
  // "Just me" items belonging to someone else come back empty: leave them out.
  const picks = ((picksData ?? []) as Pick[]).filter((p) => p.items);
  const pickedIds = new Set(picks.map((p) => p.item_id));
  const myPicks = picks.filter((p) => p.member_id === me.id);
  const hasUs = picks.some((p) => p.member_id === null);

  const candidates = items
    .filter((i) => !pickedIds.has(i.id) && !skipped.has(i.id))
    .filter((i) => i.owner_id === me.id || i.owner_id === null)
    .filter((i) => i.category_id !== usCat?.id)
    .map((i) => ({ item: i, why: reason(i, today) }))
    .sort((a, b) => a.why.rank - b.why.rank || (a.item.due_date ?? "9").localeCompare(b.item.due_date ?? "9") || a.item.created_at.localeCompare(b.item.created_at));

  const room = Math.max(DAILY_TARGET - myPicks.length, 1);
  const suggestions = candidates.slice(0, room);

  // Us lane: an "Us" item from the brain dump first, otherwise an idea from the bank.
  const usItems = items.filter((i) => i.category_id && i.category_id === usCat?.id && !pickedIds.has(i.id));
  const ideas = (promptsData ?? []) as Prompt[];
  const usIndex = Number(us) || 0;
  const usItem = usItems[usIndex];
  const idea = ideas.length ? ideas[(dayNumber(today) + usIndex - usItems.length) % ideas.length] : null;

  const stuck = myPicks.filter((p) => p.items.rollover_count >= 3 && !p.done);
  const skipLink = (id: string) => `/admin/plan?skip=${[...skipped, id].join(",")}&us=${us}`;

  return (
    <Page title={`Here's your day, ${me.name}`} kicker="Morning plan" back="/admin">
      <p className="-mt-3 text-[15px] text-muted">Keep what feels right, swap the rest.</p>

      {suggestions.length === 0 && (
        <p className="rounded-[20px] bg-white p-4 font-bold text-muted">
          Nothing waiting for you. Add things in the <Link href="/admin/dump" className="text-rust underline">brain dump</Link>.
        </p>
      )}

      {suggestions.map(({ item, why }) => (
        <div key={item.id} className="flex items-center gap-3 rounded-[20px] bg-white px-4 py-3.5 shadow-[0_1px_0_var(--color-line)]">
          <div className="min-w-0 flex-1">
            <Chip bg={why.bg}>{why.label}</Chip>
            <p className="mt-2 text-base font-extrabold">{item.title}</p>
          </div>
          <Link href={skipLink(item.id)} aria-label="Swap for another" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-line bg-white text-muted">
            <Icon name="swap" size={20} />
          </Link>
          <form action={addPick}>
            <input type="hidden" name="item_id" value={item.id} />
            <input type="hidden" name="member_id" value={me.id} />
            <button aria-label="Keep" className="flex h-11 w-11 items-center justify-center rounded-full bg-blue">
              <Icon name="check" size={20} color="#fff" stroke={3.5} />
            </button>
          </form>
        </div>
      ))}

      {!hasUs && (usItem || idea) && (
        <>
          <p className="mt-1 text-xs font-extrabold uppercase tracking-wide text-muted">For you both</p>
          <div className="flex items-center gap-3 rounded-[20px] bg-lilac px-4 py-3.5">
            <div className="min-w-0 flex-1">
              <Chip bg="#fff" fg="#5B3A99">{usItem ? "Us · from the brain dump" : "Us · idea"}</Chip>
              <p className="mt-2 text-base font-extrabold">{usItem ? usItem.title : idea!.text}</p>
            </div>
            <Link href={`/admin/plan?skip=${skip}&us=${usIndex + 1}`} aria-label="Another idea" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-white bg-white/60 text-plum">
              <Icon name="swap" size={20} />
            </Link>
            {usItem ? (
              <form action={addPick}>
                <input type="hidden" name="item_id" value={usItem.id} />
                <input type="hidden" name="member_id" value="" />
                <button aria-label="Keep" className="flex h-11 w-11 items-center justify-center rounded-full bg-ink">
                  <Icon name="check" size={20} color="#fff" stroke={3.5} />
                </button>
              </form>
            ) : (
              <form action={addUsIdea}>
                <input type="hidden" name="text" value={idea!.text} />
                <button aria-label="Keep" className="flex h-11 w-11 items-center justify-center rounded-full bg-ink">
                  <Icon name="check" size={20} color="#fff" stroke={3.5} />
                </button>
              </form>
            )}
          </div>
        </>
      )}

      {stuck.map((p) => (
        <div key={p.id} className="flex flex-col gap-2.5 rounded-[20px] bg-sun-soft p-4">
          <p className="font-extrabold leading-snug">
            &ldquo;{p.items.title}&rdquo; has rolled over {p.items.rollover_count} times. What should we do with it?
          </p>
          <div className="grid grid-cols-2 gap-2">
            {[
              ["keep", "Keep it"],
              ["snooze", "Snooze a week"],
              ["break", "Break it down"],
              ["drop", "Drop it"],
            ].map(([choice, label]) => (
              <form key={choice} action={resolveRollover}>
                <input type="hidden" name="item_id" value={p.item_id} />
                <input type="hidden" name="choice" value={choice} />
                <button className={`h-11 w-full rounded-full text-sm font-extrabold ${choice === "keep" ? "bg-ink text-white" : "border-2 border-[#E3C766] bg-white"}`}>
                  {label}
                </button>
              </form>
            ))}
          </div>
        </div>
      ))}

      <Link href="/admin/dump" className="flex h-12 items-center justify-center rounded-full border-2 border-dashed border-[#C9BBAA] font-extrabold text-muted">
        Pull something from the backlog
      </Link>
      <Link href="/admin" className={`${primaryButton} mt-auto`}>
        Start my day
      </Link>
    </Page>
  );
}
