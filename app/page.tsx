import Link from "next/link";
import HomeProgress from "@/components/HomeProgress";
import { STRATEGIES } from "@/lib/strategies";

const STEPS = [
  {
    n: "1",
    title: "Check your skill level",
    text: "Take an 8-question skill check. OptionsLab tells you where to start and which lessons to review.",
    href: "/quiz",
    cta: "Take the skill check",
  },
  {
    n: "2",
    title: "Learn the fundamentals",
    text: "Short, plain-English lessons on calls, puts, breakeven, time decay, volatility and risk — each linked to a live example.",
    href: "/learn",
    cta: "Start learning",
  },
  {
    n: "3",
    title: "Simulate before you trade",
    text: "Pick a real stock, build a strategy, and drag the price to see your profit or loss — today and at expiration.",
    href: "/simulate",
    cta: "Open the simulator",
  },
];

export default function Home() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <section className="grid items-center gap-10 lg:grid-cols-2">
        <div>
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-300">
            Education first · No real money
          </span>
          <h1 className="mt-4 text-4xl font-bold tracking-tight text-slate-50 sm:text-5xl">
            Understand an options trade <span className="text-emerald-400">before</span> you place it.
          </h1>
          <p className="mt-4 text-lg text-slate-300">
            OptionsLab shows you exactly what you can make, what you can lose, and where you break even — in plain English — so
            beginners can learn options without risking a dollar.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/simulate" className="btn-primary px-5 py-2.5 text-base">
              Try the simulator
            </Link>
            <Link href="/quiz" className="btn-ghost px-5 py-2.5 text-base">
              I&apos;m new — where do I start?
            </Link>
          </div>
        </div>
        <HeroChart />
      </section>

      <HomeProgress />

      <section className="mt-14 grid gap-5 md:grid-cols-3">
        {STEPS.map((s) => (
          <div key={s.n} className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
            <div className="grid h-8 w-8 place-items-center rounded-full bg-slate-800 text-sm font-semibold text-emerald-300">{s.n}</div>
            <h2 className="mt-3 text-lg font-semibold text-slate-100">{s.title}</h2>
            <p className="mt-2 flex-1 text-sm text-slate-400">{s.text}</p>
            <Link href={s.href} className="mt-4 text-sm font-medium text-sky-300 hover:underline">
              {s.cta} →
            </Link>
          </div>
        ))}
      </section>

      <section className="mt-14">
        <h2 className="text-xl font-semibold text-slate-100">Strategies you can simulate</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {STRATEGIES.map((s) => (
            <Link
              key={s.slug}
              href={`/simulate?strategy=${s.slug}`}
              className="rounded-xl border border-slate-800 bg-slate-900/40 p-4 transition hover:border-emerald-500/50"
            >
              <div className="font-medium text-slate-100">{s.name}</div>
              <div className="mt-1 text-xs text-slate-500">
                {s.outlook} · {s.level}
              </div>
              <p className="mt-2 text-sm text-slate-400">{s.summary}</p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

function HeroChart() {
  // Static illustration of a long call payoff.
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-2xl shadow-emerald-500/5">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>Long Call · Strike $100 · Premium $4</span>
        <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-300">Max loss $400</span>
      </div>
      <svg viewBox="0 0 400 220" className="mt-3 w-full">
        <defs>
          <clipPath id="hero-up">
            <rect x="0" y="0" width="400" height="150" />
          </clipPath>
          <clipPath id="hero-down">
            <rect x="0" y="150" width="400" height="70" />
          </clipPath>
        </defs>
        <path d="M0,182 L200,182 L400,30 L400,150 L0,150Z" clipPath="url(#hero-up)" className="fill-emerald-500/20" />
        <path d="M0,182 L200,182 L400,30 L400,150 L0,150Z" clipPath="url(#hero-down)" className="fill-rose-500/20" />
        <line x1="0" x2="400" y1="150" y2="150" className="stroke-slate-600" />
        <path d="M0,182 Q120,180 200,160 T400,45" fill="none" strokeWidth="2" strokeDasharray="6 4" className="stroke-violet-400" />
        <path d="M0,182 L200,182 L400,30" fill="none" strokeWidth="3" className="stroke-slate-100" />
        <line x1="242" x2="242" y1="0" y2="220" strokeDasharray="4 4" className="stroke-amber-400/70" />
        <text x="248" y="14" className="fill-amber-300 text-[11px]">Breakeven $104</text>
        <text x="8" y="200" className="fill-rose-300 text-[11px]">Loss limited to premium</text>
        <text x="300" y="70" className="fill-emerald-300 text-[11px]">Unlimited upside</text>
      </svg>
    </div>
  );
}
