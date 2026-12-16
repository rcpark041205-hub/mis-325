"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { analyze, fmtMoney, fmtPrice } from "@/lib/options";
import { getStrategy } from "@/lib/strategies";
import { SavedTrade, deleteTrade, listTrades, updateTrade } from "@/lib/storage";

function subscribe(cb: () => void) {
  window.addEventListener("optionslab-storage", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("optionslab-storage", cb);
    window.removeEventListener("storage", cb);
  };
}

const snapshot = () => window.localStorage.getItem("optionslab.trades.v1") ?? "[]";

export default function TradesPage() {
  const raw = useSyncExternalStore(subscribe, snapshot, () => null);
  const trades: SavedTrade[] | null = raw === null ? null : listTrades();

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold text-slate-50">My trades</h1>
          <p className="mt-1 text-slate-400">Simulated trades you saved. They&apos;re stored in this browser.</p>
        </div>
        <Link href="/simulate" className="btn-primary">
          + New simulation
        </Link>
      </div>

      {trades === null ? (
        <p className="mt-8 text-slate-400">Loading…</p>
      ) : trades.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-slate-700 p-10 text-center text-slate-400">
          No saved trades yet. Build one in the{" "}
          <Link href="/simulate" className="text-sky-300 hover:underline">
            simulator
          </Link>{" "}
          and click <b>Save trade</b>.
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {trades.map((t) => (
            <TradeCard key={t.id} trade={t} />
          ))}
        </div>
      )}
    </div>
  );
}

function TradeCard({ trade }: { trade: SavedTrade }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(trade.name);
  const [notes, setNotes] = useState(trade.notes);
  const a = analyze(trade.legs, { spot: trade.spot, iv: trade.iv, rate: trade.rate, dte: trade.dte });
  const strat = getStrategy(trade.strategy);

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          {editing ? (
            <input className="input w-full max-w-sm" value={name} onChange={(e) => setName(e.target.value)} aria-label="Trade name" />
          ) : (
            <h2 className="text-lg font-semibold text-slate-100">{trade.name}</h2>
          )}
          <div className="mt-1 text-xs text-slate-500">
            {trade.symbol} at {fmtPrice(trade.spot)} · {strat?.name ?? "Custom strategy"} · {trade.dte} days · IV {(trade.iv * 100).toFixed(0)}% · saved{" "}
            {new Date(trade.updatedAt).toLocaleString()}
          </div>
        </div>
        <div className="flex gap-2">
          <Link href={`/simulate?trade=${trade.id}`} className="btn-ghost">
            Open
          </Link>
          {editing ? (
            <button
              className="btn-primary"
              onClick={() => {
                updateTrade(trade.id, { name: name.trim() || trade.name, notes });
                setEditing(false);
              }}
            >
              Save
            </button>
          ) : (
            <button className="btn-ghost" onClick={() => setEditing(true)}>
              Edit
            </button>
          )}
          <button
            className="btn-ghost hover:border-rose-500 hover:text-rose-300"
            onClick={() => {
              if (confirm(`Delete "${trade.name}"?`)) deleteTrade(trade.id);
            }}
          >
            Delete
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Mini label={a.netCost >= 0 ? "Cost" : "Credit"} value={fmtMoney(Math.abs(a.netCost))} />
        <Mini label="Max profit" value={fmtMoney(a.maxProfit)} className="text-emerald-300" />
        <Mini label="Max loss" value={isFinite(a.maxLoss) ? fmtMoney(-a.maxLoss) : "Unlimited"} className="text-rose-300" />
        <Mini label="Breakeven" value={a.breakevens.map(fmtPrice).join(" / ") || "—"} />
      </div>

      <div className="mt-3 text-xs text-slate-400">
        {trade.legs
          .map((l) =>
            l.kind === "stock"
              ? `${l.side === "buy" ? "Buy" : "Sell"} ${l.qty} shares @ ${fmtPrice(l.entry)}`
              : `${l.side === "buy" ? "Buy" : "Sell"} ${l.qty} ${fmtPrice(l.strike)} ${l.kind} @ ${fmtPrice(l.entry)}`,
          )
          .join(" · ")}
      </div>

      {editing ? (
        <textarea className="input mt-3 min-h-20 w-full" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" />
      ) : (
        trade.notes && <p className="mt-3 rounded-lg bg-slate-800/50 p-3 text-sm text-slate-300">{trade.notes}</p>
      )}
    </div>
  );
}

function Mini({ label, value, className = "text-slate-100" }: { label: string; value: string; className?: string }) {
  return (
    <div className="rounded-lg border border-slate-800 p-2">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`truncate font-semibold ${className}`}>{value}</div>
    </div>
  );
}
