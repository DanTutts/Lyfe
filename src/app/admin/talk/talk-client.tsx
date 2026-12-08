"use client";

import { useState } from "react";
import { saveTalkItems, talkItOut } from "@/app/actions";
import type { Proposal } from "@/lib/talk";
import { inputClass, primaryButton, secondaryButton } from "@/components/ui";

type Option = { id: string; name: string };
type Draft = {
  keep: boolean;
  title: string;
  category_id: string;
  owner_id: string;
  due_date: string;
  repeat_rule: string;
  size: string;
  just_me: boolean;
  maybe_private: boolean;
};

const small = "h-10 rounded-xl border-2 border-line bg-white px-2 text-sm font-bold";

export function TalkClient({ categories, adults, partnerName }: { categories: Option[]; adults: Option[]; partnerName: string | null }) {
  const [ramble, setRamble] = useState("");
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [answers, setAnswers] = useState<string[]>([]);
  const [history, setHistory] = useState<{ question: string; answer: string }[]>([]);
  const [round, setRound] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const toDrafts = (p: Proposal): Draft[] =>
    p.items.map((i) => ({
      keep: true,
      title: i.title,
      category_id: categories.find((c) => c.name === i.category)?.id ?? "",
      owner_id: adults.find((a) => a.name === i.owner)?.id ?? "",
      due_date: i.due_date,
      repeat_rule: i.repeat,
      size: i.size,
      just_me: false,
      maybe_private: i.maybe_private,
    }));

  async function ask(extra: { question: string; answer: string }[]) {
    setBusy(true);
    setError("");
    const allAnswers = [...history, ...extra];
    const res = await talkItOut({ ramble, answers: allAnswers, previous: proposal, round: round + (extra.length ? 1 : 0) });
    setBusy(false);
    if (res.error || !res.proposal) return setError(res.error ?? "Something went wrong.");
    setHistory(allAnswers);
    if (extra.length) setRound(round + 1);
    setProposal(res.proposal);
    setDrafts(toDrafts(res.proposal));
    setAnswers(res.proposal.questions.map(() => ""));
  }

  function update(i: number, patch: Partial<Draft>) {
    setDrafts((d) => d.map((x, n) => (n === i ? { ...x, ...patch } : x)));
  }

  async function save() {
    setBusy(true);
    await saveTalkItems(
      drafts
        .filter((d) => d.keep)
        .map((d) => ({
          title: d.title,
          category_id: d.category_id || null,
          owner_id: d.owner_id || null,
          due_date: d.due_date || null,
          repeat_rule: d.repeat_rule || null,
          size: d.size || null,
          just_me: d.just_me,
        })),
    );
  }

  function startAgain() {
    setRamble("");
    setProposal(null);
    setDrafts([]);
    setHistory([]);
    setRound(0);
    setError("");
  }

  if (!proposal) {
    return (
      <div className="flex flex-col gap-4">
        <p className="-mt-2 text-[15px] text-muted">
          Tap the microphone on your keyboard and just talk. Lyfe sorts it into items, and nothing is saved until you check it.
        </p>
        <label htmlFor="ramble" className="sr-only">Your brain dump</label>
        <textarea
          id="ramble"
          value={ramble}
          onChange={(e) => setRamble(e.target.value)}
          rows={9}
          maxLength={4000}
          placeholder="Boat rego's due soon, need to ring the plumber about the cabin, Corinne's mum's birthday is the 20th..."
          className="rounded-[20px] border-[2.5px] border-coral bg-white p-4 leading-relaxed outline-none"
        />
        {error && <p className="rounded-2xl bg-coral-soft p-3 text-sm font-bold text-rust">{error}</p>}
        <button disabled={busy || !ramble.trim()} onClick={() => ask([])} className={`${primaryButton} disabled:opacity-50`}>
          {busy ? "Sorting..." : "Sort it out"}
        </button>
      </div>
    );
  }

  const kept = drafts.filter((d) => d.keep).length;

  return (
    <div className="flex flex-col gap-4">
      {proposal.summary && <p className="-mt-2 text-[15px] font-bold">{proposal.summary}</p>}

      {proposal.questions.length > 0 && (
        <div className="flex flex-col gap-3 rounded-[20px] bg-sun-soft p-4">
          <p className="text-xs font-extrabold uppercase tracking-wide">Quick question{proposal.questions.length > 1 ? "s" : ""}</p>
          {proposal.questions.map((q, i) => (
            <label key={i} className="flex flex-col gap-1.5 font-extrabold">
              {q}
              <input value={answers[i] ?? ""} onChange={(e) => setAnswers((a) => a.map((x, n) => (n === i ? e.target.value : x)))} className={inputClass} />
            </label>
          ))}
          <div className="grid grid-cols-2 gap-2">
            <button disabled={busy} onClick={() => ask(proposal.questions.map((q, i) => ({ question: q, answer: answers[i] ?? "" })))} className="h-11 rounded-full bg-ink text-sm font-extrabold text-white">
              {busy ? "Updating..." : "Answer"}
            </button>
            <button disabled={busy} onClick={() => setProposal({ ...proposal, questions: [] })} className={secondaryButton}>
              Skip
            </button>
          </div>
        </div>
      )}

      {drafts.length === 0 && <p className="rounded-[20px] bg-white p-4 font-bold text-muted">No to-dos found in that. Try again with a bit more detail.</p>}

      {drafts.map((d, i) => (
        <div key={i} className={`flex flex-col gap-2 rounded-[20px] bg-white p-3.5 shadow-[0_1px_0_var(--color-line)] ${d.keep ? "" : "opacity-50"}`}>
          <div className="flex items-center gap-2">
            <input type="checkbox" aria-label="Keep this item" checked={d.keep} onChange={(e) => update(i, { keep: e.target.checked })} className="h-5 w-5 accent-[#E8613C]" />
            <label className="sr-only" htmlFor={`t${i}`}>Title</label>
            <input id={`t${i}`} value={d.title} onChange={(e) => update(i, { title: e.target.value })} className="h-10 min-w-0 flex-1 rounded-xl px-2 font-extrabold outline-none focus:bg-cream" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select aria-label="Category" value={d.category_id} onChange={(e) => update(i, { category_id: e.target.value })} className={small}>
              <option value="">Inbox</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <select aria-label="Whose" value={d.owner_id} onChange={(e) => update(i, { owner_id: e.target.value })} className={small}>
              <option value="">Both</option>
              {adults.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
            <input type="date" aria-label="Due date" value={d.due_date} onChange={(e) => update(i, { due_date: e.target.value })} className={small} />
            <select aria-label="Repeats" value={d.repeat_rule} onChange={(e) => update(i, { repeat_rule: e.target.value })} className={small}>
              <option value="">No repeat</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="quarterly">Every 3 months</option>
              <option value="yearly">Yearly</option>
            </select>
          </div>
          {(d.maybe_private || d.just_me) && (
            <label className="flex items-center gap-2 rounded-xl bg-lilac p-2.5 text-sm font-bold">
              <input type="checkbox" checked={d.just_me} onChange={(e) => update(i, { just_me: e.target.checked })} className="h-5 w-5 accent-[#5B3A99]" />
              Sounds like a surprise. Hide it{partnerName ? ` from ${partnerName}` : ""}?
            </label>
          )}
        </div>
      ))}

      {error && <p className="rounded-2xl bg-coral-soft p-3 text-sm font-bold text-rust">{error}</p>}
      <button disabled={busy || kept === 0} onClick={save} className={`${primaryButton} disabled:opacity-50`}>
        {busy ? "Saving..." : `Save ${kept} item${kept === 1 ? "" : "s"}`}
      </button>
      <button onClick={startAgain} className="text-sm font-bold text-muted underline">
        Start again
      </button>
    </div>
  );
}
