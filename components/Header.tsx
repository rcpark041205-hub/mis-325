"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/simulate", label: "Simulator" },
  { href: "/learn", label: "Learn" },
  { href: "/quiz", label: "Skill Check" },
  { href: "/trades", label: "My Trades" },
];

export default function Header() {
  const path = usePathname();
  return (
    <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-950/80 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 font-semibold text-slate-100">
          <span className="grid h-7 w-7 place-items-center rounded-md bg-emerald-500 text-sm font-bold text-slate-950">OL</span>
          OptionsLab
        </Link>
        <nav className="flex flex-wrap gap-1 text-sm">
          {NAV.map((n) => {
            const active = path === n.href || path.startsWith(`${n.href}/`);
            return (
              <Link
                key={n.href}
                href={n.href}
                className={`rounded-md px-3 py-1.5 transition ${active ? "bg-slate-800 text-slate-100" : "text-slate-400 hover:text-slate-100"}`}
              >
                {n.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
