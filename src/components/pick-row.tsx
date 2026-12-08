import Link from "next/link";
import { togglePick } from "@/app/actions";
import { dueLabel } from "@/lib/dates";
import type { Pick } from "@/lib/types";
import { Chip, Icon } from "@/components/ui";

export function PickRow({ pick, colour, today }: { pick: Pick; colour: string; today: string }) {
  const item = pick.items;
  return (
    <div className="flex items-center gap-3 border-b border-[#F3EAE0] py-3 last:border-b-0">
      <form action={togglePick}>
        <input type="hidden" name="id" value={pick.id} />
        <button
          aria-label={pick.done ? "Mark not done" : "Mark done"}
          className="flex h-7 w-7 items-center justify-center rounded-full"
          style={pick.done ? { background: colour } : { border: `2.5px solid ${colour}` }}
        >
          {pick.done && <Icon name="check" size={14} color="#fff" stroke={3.5} />}
        </button>
      </form>
      <Link href={`/admin/item/${item.id}?back=/admin`} className="flex min-w-0 flex-1 flex-col">
        <span className={`truncate text-[15px] font-bold ${pick.done ? "text-[#8E8499] line-through" : ""}`}>{item.title}</span>
        {item.due_date && !pick.done && <span className="text-xs font-bold text-rust">{dueLabel(item.due_date, today)}</span>}
      </Link>
      {item.categories && <Chip bg={item.categories.colour}>{item.categories.name}</Chip>}
    </div>
  );
}
