import { getContext } from "@/lib/context";
import { saveKidCheckin } from "@/app/actions";
import { dayNumber } from "@/lib/dates";
import { KID_NEEDS, KID_QUESTIONS } from "@/lib/spaces";
import type { Checkin } from "@/lib/types";
import { SubmitButton } from "@/components/submit-button";
import { Page, inputClass, primaryButton } from "@/components/ui";

const MOODS = ["Bad", "Meh", "OK", "Good", "Great"];
const pill =
  "flex cursor-pointer items-center justify-center rounded-full border-2 border-line bg-white px-3.5 text-sm font-bold peer-checked:border-coral peer-checked:bg-coral-soft peer-focus-visible:ring-2 peer-focus-visible:ring-coral";

// A child's own check-in. They choose whether their parents can see it.
export default async function KidCheckinPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const { saved } = await searchParams;
  const { supabase, me, today, isChild } = await getContext();
  const { data } = await supabase.from("checkins").select("*").eq("member_id", me.id).eq("day", today).maybeSingle();
  const existing = data as Checkin | null;
  const question = existing?.question ?? KID_QUESTIONS[dayNumber(today) % KID_QUESTIONS.length];

  return (
    <Page title={`How are you, ${me.name}?`} kicker="My check-in" nav="me" kid={isChild}>
      {saved && (
        <p className="-mt-2 rounded-2xl bg-[#E8F5EC] p-3 text-sm font-bold text-[#276140]">
          Saved. {existing?.shared ? "Mum and Dad can see it." : "It's just for you."}
        </p>
      )}
      <form action={saveKidCheckin} className="flex flex-col gap-5">
        <fieldset>
          <legend className="mb-2 text-[15px] font-extrabold">How do you feel today?</legend>
          <div className="grid grid-cols-5 gap-2">
            {MOODS.map((m, i) => (
              <label key={m}>
                <input type="radio" name="mood" value={i + 1} required defaultChecked={existing?.mood === i + 1} className="peer sr-only" />
                <span className={`${pill} h-[72px] flex-col gap-1 rounded-[18px] px-0`}>
                  <span className="font-display text-[22px] font-semibold">{i + 1}</span>
                  <span className="text-[11px]">{m}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <label className="flex flex-col gap-2 text-[15px] font-extrabold">
          Today in one line
          <input name="one_line" defaultValue={existing?.one_line ?? ""} className={inputClass} />
        </label>

        <fieldset>
          <legend className="mb-2 text-[15px] font-extrabold">I&apos;d like...</legend>
          <div className="flex flex-wrap gap-2">
            {KID_NEEDS.map((n) => (
              <label key={n}>
                <input type="checkbox" name="needs" value={n} defaultChecked={existing?.needs.includes(n)} className="peer sr-only" />
                <span className={`${pill} h-10`}>{n}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="flex flex-col gap-2 rounded-[20px] bg-sun p-4">
          <p className="text-xs font-extrabold uppercase tracking-wide">Today&apos;s question</p>
          <label htmlFor="answer" className="font-display text-[19px] font-semibold leading-snug">{question}</label>
          <input type="hidden" name="question" value={question} />
          <input id="answer" name="answer" defaultValue={existing?.answer ?? ""} className="h-12 rounded-2xl bg-[#FFF8E1] px-3.5 outline-none" />
        </div>

        <fieldset>
          <legend className="mb-2 text-[15px] font-extrabold">Who can see this?</legend>
          <div className="grid grid-cols-2 gap-2">
            <label>
              <input type="radio" name="shared" value="yes" defaultChecked={existing ? existing.shared : true} className="peer sr-only" />
              <span className={`${pill} h-12`}>Mum and Dad</span>
            </label>
            <label>
              <input type="radio" name="shared" value="no" defaultChecked={existing ? !existing.shared : false} className="peer sr-only" />
              <span className={`${pill} h-12`}>Just me</span>
            </label>
          </div>
        </fieldset>

        <SubmitButton className={primaryButton} pendingText="Saving...">{existing ? "Update" : "Save my check-in"}</SubmitButton>
      </form>
    </Page>
  );
}
