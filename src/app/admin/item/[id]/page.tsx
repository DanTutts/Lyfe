import { notFound } from "next/navigation";
import { getContext } from "@/lib/context";
import { addPick, deleteItem, suggestChange, updateItem } from "@/app/actions";
import { dueLabel } from "@/lib/dates";
import { SubmitButton } from "@/components/submit-button";
import type { Category, Item } from "@/lib/types";
import { Card, Page, inputClass, primaryButton, secondaryButton } from "@/components/ui";

const label = "flex flex-col gap-1 text-[15px] font-extrabold";

export default async function ItemPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ back?: string }>;
}) {
  const { id } = await params;
  const { back = "/admin/dump" } = await searchParams;
  const { supabase, me, household, adults, today, isChild } = await getContext();

  const [{ data: itemData }, { data: catsData }, { data: pick }] = await Promise.all([
    supabase.from("items").select("*").eq("id", id).maybeSingle(),
    supabase.from("categories").select("*").eq("household_id", household.id).order("sort").order("name"),
    supabase.from("today_picks").select("id").eq("item_id", id).eq("day", today).maybeSingle(),
  ]);
  if (!itemData) notFound();
  const item = itemData as Item;
  const categories = (catsData ?? []) as Category[];

  // Children can look, and suggest a change for a parent to approve.
  if (isChild) {
    const cat = categories.find((c) => c.id === item.category_id);
    return (
      <Page title={item.title} kicker={cat?.name ?? "To-do"} back={back} nav="dump" kid>
        <Card className="flex flex-col gap-1.5">
          {item.due_date && <p className="font-bold text-rust">{dueLabel(item.due_date, today)}</p>}
          <p>{item.notes || "No notes."}</p>
        </Card>
        <form action={suggestChange} className="flex flex-col gap-3">
          <input type="hidden" name="title" value={item.title} />
          <input type="hidden" name="category_id" value={item.category_id ?? ""} />
          <input type="hidden" name="back" value="/admin/dump" />
          <label className={label}>
            Suggest a change
            <textarea name="note" rows={3} required placeholder="What should change? Mum or Dad will see it." className={`${inputClass} h-auto py-3`} />
          </label>
          <SubmitButton className={primaryButton} pendingText="Sending...">Send suggestion</SubmitButton>
        </form>
      </Page>
    );
  }

  return (
    <Page title={item.state === "inbox" ? "Sort this item" : "Edit item"} back={back}>
      <form action={updateItem} className="flex flex-col gap-4">
        <input type="hidden" name="id" value={item.id} />
        <input type="hidden" name="back" value={back} />
        <label className={label}>
          What is it?
          <input name="title" required defaultValue={item.title} className={inputClass} />
        </label>
        <label className={label}>
          Category
          <select name="category_id" defaultValue={item.category_id ?? ""} className={inputClass}>
            <option value="">Not sorted yet</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </label>
        <label className={label}>
          Whose is it?
          <select name="owner_id" defaultValue={item.owner_id ?? ""} className={inputClass}>
            <option value="">Both of us</option>
            {adults.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={label}>
            Size
            <select name="size" defaultValue={item.size ?? ""} className={inputClass}>
              <option value="">Not sure</option>
              <option value="quick">Quick (under 15 min)</option>
              <option value="medium">Medium</option>
              <option value="big">Big</option>
            </select>
          </label>
          <label className={label}>
            Repeats
            <select name="repeat_rule" defaultValue={item.repeat_rule ?? ""} className={inputClass}>
              <option value="">Never</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="quarterly">Every 3 months</option>
              <option value="yearly">Yearly</option>
            </select>
          </label>
        </div>
        <label className={label}>
          Due date
          <input type="date" name="due_date" defaultValue={item.due_date ?? ""} className={inputClass} />
        </label>
        <label className="flex items-center gap-3 rounded-2xl bg-lilac p-3.5 text-[15px] font-extrabold">
          <input type="checkbox" name="just_me" defaultChecked={item.private_to === me.id} className="h-5 w-5 accent-[#5B3A99]" />
          <span>
            Just me
            <span className="block text-sm font-semibold text-muted">Hidden from everyone else, for gifts and surprises</span>
          </span>
        </label>
        <label className={label}>
          Notes
          <textarea name="notes" rows={3} defaultValue={item.notes ?? ""} className={`${inputClass} h-auto py-3`} />
        </label>
        <button className={primaryButton}>Save</button>
      </form>

      <Card className="flex flex-col gap-2">
        {pick ? (
          <p className="font-bold text-muted">This is on today&apos;s list.</p>
        ) : (
          <form action={addPick}>
            <input type="hidden" name="item_id" value={item.id} />
            <input type="hidden" name="member_id" value={me.id} />
            <input type="hidden" name="back" value="/admin" />
            <button className={`${secondaryButton} w-full`}>Add to my list for today</button>
          </form>
        )}
        <form action={deleteItem}>
          <input type="hidden" name="id" value={item.id} />
          <input type="hidden" name="back" value={back} />
          <button className="h-11 w-full text-sm font-extrabold text-rust">Delete item</button>
        </form>
      </Card>
    </Page>
  );
}
