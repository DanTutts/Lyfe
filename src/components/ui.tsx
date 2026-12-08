import Link from "next/link";
import type { Member } from "@/lib/types";

export function Page({
  title,
  kicker,
  back,
  nav,
  kid = false,
  children,
}: {
  title: string;
  kicker?: string;
  back?: string;
  nav?: "today" | "dump" | "us" | "home" | "me";
  kid?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={`flex min-h-dvh flex-col gap-5 px-5 pt-[max(1.5rem,env(safe-area-inset-top))] ${nav ? "pb-28" : "pb-10"}`}>
      <header className="flex flex-col gap-1">
        {back && (
          <Link href={back} aria-label="Back" className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-[0_1px_0_var(--color-line)]">
            <Icon name="back" />
          </Link>
        )}
        {kicker && <p className="text-[13px] font-bold uppercase tracking-wide text-muted">{kicker}</p>}
        <h1 className="font-display text-[30px] font-semibold leading-tight">{title}</h1>
      </header>
      {children}
      {nav && <BottomNav active={nav} kid={kid} />}
    </div>
  );
}

export function BottomNav({ active, kid = false }: { active: string; kid?: boolean }) {
  const tabs = kid
    ? [
        { key: "home", href: "/", label: "Home", icon: "home" as const },
        { key: "me", href: "/me", label: "Check-in", icon: "heart" as const },
        { key: "dump", href: "/admin/dump", label: "Suggest", icon: "bulb" as const },
      ]
    : [
        { key: "home", href: "/", label: "Home", icon: "home" as const },
        { key: "today", href: "/admin", label: "Today", icon: "sun" as const },
        { key: "dump", href: "/admin/dump", label: "Brain dump", icon: "bulb" as const },
        { key: "us", href: "/us", label: "Us", icon: "heart" as const },
      ];
  return (
    <nav className={`fixed inset-x-0 bottom-0 z-10 mx-auto grid max-w-md ${kid ? "grid-cols-3" : "grid-cols-4"} border-t border-line bg-white pb-[env(safe-area-inset-bottom)]`}>
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          className={`flex h-16 flex-col items-center justify-center gap-1 text-xs font-bold ${active === t.key ? "text-coral" : "text-muted"}`}
        >
          <Icon name={t.icon} />
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-[20px] bg-white p-4 shadow-[0_1px_0_var(--color-line)] ${className}`}>{children}</div>;
}

export function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between">
      <h2 className="font-display text-xl font-semibold">{children}</h2>
      {right}
    </div>
  );
}

export function Avatar({ member, size = 40 }: { member: Pick<Member, "name" | "colour">; size?: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full font-extrabold text-white"
      style={{ width: size, height: size, background: member.colour, fontSize: size * 0.4 }}
      aria-label={member.name}
    >
      {member.name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function Chip({ children, bg = "#F1ECFA", fg = "#2B2340" }: { children: React.ReactNode; bg?: string; fg?: string }) {
  return (
    <span className="inline-block rounded-full px-2.5 py-0.5 text-xs font-bold" style={{ background: bg, color: fg }}>
      {children}
    </span>
  );
}

export const inputClass =
  "h-12 w-full rounded-2xl border-2 border-line bg-white px-3.5 text-ink outline-none focus:border-coral";

export const primaryButton =
  "flex h-14 w-full items-center justify-center rounded-full bg-coral font-display text-lg font-semibold text-white active:scale-[0.99]";

export const secondaryButton =
  "flex h-11 items-center justify-center rounded-full border-2 border-line bg-white px-4 text-sm font-extrabold text-ink";

type IconName = "back" | "home" | "sun" | "bulb" | "heart" | "check" | "plus" | "calendar" | "dollar" | "fork" | "cart" | "swap" | "gear" | "repeat";

export function Icon({ name, size = 24, color = "currentColor", stroke = 2 }: { name: IconName; size?: number; color?: string; stroke?: number }) {
  const paths: Record<IconName, React.ReactNode> = {
    back: <path d="M15 18l-6-6 6-6" />,
    home: <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />,
    sun: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </>
    ),
    bulb: <path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z" />,
    heart: <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z" />,
    check: <path d="M5 12l5 5L20 7" />,
    plus: <path d="M12 5v14M5 12h14" />,
    calendar: (
      <>
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
      </>
    ),
    dollar: <path d="M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />,
    fork: <path d="M3 2v7a3 3 0 0 0 6 0V2M6 2v20M18 2c-2 0-3 3-3 7h3v13" />,
    cart: (
      <>
        <circle cx="9" cy="21" r="1" />
        <circle cx="20" cy="21" r="1" />
        <path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6" />
      </>
    ),
    swap: <path d="M17 1l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3" />,
    gear: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" />
      </>
    ),
    repeat: <path d="M17 1l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3" />,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}
