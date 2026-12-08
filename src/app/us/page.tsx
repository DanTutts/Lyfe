import Link from "next/link";
import { getAdultContext as getContext } from "@/lib/context";
import { react } from "@/app/actions";
import { addDays, longDay } from "@/lib/dates";
import type { Checkin } from "@/lib/types";
import { Card, Chip, Page, inputClass, primaryButton } from "@/components/ui";

const MOODS = ["", "Rough", "Meh", "OK", "Good", "Great"];
const REACT_LABEL: Record<string, string> = { love: "Love this", ha: "Ha!" };

export default async function UsPage() {
  const { supabase, me, household, members, adults, today } = await getContext();

  const [{ data: recent }, { data: note }] = await Promise.all([
    supabase
      .from("checkins")
      .select("*")
      .eq("household_id", household.id)
      .gte("day", addDays(today, -60))
      .order("day", { ascending: false }),
    supabase.from("private_notes").select("body").eq("day", today).maybeSingle(),
  ]);
  const checkins = (recent ?? []) as Checkin[];
  const todays = checkins.filter((c) => c.day === today);
  const mine = todays.find((c) => c.member_id === me.id);
  const others = adults.filter((a) => a.id !== me.id);

  const { data: reactionsData } = todays.length
    ? await supabase.from("reactions").select("*").in("checkin_id", todays.map((c) => c.id)).order("created_at")
    : { data: [] };
  const reactions = reactionsData ?? [];
  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? "Someone";

  // Streak: days in a row where every adult checked in.
  let streak = 0;
  let day = todays.length >= adults.length ? today : addDays(today, -1);
  while (checkins.filter((c) => c.day === day).length >= adults.length && adults.length > 0) {
    streak++;
    day = addDays(day, -1);
  }

  return (
    <Page title={mine && todays.length >= adults.length ? "You're both in" : "Us"} kicker={`${longDay(today)}${streak ? ` · ${streak}-day streak` : ""}`} nav="us">
      {!mine && (
        <Link href="/us/checkin" className="flex flex-col gap-1 rounded-3xl bg-ink p-[18px] text-white">
          <span className="font-display text-xl font-semibold">Time to check in</span>
          <span className="text-[15px] text-[#D9D2E6]">
            {todays.length > 0 ? "Someone's waiting to see yours. " : ""}About a minute. Answers unlock once you&apos;ve both checked in.
          </span>
        </Link>
      )}

      {mine &&
        others.map((o) => {
          const c = todays.find((x) => x.member_id === o.id);
          if (!c) {
            return (
              <Card key={o.id}>
                <p className="font-bold">You&apos;re in. {o.name} hasn&apos;t checked in yet. Their answers will show here once they do.</p>
              </Card>
            );
          }
          const theirs = reactions.filter((r) => r.checkin_id === c.id);
          return (
            <Card key={o.id} className="flex flex-col gap-3.5 p-[18px]">
              <div className="flex items-center justify-between">
                <p className="font-display text-[19px] font-semibold" style={{ color: o.colour }}>{o.name}&apos;s check-in</p>
                <p className="font-display text-lg font-semibold">{c.mood} · {MOODS[c.mood]}</p>
              </div>
              {c.energy && <Chip bg="#F3EAE0">{c.energy[0].toUpperCase() + c.energy.slice(1)} energy</Chip>}
              {c.one_line && <Field label="Today in one line" value={c.one_line} />}
              {c.appreciate && <Field label={`${o.name} appreciates`} value={c.appreciate} />}
              {c.needs.length > 0 && (
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wide text-muted">Needs today</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {c.needs.map((n) => (
                      <Chip key={n} bg="#FDE6DC" fg="#8A2E12">{n}</Chip>
                    ))}
                  </div>
                </div>
              )}
              {c.question && c.answer && <Field label={c.question} value={c.answer} />}

              {theirs.map((r) => (
                <p key={r.id} className="rounded-2xl bg-cream p-2.5 text-sm font-bold">
                  {nameOf(r.member_id)}: {r.kind === "reply" ? r.body : REACT_LABEL[r.kind]}
                </p>
              ))}
              <div className="flex flex-wrap gap-2">
                {(["love", "ha"] as const).map((k) => (
                  <form key={k} action={react}>
                    <input type="hidden" name="checkin_id" value={c.id} />
                    <input type="hidden" name="kind" value={k} />
                    <button className="h-10 rounded-full border-2 border-line px-3.5 text-sm font-extrabold">{REACT_LABEL[k]}</button>
                  </form>
                ))}
              </div>
              <form action={react} className="flex gap-2">
                <input type="hidden" name="checkin_id" value={c.id} />
                <input type="hidden" name="kind" value="reply" />
                <label htmlFor={`reply-${c.id}`} className="sr-only">Reply</label>
                <input id={`reply-${c.id}`} name="body" placeholder="Reply..." className={`${inputClass} h-10`} />
                <button className="h-10 shrink-0 rounded-full bg-ink px-4 text-sm font-extrabold text-white">Send</button>
              </form>
            </Card>
          );
        })}

      {mine && (
        <Card className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <p className="font-extrabold" style={{ color: me.colour }}>Your check-in</p>
            <Link href="/us/checkin" className="text-sm font-extrabold text-rust">Edit</Link>
          </div>
          <p className="text-[15px]">
            {mine.mood} · {MOODS[mine.mood]}
            {mine.one_line ? ` · ${mine.one_line}` : ""}
          </p>
          {reactions
            .filter((r) => r.checkin_id === mine.id)
            .map((r) => (
              <p key={r.id} className="text-sm font-bold text-muted">
                {nameOf(r.member_id)}: {r.kind === "reply" ? r.body : REACT_LABEL[r.kind]}
              </p>
            ))}
          {note?.body && <p className="rounded-2xl bg-cream p-2.5 text-sm"><b>Private note (only you see this):</b> {note.body}</p>}
        </Card>
      )}

      <Link href="/us/weekly" className="flex flex-col gap-1 rounded-[20px] bg-lilac p-4">
        <span className="font-display text-lg font-semibold">State of us</span>
        <span className="text-[15px] font-bold text-plum">Your Sunday session: look back, celebrate, plan the week</span>
      </Link>

      {!mine && (
        <Link href="/us/checkin" className={primaryButton}>
          Check in now
        </Link>
      )}
    </Page>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-extrabold uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 text-[15px] font-semibold">{value}</p>
    </div>
  );
}
