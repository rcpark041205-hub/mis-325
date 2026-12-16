"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import PayoffChart from "./PayoffChart";
import {
  Leg,
  LegKind,
  MarketInputs,
  analyze,
  blackScholes,
  fmtMoney,
  fmtPrice,
  newId,
  positionGreeks,
  positionPL,
  roundStrike,
  round2,
  strikeStep,
  theoreticalEntry,
} from "@/lib/options";
import { STRATEGIES, Strategy, buildLegs, getStrategy } from "@/lib/strategies";
import { getTrade, saveTrade } from "@/lib/storage";
import type { QuoteResponse } from "@/app/api/quote/route";

const DEFAULT_SYMBOL = "AAPL";
const OUTLOOK_STYLE: Record<string, string> = {
  Bullish: "text-emerald-300 bg-emerald-500/10 border-emerald-500/30",
  Bearish: "text-rose-300 bg-rose-500/10 border-rose-500/30",
  Neutral: "text-sky-300 bg-sky-500/10 border-sky-500/30",
  "Big move": "text-amber-300 bg-amber-500/10 border-amber-500/30",
};

export default function Simulator() {
  const params = useSearchParams();
  const initialStrategy = getStrategy(params.get("strategy") ?? "") ?? STRATEGIES[0];
  const tradeId = params.get("trade");

  const [symbolInput, setSymbolInput] = useState(DEFAULT_SYMBOL);
  const [symbol, setSymbol] = useState(DEFAULT_SYMBOL);
  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  const [quoteStatus, setQuoteStatus] = useState<"idle" | "loading" | "error">("idle");
  const [quoteError, setQuoteError] = useState("");

  const [spot, setSpot] = useState(100);
  const [ivPct, setIvPct] = useState(30);
  const [dte, setDte] = useState(30);
  const [ratePct, setRatePct] = useState(4);
  const [account, setAccount] = useState(10000);

  const [strategy, setStrategy] = useState<Strategy | null>(initialStrategy);
  const [legs, setLegs] = useState<Leg[]>(() => buildLegs(initialStrategy, { spot: 100, iv: 0.3, rate: 0.04, dte: 30 }));
  const [modified, setModified] = useState(false);

  const [targetPrice, setTargetPrice] = useState(100);
  const [daysPassed, setDaysPassed] = useState(0);
  const [range, setRange] = useState(0.3);
  const [showChain, setShowChain] = useState(false);

  const [loadedTradeId, setLoadedTradeId] = useState<string | null>(null);
  const [tradeName, setTradeName] = useState("");
  const [notes, setNotes] = useState("");
  const [savedMsg, setSavedMsg] = useState("");

  const market: MarketInputs = useMemo(
    () => ({ spot, iv: Math.max(ivPct, 1) / 100, rate: ratePct / 100, dte: Math.max(dte, 0) }),
    [spot, ivPct, ratePct, dte],
  );

  // Premiums follow the theoretical price unless the user typed one.
  const pricedLegs = useMemo(
    () => legs.map((l) => (l.manual ? l : { ...l, entry: theoreticalEntry(l.kind, l.strike, market) })),
    [legs, market],
  );

  const loadQuote = useCallback(
    async (sym: string, opts: { rebuild: boolean }) => {
      setQuoteStatus("loading");
      setQuoteError("");
      try {
        const res = await fetch(`/api/quote?symbol=${encodeURIComponent(sym)}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Could not load that ticker.");
        const q = data as QuoteResponse;
        setQuote(q);
        setSymbol(q.symbol);
        setSymbolInput(q.symbol);
        setSpot(round2(q.price));
        setTargetPrice(round2(q.price));
        if (q.historicalVol) setIvPct(Math.round(Math.min(Math.max(q.historicalVol * 100, 10), 150)));
        setQuoteStatus("idle");
        if (opts.rebuild) {
          const m = {
            spot: q.price,
            iv: q.historicalVol ? Math.min(Math.max(q.historicalVol, 0.1), 1.5) : 0.3,
            rate: 0.04,
            dte,
          };
          setLegs((prev) => {
            if (strategy && !modified) return buildLegs(strategy, m);
            return prev;
          });
        }
      } catch (e) {
        setQuoteStatus("error");
        setQuoteError(e instanceof Error ? e.message : "Could not load that ticker.");
        setSymbol(sym.toUpperCase());
      }
    },
    [dte, modified, strategy],
  );

  // First load: a saved trade, or the default ticker.
  useEffect(() => {
    if (tradeId) {
      const t = getTrade(tradeId);
      if (t) {
        /* eslint-disable react-hooks/set-state-in-effect -- one-time hydration from localStorage */
        setLoadedTradeId(t.id);
        setSymbol(t.symbol);
        setSymbolInput(t.symbol);
        setSpot(t.spot);
        setTargetPrice(t.spot);
        setIvPct(Math.round(t.iv * 100));
        setDte(t.dte);
        setRatePct(Math.round(t.rate * 1000) / 10);
        setLegs(t.legs.map((l) => ({ ...l, manual: true })));
        setStrategy(getStrategy(t.strategy) ?? null);
        setModified(true);
        setTradeName(t.name);
        setNotes(t.notes);
        /* eslint-enable react-hooks/set-state-in-effect */
        return;
      }
    }
    loadQuote(DEFAULT_SYMBOL, { rebuild: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const analysis = useMemo(() => analyze(pricedLegs, market), [pricedLegs, market]);
  const greeks = useMemo(() => positionGreeks(pricedLegs, market), [pricedLegs, market]);
  const daysLeft = Math.max(dte - daysPassed, 0);
  const scenarioPL = positionPL(pricedLegs, targetPrice, daysLeft, market);
  const lo = Math.max(0.01, spot * (1 - range));
  const hi = spot * (1 + range);

  // ---------- actions ----------
  const pickStrategy = (s: Strategy) => {
    setStrategy(s);
    setLegs(buildLegs(s, market));
    setModified(false);
    setLoadedTradeId(null);
    setSavedMsg("");
  };

  const updateLeg = (id: string, patch: Partial<Leg>) => {
    setLegs((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));
    setModified(true);
  };

  const addLeg = (kind: LegKind, side: "buy" | "sell" = "buy", strike?: number) => {
    const k = strike ?? roundStrike(spot, spot);
    setLegs((ls) => [...ls, { id: newId(), kind, side, strike: kind === "stock" ? 0 : k, qty: kind === "stock" ? 100 : 1, entry: 0 }]);
    setModified(true);
  };

  const removeLeg = (id: string) => {
    setLegs((ls) => ls.filter((l) => l.id !== id));
    setModified(true);
  };

  const repriceAll = () => setLegs((ls) => ls.map((l) => ({ ...l, manual: false })));

  const onSave = (asNew: boolean) => {
    const name = tradeName.trim() || `${symbol} ${strategy && !modified ? strategy.name : "Custom"}`;
    const saved = saveTrade({
      id: asNew ? undefined : loadedTradeId ?? undefined,
      name,
      notes,
      symbol,
      spot,
      iv: market.iv,
      dte,
      rate: market.rate,
      strategy: strategy?.slug ?? "custom",
      legs: pricedLegs.map((l) => ({ ...l, manual: true })),
    });
    setLoadedTradeId(saved.id);
    setTradeName(saved.name);
    setSavedMsg(asNew || !loadedTradeId ? "Trade saved." : "Trade updated.");
  };

  // ---------- plain-English risk summary ----------
  const risk = useMemo(() => {
    const { maxLoss, maxProfit, breakevens, netCost } = analysis;
    let level: "Low" | "Moderate" | "Elevated" | "High";
    const pctOfAccount = isFinite(maxLoss) && account > 0 ? (maxLoss / account) * 100 : Infinity;
    if (!isFinite(maxLoss)) level = "High";
    else if (pctOfAccount > 10) level = "High";
    else if (pctOfAccount > 5 || (isFinite(maxProfit) && maxLoss > maxProfit * 3)) level = "Elevated";
    else if (pctOfAccount > 2) level = "Moderate";
    else level = "Low";

    const notes: string[] = [];
    if (Math.abs(netCost) > 0.005) {
      notes.push(
        netCost > 0
          ? `You pay ${fmtMoney(netCost)} up front to open this trade (a debit).`
          : `You collect ${fmtMoney(-netCost)} up front when you open this trade (a credit).`,
      );
    }
    if (!isFinite(maxLoss)) {
      notes.push("Your possible loss is UNLIMITED — if the stock keeps rising, you keep losing. Consider buying a higher call to cap the risk.");
    } else {
      notes.push(`Worst case at expiration you lose ${fmtMoney(maxLoss)}${account > 0 ? ` — ${pctOfAccount.toFixed(1)}% of a ${fmtMoney(account)} account` : ""}.`);
    }
    notes.push(isFinite(maxProfit) ? `Best case you make ${fmtMoney(maxProfit)}.` : "Your possible profit is unlimited if the stock keeps rising.");

    if (breakevens.length === 1) {
      const be = breakevens[0];
      const above = positionPL(pricedLegs, be * 1.01 + 0.01, 0, market) > 0;
      const move = ((be - spot) / spot) * 100;
      notes.push(
        `To profit at expiration, ${symbol} needs to finish ${above ? "above" : "below"} ${fmtPrice(be)} (${move >= 0 ? "+" : ""}${move.toFixed(1)}% from today).`,
      );
    } else if (breakevens.length === 2) {
      const mid = (breakevens[0] + breakevens[1]) / 2;
      const inside = positionPL(pricedLegs, mid, 0, market) > 0;
      notes.push(
        inside
          ? `You profit if ${symbol} finishes between ${fmtPrice(breakevens[0])} and ${fmtPrice(breakevens[1])}.`
          : `You profit if ${symbol} finishes below ${fmtPrice(breakevens[0])} or above ${fmtPrice(breakevens[1])}.`,
      );
    }
    if (Math.abs(greeks.theta) >= 0.5) {
      notes.push(
        greeks.theta < 0
          ? `Time is working against you: the position loses about ${fmtMoney(-greeks.theta)} per day if nothing else changes.`
          : `Time is on your side: the position gains about ${fmtMoney(greeks.theta)} per day if nothing else changes.`,
      );
    }
    if (Math.abs(greeks.delta) >= 0.5) {
      notes.push(`If ${symbol} rises $1 today, the position ${greeks.delta >= 0 ? "gains" : "loses"} about ${fmtMoney(Math.abs(greeks.delta))}.`);
    }
    if (isFinite(maxLoss) && maxLoss > 0 && account > 0 && pctOfAccount > 2) {
      notes.push(`Rule of thumb: risk 1–2% of your account per trade. This trade risks ${pctOfAccount.toFixed(1)}% — consider fewer contracts or a spread.`);
    }
    return { level, notes, pctOfAccount };
  }, [analysis, greeks, account, pricedLegs, market, spot, symbol]);

  const dayChange = quote?.previousClose ? quote.price - quote.previousClose : null;

  return (
    <div className="mx-auto grid w-full max-w-7xl gap-6 px-4 py-6 lg:grid-cols-[380px_1fr]">
      {/* ---------- LEFT: inputs ---------- */}
      <div className="space-y-5">
        <Card title="1. Pick a stock">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (symbolInput.trim()) {
                setLoadedTradeId(null);
                loadQuote(symbolInput.trim(), { rebuild: true });
              }
            }}
          >
            <input
              value={symbolInput}
              onChange={(e) => setSymbolInput(e.target.value.toUpperCase())}
              placeholder="Ticker, e.g. AAPL"
              className="input flex-1 uppercase"
              aria-label="Ticker symbol"
            />
            <button className="btn-primary" disabled={quoteStatus === "loading"}>
              {quoteStatus === "loading" ? "Loading…" : "Load"}
            </button>
          </form>
          {quote && quote.symbol === symbol && (
            <div className="mt-3">
              <div className="flex items-baseline justify-between">
                <div>
                  <div className="font-semibold text-slate-100">{quote.symbol}</div>
                  <div className="text-xs text-slate-400">{quote.name}</div>
                </div>
                <div className="text-right">
                  <div className="text-xl font-semibold text-slate-100">{fmtPrice(quote.price)}</div>
                  {dayChange !== null && (
                    <div className={`text-xs ${dayChange >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                      {dayChange >= 0 ? "+" : ""}
                      {dayChange.toFixed(2)} ({((dayChange / quote.previousClose!) * 100).toFixed(2)}%) today
                    </div>
                  )}
                </div>
              </div>
              {quote.history.length > 5 && <Sparkline data={quote.history.map((h) => h.c)} />}
              {quote.fiftyTwoWeekLow && quote.fiftyTwoWeekHigh && (
                <div className="text-xs text-slate-400">
                  52-week range: {fmtPrice(quote.fiftyTwoWeekLow)} – {fmtPrice(quote.fiftyTwoWeekHigh)}
                </div>
              )}
            </div>
          )}
          {quoteStatus === "error" && (
            <p className="mt-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-2 text-xs text-amber-200">
              {quoteError} You can still practice: type a stock price below.
            </p>
          )}
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Field label="Stock price ($)" hint="The price you're simulating from">
              <NumberInput
                value={spot}
                step={0.01}
                min={0.01}
                onChange={(v) => {
                  setSpot(v);
                  setTargetPrice(v);
                }}
              />
            </Field>
            <Field label="Volatility (IV %)" hint="How much the market expects it to move">
              <NumberInput value={ivPct} step={1} min={1} max={300} onChange={setIvPct} />
            </Field>
            <Field label="Days to expiration" hint="When the options expire">
              <NumberInput
                value={dte}
                step={1}
                min={1}
                max={1000}
                onChange={(v) => {
                  setDte(Math.round(v));
                  setDaysPassed((d) => Math.min(d, Math.round(v)));
                }}
              />
            </Field>
            <Field label="Account size ($)" hint="Used to size your risk">
              <NumberInput value={account} step={500} min={0} onChange={setAccount} />
            </Field>
          </div>
          {quote?.historicalVol && quote.symbol === symbol && (
            <p className="mt-2 text-xs text-slate-500">
              IV is pre-filled from {symbol}&apos;s actual movement over the last 30 trading days (
              {(quote.historicalVol * 100).toFixed(0)}%).
            </p>
          )}
        </Card>

        <Card title="2. Choose a strategy">
          <div className="grid grid-cols-2 gap-2">
            {STRATEGIES.map((s) => (
              <button
                key={s.slug}
                onClick={() => pickStrategy(s)}
                className={`rounded-lg border px-3 py-2 text-left text-sm transition ${
                  strategy?.slug === s.slug && !modified
                    ? "border-emerald-400 bg-emerald-500/10"
                    : "border-slate-700 hover:border-slate-500 hover:bg-slate-800/60"
                }`}
              >
                <div className="font-medium text-slate-100">{s.name}</div>
                <div className="mt-1 flex gap-1">
                  <span className={`rounded border px-1.5 text-[10px] ${OUTLOOK_STYLE[s.outlook]}`}>{s.outlook}</span>
                  <span className="rounded border border-slate-700 px-1.5 text-[10px] text-slate-400">{s.level}</span>
                </div>
              </button>
            ))}
          </div>
        </Card>

        <Card
          title="3. Adjust the legs"
          action={
            legs.some((l) => l.manual) ? (
              <button onClick={repriceAll} className="text-xs text-sky-300 hover:underline">
                Reprice all
              </button>
            ) : undefined
          }
        >
          <div className="space-y-3">
            {pricedLegs.map((leg) => (
              <LegRow key={leg.id} leg={leg} market={market} onChange={(p) => updateLeg(leg.id, p)} onRemove={() => removeLeg(leg.id)} />
            ))}
            {legs.length === 0 && <p className="text-sm text-slate-400">No legs yet. Add one below or pick a strategy.</p>}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn-ghost" onClick={() => addLeg("call")}>+ Call</button>
            <button className="btn-ghost" onClick={() => addLeg("put")}>+ Put</button>
            <button className="btn-ghost" onClick={() => addLeg("stock")}>+ 100 shares</button>
            <button className="btn-ghost" onClick={() => setShowChain((v) => !v)}>
              {showChain ? "Hide" : "Show"} practice chain
            </button>
          </div>
          {showChain && <PracticeChain market={market} onAdd={(kind, side, strike) => addLeg(kind, side, strike)} />}
        </Card>
      </div>

      {/* ---------- RIGHT: results ---------- */}
      <div className="min-w-0 space-y-5">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          <Stat
            label={analysis.netCost >= 0 ? "Cost to open" : "Credit received"}
            value={fmtMoney(Math.abs(analysis.netCost))}
            tone={analysis.netCost >= 0 ? "neutral" : "good"}
          />
          <Stat label="Max profit" value={fmtMoney(analysis.maxProfit)} tone="good" />
          <Stat label="Max loss" value={isFinite(analysis.maxLoss) ? fmtMoney(-analysis.maxLoss) : "Unlimited"} tone="bad" />
          <Stat
            label={analysis.breakevens.length > 1 ? "Breakevens" : "Breakeven"}
            value={analysis.breakevens.length ? analysis.breakevens.map((b) => fmtPrice(b)).join(" / ") : "—"}
          />
          <Stat label="Chance of profit" value={`${(analysis.probProfit * 100).toFixed(0)}%`} hint="Estimated from volatility" />
        </div>

        <Card title="Profit & loss chart">
          <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
            <Legend className="bg-slate-100" label="At expiration" />
            {daysLeft > 0 && <Legend className="bg-violet-400" dashed label={`With ${daysLeft} days left`} />}
            <Legend className="bg-fuchsia-400" label="Your scenario" />
            <Legend className="bg-amber-400" dashed label="Breakeven" />
            <span className="ml-auto">
              Zoom:{" "}
              {[0.15, 0.3, 0.5].map((r) => (
                <button key={r} onClick={() => setRange(r)} className={`ml-1 rounded px-1.5 ${range === r ? "bg-slate-700 text-slate-100" : "hover:text-slate-200"}`}>
                  ±{r * 100}%
                </button>
              ))}
            </span>
          </div>
          <PayoffChart
            legs={pricedLegs}
            market={market}
            daysLeft={daysLeft}
            targetPrice={targetPrice}
            onTargetChange={(p) => setTargetPrice(round2(p))}
            breakevens={analysis.breakevens}
            range={range}
          />
          <p className="mt-1 text-xs text-slate-500">Tip: click or drag on the chart to move your scenario price.</p>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block">
              <div className="mb-1 flex justify-between text-sm">
                <span className="text-slate-300">Stock price scenario</span>
                <span className="font-medium text-fuchsia-300">
                  {fmtPrice(targetPrice)} ({targetPrice >= spot ? "+" : ""}
                  {(((targetPrice - spot) / spot) * 100).toFixed(1)}%)
                </span>
              </div>
              <input
                type="range"
                min={lo}
                max={hi}
                step={(hi - lo) / 400}
                value={Math.min(Math.max(targetPrice, lo), hi)}
                onChange={(e) => setTargetPrice(round2(Number(e.target.value)))}
                className="w-full accent-fuchsia-400"
              />
            </label>
            <label className="block">
              <div className="mb-1 flex justify-between text-sm">
                <span className="text-slate-300">Days from now</span>
                <span className="font-medium text-violet-300">
                  {daysPassed} {daysPassed === 1 ? "day" : "days"} ({daysLeft} left)
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={dte}
                step={1}
                value={daysPassed}
                onChange={(e) => setDaysPassed(Number(e.target.value))}
                className="w-full accent-violet-400"
              />
            </label>
          </div>

          <div
            className={`mt-4 rounded-lg border p-4 ${
              scenarioPL >= 0 ? "border-emerald-500/30 bg-emerald-500/10" : "border-rose-500/30 bg-rose-500/10"
            }`}
          >
            <div className="text-sm text-slate-300">
              If {symbol} is at <b className="text-slate-100">{fmtPrice(targetPrice)}</b>{" "}
              {daysLeft === 0 ? "at expiration" : daysPassed === 0 ? "today" : `in ${daysPassed} ${daysPassed === 1 ? "day" : "days"}`}, you would…
            </div>
            <div className={`text-2xl font-semibold ${scenarioPL >= 0 ? "text-emerald-300" : "text-rose-300"}`}>
              {scenarioPL >= 0 ? "make" : "lose"} {fmtMoney(Math.abs(scenarioPL))}
              {isFinite(analysis.maxLoss) && analysis.maxLoss > 0 && (
                <span className="ml-2 text-sm font-normal text-slate-400">
                  ({((scenarioPL / analysis.maxLoss) * 100).toFixed(0)}% of the amount at risk)
                </span>
              )}
            </div>
          </div>
        </Card>

        <div className="grid gap-5 xl:grid-cols-2">
          <Card title="Risk check">
            <div className="mb-3 flex items-center gap-2">
              <span className="text-sm text-slate-400">Risk level:</span>
              <RiskBadge level={risk.level} />
            </div>
            <ul className="space-y-2 text-sm text-slate-300">
              {risk.notes.map((n) => (
                <li key={n} className="flex gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-500" />
                  <span>{n}</span>
                </li>
              ))}
            </ul>
          </Card>

          <Card title="What-if table">
            <ScenarioTable legs={pricedLegs} market={market} daysLeft={daysLeft} daysPassed={daysPassed} />
          </Card>
        </div>

        {strategy && !modified && <StrategyExplainer strategy={strategy} />}

        <div className="grid gap-5 xl:grid-cols-2">
          <Card title="Save this trade">
            <div className="space-y-3">
              <Field label="Name">
                <input
                  className="input w-full"
                  value={tradeName}
                  placeholder={`${symbol} ${strategy && !modified ? strategy.name : "Custom"}`}
                  onChange={(e) => setTradeName(e.target.value)}
                />
              </Field>
              <Field label="Notes (why you'd take this trade)">
                <textarea className="input min-h-20 w-full" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </Field>
              <div className="flex flex-wrap items-center gap-2">
                <button className="btn-primary" onClick={() => onSave(false)} disabled={pricedLegs.length === 0}>
                  {loadedTradeId ? "Update saved trade" : "Save trade"}
                </button>
                {loadedTradeId && (
                  <button className="btn-ghost" onClick={() => onSave(true)}>
                    Save as new
                  </button>
                )}
                {savedMsg && (
                  <span className="text-sm text-emerald-300">
                    {savedMsg}{" "}
                    <Link href="/trades" className="underline">
                      View my trades
                    </Link>
                  </span>
                )}
              </div>
            </div>
          </Card>

          <Card title={`${symbol} headlines`}>
            {quote?.news?.length && quote.symbol === symbol ? (
              <ul className="space-y-3">
                {quote.news.map((n) => (
                  <li key={n.link}>
                    <a href={n.link} target="_blank" rel="noopener noreferrer" className="text-sm text-slate-200 hover:text-sky-300 hover:underline">
                      {n.title}
                    </a>
                    <div className="text-xs text-slate-500">
                      {n.publisher}
                      {n.time ? ` · ${new Date(n.time).toLocaleDateString()}` : ""}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-400">
                {quoteStatus === "loading" ? "Loading headlines…" : "No recent headlines. Load a ticker to see news that could move the stock."}
              </p>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

// ---------- sub-components ----------

function LegRow({ leg, market, onChange, onRemove }: { leg: Leg; market: MarketInputs; onChange: (p: Partial<Leg>) => void; onRemove: () => void }) {
  const fair = theoreticalEntry(leg.kind, leg.strike, market);
  const isStock = leg.kind === "stock";
  return (
    <div className="rounded-lg border border-slate-700 bg-slate-900/40 p-3">
      <div className="flex items-center gap-2">
        <div className="flex overflow-hidden rounded-md border border-slate-600 text-xs">
          {(["buy", "sell"] as const).map((s) => (
            <button
              key={s}
              onClick={() => onChange({ side: s })}
              className={`px-2 py-1 capitalize ${
                leg.side === s ? (s === "buy" ? "bg-emerald-500/30 text-emerald-200" : "bg-rose-500/30 text-rose-200") : "text-slate-400"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
        <select
          value={leg.kind}
          onChange={(e) => {
            const kind = e.target.value as LegKind;
            onChange({
              kind,
              strike: kind === "stock" ? 0 : leg.strike || roundStrike(market.spot, market.spot),
              qty: kind === "stock" ? 100 : 1,
              manual: false,
            });
          }}
          className="input py-1 text-sm"
          aria-label="Leg type"
        >
          <option value="call">Call</option>
          <option value="put">Put</option>
          <option value="stock">Stock</option>
        </select>
        <button onClick={onRemove} className="ml-auto text-slate-500 hover:text-rose-400" aria-label="Remove leg">
          ✕
        </button>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {!isStock && (
          <Field label="Strike">
            <NumberInput value={leg.strike} step={strikeStep(market.spot)} min={0.5} onChange={(v) => onChange({ strike: v })} />
          </Field>
        )}
        <Field label={isStock ? "Shares" : "Contracts"}>
          <NumberInput value={leg.qty} step={isStock ? 100 : 1} min={1} onChange={(v) => onChange({ qty: Math.max(1, Math.round(v)) })} />
        </Field>
        <Field label={isStock ? "Price paid" : "Premium"}>
          <NumberInput value={leg.entry} step={0.05} min={0} onChange={(v) => onChange({ entry: v, manual: true })} />
        </Field>
      </div>
      {!isStock && (
        <div className="mt-1 text-[11px] text-slate-500">
          {leg.side === "buy" ? "Costs" : "Pays you"} {fmtMoney(leg.entry * 100 * leg.qty)}
          {leg.manual && Math.abs(fair - leg.entry) > 0.01 && (
            <>
              {" "}· fair value {fmtPrice(fair)}{" "}
              <button className="text-sky-300 hover:underline" onClick={() => onChange({ manual: false })}>
                use
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function PracticeChain({ market, onAdd }: { market: MarketInputs; onAdd: (kind: LegKind, side: "buy" | "sell", strike: number) => void }) {
  const step = strikeStep(market.spot);
  const atm = roundStrike(market.spot, market.spot);
  const strikes = Array.from({ length: 11 }, (_, i) => atm + (i - 5) * step).filter((k) => k > 0);
  const t = market.dte / 365;
  return (
    <div className="mt-3 overflow-x-auto">
      <p className="mb-2 text-xs text-slate-500">
        Practice prices calculated with the Black-Scholes model from the stock price, volatility and days to expiration. Real quotes will differ.
      </p>
      <table className="w-full text-xs">
        <thead className="text-slate-400">
          <tr>
            <th className="py-1 text-left">Call</th>
            <th>Δ</th>
            <th className="text-center text-slate-200">Strike</th>
            <th>Δ</th>
            <th className="text-right">Put</th>
          </tr>
        </thead>
        <tbody>
          {strikes.map((k) => {
            const c = blackScholes("call", market.spot, k, t, market.rate, market.iv);
            const p = blackScholes("put", market.spot, k, t, market.rate, market.iv);
            const itmCall = k < market.spot;
            return (
              <tr key={k} className="border-t border-slate-800">
                <td className={`py-1 ${itmCall ? "bg-sky-500/5" : ""}`}>
                  <span className="mr-1 text-slate-200">{c.price.toFixed(2)}</span>
                  <ChainBtn label="B" onClick={() => onAdd("call", "buy", k)} />
                  <ChainBtn label="S" sell onClick={() => onAdd("call", "sell", k)} />
                </td>
                <td className={`text-center text-slate-400 ${itmCall ? "bg-sky-500/5" : ""}`}>{c.delta.toFixed(2)}</td>
                <td className="text-center font-medium text-slate-100">{k.toFixed(step < 1 ? 1 : step % 1 ? 1 : 0)}</td>
                <td className={`text-center text-slate-400 ${!itmCall ? "bg-sky-500/5" : ""}`}>{p.delta.toFixed(2)}</td>
                <td className={`text-right ${!itmCall ? "bg-sky-500/5" : ""}`}>
                  <ChainBtn label="B" onClick={() => onAdd("put", "buy", k)} />
                  <ChainBtn label="S" sell onClick={() => onAdd("put", "sell", k)} />
                  <span className="ml-1 text-slate-200">{p.price.toFixed(2)}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-1 text-[11px] text-slate-500">Shaded = in the money. B = buy, S = sell. Δ = delta.</p>
    </div>
  );
}

function ChainBtn({ label, sell, onClick }: { label: string; sell?: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`mx-0.5 rounded px-1 text-[10px] font-semibold ${sell ? "bg-rose-500/20 text-rose-300 hover:bg-rose-500/40" : "bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/40"}`}
      aria-label={sell ? "Sell" : "Buy"}
    >
      {label}
    </button>
  );
}

function ScenarioTable({ legs, market, daysLeft, daysPassed }: { legs: Leg[]; market: MarketInputs; daysLeft: number; daysPassed: number }) {
  const moves = [-20, -10, -5, 0, 5, 10, 20];
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-xs text-slate-400">
          <tr>
            <th className="py-1 text-left">Stock moves</th>
            <th className="text-right">Price</th>
            {daysLeft > 0 && <th className="text-right">{daysPassed === 0 ? "Today" : `In ${daysPassed}d`}</th>}
            <th className="text-right">At expiration</th>
          </tr>
        </thead>
        <tbody>
          {moves.map((m) => {
            const s = market.spot * (1 + m / 100);
            const now = positionPL(legs, s, daysLeft, market);
            const exp = positionPL(legs, s, 0, market);
            return (
              <tr key={m} className="border-t border-slate-800">
                <td className="py-1 text-slate-300">{m === 0 ? "No change" : `${m > 0 ? "+" : ""}${m}%`}</td>
                <td className="text-right text-slate-400">{fmtPrice(s)}</td>
                {daysLeft > 0 && <td className={`text-right ${now >= 0 ? "text-emerald-400" : "text-rose-400"}`}>{fmtMoney(now, { sign: true })}</td>}
                <td className={`text-right ${exp >= 0 ? "text-emerald-400" : "text-rose-400"}`}>{fmtMoney(exp, { sign: true })}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function StrategyExplainer({ strategy }: { strategy: Strategy }) {
  return (
    <Card title={`About the ${strategy.name}`} action={<Link href="/learn#strategies" className="text-xs text-sky-300 hover:underline">All strategies →</Link>}>
      <p className="text-sm text-slate-300">{strategy.howItWorks}</p>
      <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
        <Info label="When to use it" text={strategy.whenToUse} />
        <Info label="Watch out" text={strategy.watchOut} />
        <Info label="Max profit" text={strategy.maxProfit} />
        <Info label="Max loss" text={strategy.maxLoss} />
      </div>
    </Card>
  );
}

function Info({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</div>
      <div className="text-slate-300">{text}</div>
    </div>
  );
}

function RiskBadge({ level }: { level: string }) {
  const style =
    level === "High"
      ? "bg-rose-500/20 text-rose-300 border-rose-500/40"
      : level === "Elevated"
        ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
        : level === "Moderate"
          ? "bg-sky-500/20 text-sky-300 border-sky-500/40"
          : "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
  return <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style}`}>{level}</span>;
}

function Stat({ label, value, tone = "neutral", hint }: { label: string; value: string; tone?: "good" | "bad" | "neutral"; hint?: string }) {
  const color = tone === "good" ? "text-emerald-300" : tone === "bad" ? "text-rose-300" : "text-slate-100";
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3" title={hint}>
      <div className="text-xs text-slate-400">{label}</div>
      <div className={`mt-0.5 truncate text-lg font-semibold ${color}`}>{value}</div>
    </div>
  );
}

function Legend({ className, label, dashed }: { className: string; label: string; dashed?: boolean }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`inline-block h-0.5 w-4 ${className} ${dashed ? "opacity-70 [mask-image:repeating-linear-gradient(90deg,#000_0_4px,transparent_4px_7px)]" : ""}`} />
      {label}
    </span>
  );
}

function Sparkline({ data }: { data: number[] }) {
  const w = 300;
  const h = 40;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${h - ((v - min) / (max - min || 1)) * h}`).join(" ");
  const up = data[data.length - 1] >= data[0];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="my-2 h-10 w-full" preserveAspectRatio="none" aria-label="Price over the last 3 months">
      <polyline points={pts} fill="none" strokeWidth={1.5} className={up ? "stroke-emerald-400" : "stroke-rose-400"} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function Card({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-300">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block" title={hint}>
      <span className="mb-1 block text-xs text-slate-400">{label}</span>
      {children}
    </label>
  );
}

function NumberInput({ value, onChange, step, min, max }: { value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number }) {
  const [text, setText] = useState(String(value));
  const [focused, setFocused] = useState(false);
  const shown = focused ? text : String(round2(value));
  return (
    <input
      type="number"
      inputMode="decimal"
      className="input w-full"
      value={shown}
      step={step}
      min={min}
      max={max}
      onFocus={() => {
        setText(String(round2(value)));
        setFocused(true);
      }}
      onBlur={() => setFocused(false)}
      onChange={(e) => {
        setText(e.target.value);
        const v = Number(e.target.value);
        if (e.target.value !== "" && isFinite(v)) {
          const clamped = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v));
          onChange(clamped);
        }
      }}
    />
  );
}
