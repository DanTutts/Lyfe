import { notFound } from "next/navigation";
import { getAdminContext } from "@/lib/context";
import { inviteExistingChild, removeMember, updateMember } from "@/app/actions";
import { SPACES } from "@/lib/spaces";
import type { Category, Member } from "@/lib/types";
import { SubmitButton } from "@/components/submit-button";
import { Card, Page, SectionTitle, inputClass, primaryButton, secondaryButton } from "@/components/ui";

const COLOURS = ["#3B6FD6", "#E8613C", "#2A9D8F", "#8B5CF6", "#D97706", "#DB2777"];
const KID_SPACES = SPACES.filter((s) => s.key !== "us");
const check = "h-5 w-5 accent-[#E8613C]";

export default async function PersonPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }) {
  const { id } = await params;
  const { new: isNew } = await searchParams;
  const { supabase, household, me } = await getAdminContext();
  const [{ data: memberData }, { data: catsData }] = await Promise.all([
    supabase.from("members").select("*").eq("id", id).maybeSingle(),
    supabase.from("categories").select("*").eq("household_id", household.id).order("sort").order("name"),
  ]);
  if (!memberData) notFound();
  const m = memberData as Member;
  const categories = (catsData ?? []) as Category[];
  const child = m.kind === "child";

  return (
    <Page title={m.name} kicker={child ? "Child" : "Adult"} back="/settings#family">
      {isNew && <p className="-mt-2 rounded-2xl bg-[#E8F5EC] p-3 text-sm font-bold text-[#276140]">{m.name} is added. Choose what they can see.</p>}

      <form action={updateMember} className="flex flex-col gap-5">
        <input type="hidden" name="id" value={m.id} />
        <label className="flex flex-col gap-1 text-[15px] font-extrabold">
          Name
          <input name="name" defaultValue={m.name} required className={inputClass} />
        </label>
        <fieldset>
          <legend className="mb-2 text-[15px] font-extrabold">Colour</legend>
          <div className="flex gap-2">
            {COLOURS.map((c) => (
              <label key={c}>
                <input type="radio" name="colour" value={c} defaultChecked={m.colour === c} className="peer sr-only" />
                <span className="block h-10 w-10 rounded-full ring-ink ring-offset-2 peer-checked:ring-2" style={{ background: c }} aria-label={c} />
              </label>
            ))}
          </div>
        </fieldset>

        {child ? (
          <>
            <section className="flex flex-col gap-2">
              <SectionTitle>Spaces they can open</SectionTitle>
              <Card className="flex flex-col gap-3">
                {KID_SPACES.map((s) => (
                  <label key={s.key} className="flex items-center gap-3 font-bold">
                    <input type="checkbox" name="spaces" value={s.key} defaultChecked={m.can_see_spaces.includes(s.key)} className={check} />
                    {s.key === "admin" ? "Family to-dos" : s.name}
                    {s.key !== "admin" && <span className="text-xs text-muted">coming soon</span>}
                  </label>
                ))}
                <p className="text-xs text-muted">The &ldquo;Us&rdquo; space is just for the two of you, so it&apos;s never shown to children.</p>
              </Card>
            </section>
            <section className="flex flex-col gap-2">
              <SectionTitle>To-do categories they can see</SectionTitle>
              <Card className="flex flex-col gap-3">
                {categories.map((c) => (
                  <label key={c.id} className="flex items-center gap-3 font-bold">
                    <input type="checkbox" name="categories" value={c.id} defaultChecked={m.can_see_categories.includes(c.id)} className={check} />
                    {c.name}
                  </label>
                ))}
                <p className="text-xs text-muted">They also always see to-dos assigned to them and their own suggestions. &ldquo;Just me&rdquo; items stay hidden.</p>
              </Card>
            </section>
          </>
        ) : (
          m.id !== me.id && (
            <label className="flex items-center gap-3 rounded-2xl bg-lilac p-3.5 font-extrabold">
              <input type="checkbox" name="admin" defaultChecked={m.role === "admin"} className="h-5 w-5 accent-[#5B3A99]" />
              Can manage the family
            </label>
          )
        )}

        <SubmitButton className={primaryButton} pendingText="Saving...">Save</SubmitButton>
      </form>

      {child && !m.user_id && (
        <Card className="flex flex-col gap-3">
          <p className="font-extrabold">Give {m.name} their own login</p>
          <form action={inviteExistingChild} className="flex flex-col gap-2">
            <input type="hidden" name="member_id" value={m.id} />
            <input name="email" type="email" placeholder="Their email (optional)" className={inputClass} />
            <SubmitButton className={secondaryButton} pendingText="Creating invite...">Create an invite</SubmitButton>
          </form>
        </Card>
      )}

      {m.id !== me.id && (
        <form action={removeMember}>
          <input type="hidden" name="id" value={m.id} />
          <button className="h-11 w-full text-sm font-extrabold text-rust">Remove {m.name} from the family</button>
        </form>
      )}
    </Page>
  );
}
