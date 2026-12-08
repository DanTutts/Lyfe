import { getAdminContext } from "@/lib/context";
import { addPerson } from "@/app/actions";
import { SubmitButton } from "@/components/submit-button";
import { Page, inputClass, primaryButton } from "@/components/ui";

const TYPES = [
  { value: "adult", title: "Partner or another adult", blurb: "Gets their own login and joins check-ins and life admin." },
  { value: "child_login", title: "Child with their own login", blurb: "Sees only what you choose, can suggest to-dos and do their own check-in." },
  { value: "child_no_login", title: "Child without a login", blurb: "Just a name, so to-dos and events can be about them. You can give them a login later." },
];

export default async function NewPersonPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  await getAdminContext();

  return (
    <Page title="Add someone" kicker="Family" back="/settings#family">
      {error && <p className="rounded-2xl bg-coral-soft p-3 text-sm font-bold text-rust">{error}</p>}
      <form action={addPerson} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-[15px] font-extrabold">
          Their first name
          <input name="name" required className={inputClass} />
        </label>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-[15px] font-extrabold">Who are they?</legend>
          {TYPES.map((t, i) => (
            <label key={t.value} className="block">
              <input type="radio" name="type" value={t.value} defaultChecked={i === 0} className="peer sr-only" />
              <span className="flex flex-col gap-0.5 rounded-[18px] border-2 border-line bg-white p-3.5 peer-checked:border-coral peer-checked:bg-coral-soft peer-focus-visible:ring-2 peer-focus-visible:ring-coral">
                <span className="font-extrabold">{t.title}</span>
                <span className="text-sm text-muted">{t.blurb}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <label className="flex flex-col gap-1 text-[15px] font-extrabold">
          Their email (optional)
          <input name="email" type="email" placeholder="So the invite email is ready to send" className={inputClass} />
        </label>

        <label className="flex items-center gap-3 rounded-2xl bg-lilac p-3.5 text-[15px] font-extrabold">
          <input type="checkbox" name="make_admin" defaultChecked className="h-5 w-5 accent-[#5B3A99]" />
          <span>
            Can manage the family
            <span className="block text-sm font-semibold text-muted">For a partner: add people, set what the kids see. Adults only.</span>
          </span>
        </label>

        <SubmitButton className={primaryButton} pendingText="Adding...">Continue</SubmitButton>
      </form>
    </Page>
  );
}
