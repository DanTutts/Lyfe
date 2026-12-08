import { getAdultContext as getContext } from "@/lib/context";
import { saveCheckin } from "@/app/actions";
import { dayNumber } from "@/lib/dates";
import { NEEDS } from "@/lib/spaces";
import type { Checkin, Prompt } from "@/lib/types";
import { Page, inputClass, primaryButton } from "@/components/ui";

const MOODS = ["Rough", "Meh", "OK", "Good", "Great"];
const label = "flex flex-col gap-2 text-[15px] font-extrabold";
const pill =
  "flex cursor-pointer items-center justify-center rounded-full border-2 border-line bg-white px-3.5 text-sm font-bold peer-checked:border-coral peer-checked:bg-coral-soft peer-focus-visible:ring-2 peer-focus-visible:ring-coral";

export default async function CheckinPage() {
  const { supabase, me, household, adults, today } = await getContext();

  const [{ data: existingData }, { data: promptsData }, { data: note }] = await Promise.all([
    supabase.from("checkins").select("*").eq("member_id", me.id).eq("day", today).maybeSingle(),
    supabase.from("prompts").select("*").eq("household_id", household.id).eq("kind", "question").eq("active", true).order("created_at"),
    supabase.from("private_notes").select("body").eq("day", today).maybeSingle(),
  ]);
  const existing = existingData as Checkin | null;
  const prompts = (promptsData ?? []) as Prompt[];
  const question = existing?.question ?? (prompts.length ? prompts[dayNumber(today) % prompts.length].text : null);
  const partner = adults.find((a) => a.id !== me.id);
  const otherNeeds = existing?.needs.filter((n) => !NEEDS.includes(n)).join(", ") ?? "";

  return (
    <Page title="How are you today?" kicker="Daily check-in" back="/us">
      <p className="-mt-3 text-[15px] text-muted">{partner ? `${partner.name} sees this once they've checked in too.` : "Shared with your household once they check in."}</p>

      <form action={saveCheckin} className="flex flex-col gap-5">
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-[15px] font-extrabold">Mood</legend>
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

        <fieldset>
          <legend className="mb-2 text-[15px] font-extrabold">Energy</legend>
          <div className="grid grid-cols-3 gap-2">
            {["low", "medium", "high"].map((e) => (
              <label key={e}>
                <input type="radio" name="energy" value={e} defaultChecked={existing?.energy === e} className="peer sr-only" />
                <span className={`${pill} h-12 capitalize`}>{e}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <label className={label}>
          Today in one line
          <input name="one_line" defaultValue={existing?.one_line ?? ""} className={inputClass} />
        </label>

        <hr className="border-line" />

        <label className={label}>
          Something I appreciate about {partner?.name ?? "you"}
          <input name="appreciate" defaultValue={existing?.appreciate ?? ""} placeholder="Say something kind..." className={inputClass} />
        </label>

        <fieldset>
          <legend className="mb-2 text-[15px] font-extrabold">What I need today</legend>
          <div className="flex flex-wrap gap-2">
            {NEEDS.map((n) => (
              <label key={n}>
                <input type="checkbox" name="needs" value={n} defaultChecked={existing?.needs.includes(n)} className="peer sr-only" />
                <span className={`${pill} h-10`}>{n}</span>
              </label>
            ))}
          </div>
          <label htmlFor="need_other" className="sr-only">Something else</label>
          <input id="need_other" name="need_other" defaultValue={otherNeeds} placeholder="Something else..." className={`${inputClass} mt-2 h-11`} />
        </fieldset>

        {question && (
          <div className="flex flex-col gap-2 rounded-[20px] bg-sun p-4">
            <p className="text-xs font-extrabold uppercase tracking-wide">Today&apos;s question</p>
            <label htmlFor="answer" className="font-display text-[19px] font-semibold leading-snug">{question}</label>
            <input type="hidden" name="question" value={question} />
            <input id="answer" name="answer" defaultValue={existing?.answer ?? ""} placeholder="Your answer" className="h-12 rounded-2xl bg-[#FFF8E1] px-3.5 outline-none" />
          </div>
        )}

        <label className={label}>
          Private note (optional, only you ever see this)
          <textarea name="private_note" rows={2} defaultValue={note?.body ?? ""} className={`${inputClass} h-auto py-3`} />
        </label>

        <button className={primaryButton}>{existing ? "Update my check-in" : "Lock in my check-in"}</button>
      </form>
    </Page>
  );
}
