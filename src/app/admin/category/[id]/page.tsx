import Link from "next/link";
import { notFound } from "next/navigation";
import { getContext } from "@/lib/context";
import { addItem } from "@/app/actions";
import { dueLabel } from "@/lib/dates";
import type { Category, Item } from "@/lib/types";
import { Avatar, Card, Icon, Page, SectionTitle } from "@/components/ui";

const REPEAT: Record<string, string> = { weekly: "weekly", monthly: "monthly", quarterly: "every 3 months", yearly: "yearly" };

export default async function CategoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, household, members, today, me, isChild } = await getContext();
  if (isChild && !me.can_see_categories.includes(id)) notFound();

  const [{ data: cat }, { data: itemsData }] = await Promise.all([
    supabase.from("categories").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("items")
      .select("*")
      .eq("household_id", household.id)
      .eq("category_id", id)
      .in("state", ["inbox", "backlog", "snoozed"])
      .order("due_date", { nullsFirst: false })
      .order("created_at"),
  ]);
  if (!cat) notFound();
  const category = cat as Category;
  const items = (itemsData ?? []) as Item[];
  const recurring = items.filter((i) => i.repeat_rule);
  const others = items.filter((i) => !i.repeat_rule);
  const owner = (i: Item) => members.find((m) => m.id === i.owner_id);

  const row = (i: Item) => (
    <Link key={i.id} href={`/admin/item/${i.id}?back=/admin/category/${id}`} className="flex items-center gap-3 border-b border-[#F3EAE0] py-3 last:border-b-0">
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-bold">{i.title}</p>
        <p className={`mt-0.5 text-xs font-bold ${i.due_date ? "text-rust" : "text-muted"}`}>
          {[i.due_date ? dueLabel(i.due_date, today) : null, i.repeat_rule ? `repeats ${REPEAT[i.repeat_rule]}` : null, i.state === "snoozed" ? "snoozed" : null]
            .filter(Boolean)
            .join(" · ") || "No date"}
        </p>
      </div>
      {owner(i) ? <Avatar member={owner(i)!} size={30} /> : <span className="text-xs font-bold text-muted">Both</span>}
    </Link>
  );

  return (
    <Page title={category.name} kicker="Category" back="/admin/dump" nav="dump" kid={isChild}>
      <form action={addItem} className="flex items-center gap-2 rounded-[20px] border-2 border-line bg-white py-2 pl-4 pr-2">
        <input type="hidden" name="category_id" value={id} />
        <label htmlFor="add" className="sr-only">Add to {category.name}</label>
        <input id="add" name="title" required autoComplete="off" placeholder={isChild ? `Suggest something for ${category.name}` : `Add to ${category.name}`} className="h-11 min-w-0 flex-1 bg-transparent outline-none" />
        <button aria-label="Add" className="flex h-11 w-11 items-center justify-center rounded-full bg-ink">
          <Icon name="plus" size={22} color="#fff" stroke={3} />
        </button>
      </form>

      {recurring.length > 0 && (
        <section className="flex flex-col gap-2">
          <SectionTitle>Recurring</SectionTitle>
          <Card className="py-1">{recurring.map(row)}</Card>
        </section>
      )}
      <section className="flex flex-col gap-2">
        <SectionTitle>To do</SectionTitle>
        {others.length ? <Card className="py-1">{others.map(row)}</Card> : <p className="text-muted">Nothing here yet.</p>}
      </section>
    </Page>
  );
}
