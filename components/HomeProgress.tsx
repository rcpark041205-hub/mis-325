"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { getQuizResult, listTrades } from "@/lib/storage";

function subscribe(cb: () => void) {
  window.addEventListener("optionslab-storage", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("optionslab-storage", cb);
    window.removeEventListener("storage", cb);
  };
}

const snapshot = () => {
  const q = getQuizResult();
  return JSON.stringify({ level: q?.level ?? null, score: q ? `${q.score}/${q.total}` : null, trades: listTrades().length });
};

export default function HomeProgress() {
  const raw = useSyncExternalStore(subscribe, snapshot, () => "null");
  const data = JSON.parse(raw) as { level: string | null; score: string | null; trades: number } | null;
  if (!data || (!data.level && data.trades === 0)) return null;
  return (
    <section className="mt-10 flex flex-wrap items-center gap-4 rounded-2xl border border-slate-800 bg-slate-900/50 p-4 text-sm">
      <span className="font-semibold text-slate-200">Your progress</span>
      {data.level && (
        <span className="text-slate-300">
          Skill level: <b className="text-emerald-300">{data.level}</b> ({data.score})
        </span>
      )}
      <span className="text-slate-300">
        Saved trades: <b className="text-slate-100">{data.trades}</b>
      </span>
      <Link href="/trades" className="ml-auto text-sky-300 hover:underline">
        View my trades →
      </Link>
    </section>
  );
}
