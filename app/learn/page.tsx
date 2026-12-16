import Link from "next/link";
import { LESSONS, STRATEGIES, getStrategy } from "@/lib/strategies";

export const metadata = { title: "Learn — OptionsLab" };

export default function LearnPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="text-3xl font-bold text-slate-50">Learn options, one idea at a time</h1>
      <p className="mt-2 text-slate-400">
        Each lesson takes 2–3 minutes. Not sure where to start?{" "}
        <Link href="/quiz" className="text-sky-300 hover:underline">
          Take the skill check
        </Link>
        .
      </p>

      <section className="mt-8 space-y-4" id="lessons">
        <h2 className="text-xl font-semibold text-slate-100">Fundamentals</h2>
        {LESSONS.map((l, i) => {
          const s = l.tryIt ? getStrategy(l.tryIt) : undefined;
          return (
            <details
              key={l.slug}
              id={l.slug}
              className="group rounded-2xl border border-slate-800 bg-slate-900/50 p-5 open:border-slate-700"
              open={i === 0}
            >
              <summary className="flex cursor-pointer list-none items-center gap-3">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-800 text-xs font-semibold text-emerald-300">{i + 1}</span>
                <span className="flex-1 font-medium text-slate-100">{l.title}</span>
                <span className="text-xs text-slate-500">{l.minutes} min</span>
                <span className="text-slate-500 transition group-open:rotate-90">›</span>
              </summary>
              <div className="mt-4 space-y-3 pl-10 text-slate-300">
                {l.body.map((p) => (
                  <p key={p}>{p}</p>
                ))}
                {s && (
                  <Link href={`/simulate?strategy=${s.slug}`} className="btn-ghost inline-block">
                    Try it: open a {s.name} in the simulator →
                  </Link>
                )}
              </div>
            </details>
          );
        })}
      </section>

      <section className="mt-12" id="strategies">
        <h2 className="text-xl font-semibold text-slate-100">Strategy guide</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {STRATEGIES.map((s) => (
            <div key={s.slug} className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-lg font-semibold text-slate-100">{s.name}</h3>
                <span className="shrink-0 text-xs text-slate-500">
                  {s.outlook} · {s.level}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-400">{s.summary}</p>
              <dl className="mt-3 flex-1 space-y-2 text-sm">
                <Row label="How it works" text={s.howItWorks} />
                <Row label="When to use" text={s.whenToUse} />
                <Row label="Max profit" text={s.maxProfit} />
                <Row label="Max loss" text={s.maxLoss} />
                <Row label="Watch out" text={s.watchOut} />
              </dl>
              <Link href={`/simulate?strategy=${s.slug}`} className="mt-4 text-sm font-medium text-sky-300 hover:underline">
                Simulate a {s.name} →
              </Link>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function Row({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="text-slate-300">{text}</dd>
    </div>
  );
}
