import Link from "next/link";
import { getContext } from "@/lib/context";
import { addCategory, addItem, approveSuggestion, declineSuggestion } from "@/app/actions";
import { daysBetween } from "@/lib/dates";
import type { Category, Item } from "@/lib/types";
import { Card, Icon, Page, SectionTitle, inputClass } from "@/components/ui";

function ageLabel(days: number) {
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}

export default async function BrainDumpPage({ searchParams }: { searchParams: Promise<{ added?: string; suggested?: string }> }) {
  const { added, suggested } = await searchParams;
  const { supabase, household, members, today, me, isChild } = await getContext();

  const [{ data: itemsData }, { data: catsData }] = await Promise.all([
    supabase
      .from("items")
      .select("*")
      .eq("household_id", household.id)
      .in("state", ["suggested", "inbox", "backlog", "snoozed"])
      .order("created_at", { ascending: false }),
    supabase.from("categories").select("*").eq("household_id", household.id).order("sort").order("name"),
  ]);

  const items = (itemsData ?? []) as Item[];
  const allCategories = (catsData ?? []) as Category[];
  const categories = isChild ? allCategories.filter((c) => me.can_see_categories.includes(c.id)) : allCategories;
  const inbox = items.filter((i) => i.state === "inbox");
  const suggestions = items.filter((i) => i.state === "suggested");
  const byName = new Map(members.map((m) => [m.id, m.name]));

  return (
    <Page title={isChild ? "Suggest something" : "Brain dump"} kicker={isChild ? "Family to-dos" : "Get it out of your head"} nav="dump" kid={isChild}>
      {suggested && <p className="rounded-2xl bg-[#E8F5EC] p-3 text-sm font-bold text-[#276140]">Sent to Mum and Dad.</p>}
      <form action={addItem} className="flex items-center gap-2 rounded-[20px] border-[2.5px] border-coral bg-white py-2 pl-4 pr-2">
        <label htmlFor="capture" className="sr-only">New item</label>
        <input id="capture" name="title" required autoComplete="off" placeholder={isChild ? "An idea or a job that needs doing" : "What's on your mind?"} className="h-11 min-w-0 flex-1 bg-transparent outline-none" />
        <button aria-label="Add" className="flex h-11 w-11 items-center justify-center rounded-full bg-coral">
          <Icon name="plus" size={22} color="#fff" stroke={3} />
        </button>
      </form>

      {isChild ? (
        <section className="flex flex-col gap-2.5">
          <SectionTitle>Waiting for Mum or Dad</SectionTitle>
          {suggestions.length === 0 && <p className="text-[15px] text-muted">Nothing waiting. Your ideas show here until they&apos;re approved.</p>}
          {suggestions.map((i) => (
            <div key={i.id} className="rounded-[18px] bg-sun-soft p-3.5 text-[15px] font-bold">
              {i.title}
              {i.notes && <p className="mt-1 text-sm font-semibold text-muted">{i.notes}</p>}
            </div>
          ))}
        </section>
      ) : (<>
      {suggestions.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <SectionTitle>Suggestions from the kids</SectionTitle>
          {suggestions.map((i) => (
            <div key={i.id} className="flex flex-col gap-2 rounded-[18px] bg-[#E3F6F4] p-3.5">
              <span className="text-[15px] font-bold">{i.title}</span>
              {i.notes && <span className="text-sm">{i.notes}</span>}
              <span className="flex items-center gap-2 text-xs font-bold text-muted">
                From {byName.get(i.created_by ?? "") ?? "one of the kids"} · {ageLabel(daysBetween(i.created_at.slice(0, 10), today))}
                <span className="flex-1" />
                <form action={declineSuggestion}>
                  <input type="hidden" name="id" value={i.id} />
                  <button className="rounded-full border-2 border-line bg-white px-3 py-1.5 text-[13px] font-extrabold text-ink">Not now</button>
                </form>
                <form action={approveSuggestion}>
                  <input type="hidden" name="id" value={i.id} />
                  <button className="rounded-full bg-ink px-3 py-1.5 text-[13px] font-extrabold text-white">Add it</button>
                </form>
              </span>
            </div>
          ))}
        </section>
      )}
      <Link href="/admin/talk" className="flex items-center gap-3 rounded-[20px] bg-ink p-4 text-white">
        <Icon name="bulb" size={26} color="#FFD166" />
        <span className="flex flex-col">
          <span className="font-display text-lg font-semibold">Talk it out</span>
          <span className="text-sm text-[#D9D2E6]">Ramble for a minute, Lyfe sorts it for you</span>
        </span>
      </Link>
      {added && <p className="rounded-2xl bg-[#E8F5EC] p-3 text-sm font-bold text-[#276140]">Added {added} item{added === "1" ? "" : "s"}.</p>}

      <section className="flex flex-col gap-2.5">
        <SectionTitle>Inbox · to sort ({inbox.length})</SectionTitle>
        {inbox.length === 0 && <p className="text-[15px] text-muted">All sorted. Nice.</p>}
        {inbox.map((i) => (
          <Link key={i.id} href={`/admin/item/${i.id}?back=/admin/dump`} className="flex flex-col gap-2 rounded-[18px] bg-sun-soft p-3.5">
            <span className="text-[15px] font-bold">{i.title}</span>
            <span className="flex items-center justify-between text-xs font-bold text-muted">
              Added by {byName.get(i.created_by ?? "") ?? "someone"} · {ageLabel(daysBetween(i.created_at.slice(0, 10), today))}
              <span className="rounded-full bg-ink px-3 py-1.5 text-[13px] font-extrabold text-white">Sort</span>
            </span>
          </Link>
        ))}
      </section>

      </>)}

      <section className="flex flex-col gap-2.5">
        <SectionTitle>{isChild ? "What you can see" : "Categories"}</SectionTitle>
        <div className="grid grid-cols-2 gap-2.5">
          {categories.map((c) => {
            const count = items.filter((i) => i.category_id === c.id && i.state !== "suggested").length;
            return (
              <Link key={c.id} href={`/admin/category/${c.id}`} className="flex flex-col gap-1 rounded-[18px] p-3.5" style={{ background: c.colour }}>
                <span className="font-extrabold">{c.name}</span>
                <span className="text-[13px] font-bold text-muted">{count} open</span>
              </Link>
            );
          })}
        </div>
        {!isChild && <Card>
          <form action={addCategory} className="flex gap-2">
            <label htmlFor="newcat" className="sr-only">New category</label>
            <input id="newcat" name="name" required placeholder="New category, e.g. Cabin" className={`${inputClass} h-11`} />
            <button className="h-11 shrink-0 rounded-full bg-ink px-4 text-sm font-extrabold text-white">Add</button>
          </form>
        </Card>}
      </section>
    </Page>
  );
}
