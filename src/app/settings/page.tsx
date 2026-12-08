import { getContext } from "@/lib/context";
import Link from "next/link";
import { addCategory, addPrompt, retirePrompt, signOut, updateMe } from "@/app/actions";
import type { Category, Invite, Prompt } from "@/lib/types";
import { NotificationsToggle } from "@/components/notifications-toggle";
import { Avatar, Card, Page, SectionTitle, inputClass, primaryButton, secondaryButton } from "@/components/ui";

const label = "flex flex-col gap-1 text-[15px] font-extrabold";
const COLOURS = ["#3B6FD6", "#E8613C", "#2A9D8F", "#8B5CF6", "#D97706", "#DB2777"];

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const { saved } = await searchParams;
  const { supabase, me, household, members, isAdmin, isChild } = await getContext();
  const [{ data: catsData }, { data: promptsData }, { data: invitesData }] = await Promise.all([
    supabase.from("categories").select("*").eq("household_id", household.id).order("sort").order("name"),
    supabase.from("prompts").select("*").eq("household_id", household.id).eq("active", true).order("created_at"),
    isAdmin
      ? supabase.from("invites").select("*").eq("household_id", household.id).is("used_at", null).order("created_at")
      : Promise.resolve({ data: [] }),
  ]);
  const invites = (invitesData ?? []) as Invite[];
  const categories = (catsData ?? []) as Category[];
  const prompts = (promptsData ?? []) as Prompt[];

  return (
    <Page title="Settings" kicker={household.name} back="/" nav="home" kid={isChild}>
      {saved && <p className="-mt-2 rounded-2xl bg-[#E8F5EC] p-3 text-sm font-bold text-[#276140]">Saved.</p>}

      <section className="flex flex-col gap-3">
        <SectionTitle>You</SectionTitle>
        <form action={updateMe} className="flex flex-col gap-3">
          <label className={label}>
            Name
            <input name="name" defaultValue={me.name} className={inputClass} />
          </label>
          {!isChild && <div className="grid grid-cols-2 gap-3">
            <label className={label}>
              Morning plan nudge
              <input type="time" name="plan_time" defaultValue={me.plan_time.slice(0, 5)} className={inputClass} />
            </label>
            <label className={label}>
              Check-in nudge
              <input type="time" name="checkin_time" defaultValue={me.checkin_time.slice(0, 5)} className={inputClass} />
            </label>
          </div>}
          <fieldset>
            <legend className="mb-2 text-[15px] font-extrabold">Your colour</legend>
            <div className="flex gap-2">
              {COLOURS.map((c) => (
                <label key={c}>
                  <input type="radio" name="colour" value={c} defaultChecked={me.colour === c} className="peer sr-only" />
                  <span className="block h-10 w-10 rounded-full ring-ink ring-offset-2 peer-checked:ring-2" style={{ background: c }} aria-label={c} />
                </label>
              ))}
            </div>
          </fieldset>
          <button className={primaryButton}>Save</button>
        </form>
        <NotificationsToggle />
      </section>

      <section id="family" className="flex flex-col gap-3">
        <SectionTitle>Family</SectionTitle>
        <Card className="flex flex-col py-1">
          {members.map((m) => {
            const row = (
              <>
                <Avatar member={m} size={36} />
                <span className="flex-1 font-bold">{m.name}</span>
                <span className="text-xs font-bold text-muted">
                  {[m.kind === "child" ? "Child" : "Adult", m.role === "admin" ? "admin" : null, m.user_id ? null : "no login"].filter(Boolean).join(" · ")}
                </span>
              </>
            );
            return isAdmin && m.id !== me.id ? (
              <Link key={m.id} href={`/settings/people/${m.id}`} className="flex items-center gap-3 border-b border-[#F3EAE0] py-3 last:border-b-0">
                {row}
                <span className="text-sm font-extrabold text-rust">Edit</span>
              </Link>
            ) : (
              <div key={m.id} className="flex items-center gap-3 border-b border-[#F3EAE0] py-3 last:border-b-0">{row}</div>
            );
          })}
        </Card>
        {invites.length > 0 && (
          <Card className="flex flex-col gap-2 py-3">
            <p className="text-xs font-extrabold uppercase tracking-wide text-muted">Invites waiting</p>
            {invites.map((i) => (
              <Link key={i.id} href={`/settings/invite/${i.id}`} className="flex justify-between text-[15px] font-bold">
                <span>{i.name}</span>
                <span className="text-rust">Send again</span>
              </Link>
            ))}
          </Card>
        )}
        {isAdmin && (
          <Link href="/settings/people/new" className={secondaryButton}>
            Add someone to the family
          </Link>
        )}
      </section>

      {!isChild && (<>
      <section className="flex flex-col gap-3">
        <SectionTitle>Categories</SectionTitle>
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <span key={c.id} className="rounded-full px-3 py-1.5 text-sm font-bold" style={{ background: c.colour }}>
              {c.name}
            </span>
          ))}
        </div>
        <form action={addCategory} className="flex gap-2">
          <label htmlFor="cat" className="sr-only">New category</label>
          <input id="cat" name="name" required placeholder="e.g. Cabin, Investment property, Tax" className={`${inputClass} h-11`} />
          <button className="h-11 shrink-0 rounded-full bg-ink px-4 text-sm font-extrabold text-white">Add</button>
        </form>
      </section>

      <section className="flex flex-col gap-3">
        <SectionTitle>Prompts</SectionTitle>
        <p className="text-sm text-muted">Add 5 questions and 5 &ldquo;Us&rdquo; ideas of your own.</p>
        <form action={addPrompt} className="flex flex-col gap-2">
          <label htmlFor="ptext" className="sr-only">Prompt text</label>
          <input id="ptext" name="text" required placeholder="A question or an idea for the two of you" className={inputClass} />
          <div className="grid grid-cols-2 gap-2">
            <button name="kind" value="question" className={secondaryButton}>Add question</button>
            <button name="kind" value="us" className={secondaryButton}>Add Us idea</button>
          </div>
        </form>
        {(["question", "us"] as const).map((kind) => (
          <Card key={kind} className="flex flex-col gap-2 py-3">
            <p className="text-xs font-extrabold uppercase tracking-wide text-muted">{kind === "question" ? "Check-in questions" : "Us ideas"}</p>
            {prompts
              .filter((p) => p.kind === kind)
              .map((p) => (
                <form key={p.id} action={retirePrompt} className="flex items-center gap-2">
                  <input type="hidden" name="id" value={p.id} />
                  <span className="flex-1 text-sm">{p.text}</span>
                  <button aria-label={`Remove ${p.text}`} className="h-9 rounded-full px-2 text-xs font-extrabold text-rust">Remove</button>
                </form>
              ))}
          </Card>
        ))}
      </section>

      </>)}

      <form action={signOut}>
        <button className={`${secondaryButton} w-full`}>Sign out</button>
      </form>
    </Page>
  );
}
