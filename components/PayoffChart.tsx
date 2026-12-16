"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Leg, MarketInputs, fmtMoney, fmtPrice, positionPL } from "@/lib/options";

interface Props {
  legs: Leg[];
  market: MarketInputs;
  /** Days left until expiration for the dashed "scenario date" line. */
  daysLeft: number;
  targetPrice: number;
  onTargetChange: (price: number) => void;
  breakevens: number[];
  /** Half-width of the price axis as a fraction of the stock price. */
  range: number;
}

function niceTicks(min: number, max: number, count = 6): number[] {
  const span = max - min;
  if (span <= 0) return [min];
  const raw = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count) ?? raw;
  const ticks: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) ticks.push(Number(v.toFixed(6)));
  return ticks;
}

const compactMoney = (v: number) => {
  const a = Math.abs(v);
  const s = a >= 1000 ? `$${(a / 1000).toFixed(a >= 10000 ? 0 : 1)}k` : `$${a.toFixed(0)}`;
  return v < 0 ? `-${s}` : s;
};

export default function PayoffChart({ legs, market, daysLeft, targetPrice, onTargetChange, breakevens, range }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [hoverX, setHoverX] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const clipId = useId().replace(/:/g, "");
  const height = 340;
  const pad = { l: 64, r: 16, t: 16, b: 36 };

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(320, entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { lo, hi, expPts, nowPts, yMin, yMax } = useMemo(() => {
    const lo = Math.max(0.01, market.spot * (1 - range));
    const hi = market.spot * (1 + range);
    const n = 200;
    const expPts: [number, number][] = [];
    const nowPts: [number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const s = lo + ((hi - lo) * i) / n;
      expPts.push([s, positionPL(legs, s, 0, market)]);
      if (daysLeft > 0) nowPts.push([s, positionPL(legs, s, daysLeft, market)]);
    }
    const ys = [...expPts, ...nowPts].map((p) => p[1]);
    let yMin = Math.min(0, ...ys);
    let yMax = Math.max(0, ...ys);
    if (yMax - yMin < 1) {
      yMin -= 50;
      yMax += 50;
    }
    const padY = (yMax - yMin) * 0.08;
    return { lo, hi, expPts, nowPts, yMin: yMin - padY, yMax: yMax + padY };
  }, [legs, market, daysLeft, range]);

  const iw = width - pad.l - pad.r;
  const ih = height - pad.t - pad.b;
  const x = (s: number) => pad.l + ((s - lo) / (hi - lo)) * iw;
  const y = (v: number) => pad.t + ((yMax - v) / (yMax - yMin)) * ih;
  const xToPrice = (px: number) => lo + ((Math.min(Math.max(px, pad.l), pad.l + iw) - pad.l) / iw) * (hi - lo);
  const y0 = y(0);

  const line = (pts: [number, number][]) => pts.map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join("");
  const expPath = line(expPts);
  const areaPath = `${expPath}L${x(hi).toFixed(1)},${y0}L${x(lo).toFixed(1)},${y0}Z`;

  const xTicks = niceTicks(lo, hi, Math.max(3, Math.floor(iw / 90)));
  const yTicks = niceTicks(yMin, yMax, 6);

  const pointerPrice = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return xToPrice(((e.clientX - rect.left) / rect.width) * width);
  };

  const hoverPrice = hoverX !== null ? xToPrice(hoverX) : null;
  const tgtInRange = targetPrice >= lo && targetPrice <= hi;

  return (
    <div ref={wrapRef} className="relative w-full select-none">
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="block touch-none"
        role="img"
        aria-label="Profit and loss chart. Drag to choose a target stock price."
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          setHoverX(((e.clientX - rect.left) / rect.width) * width);
          if (dragging) onTargetChange(pointerPrice(e));
        }}
        onPointerLeave={() => {
          setHoverX(null);
          setDragging(false);
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
          onTargetChange(pointerPrice(e));
        }}
        onPointerUp={() => setDragging(false)}
      >
        <defs>
          <clipPath id={`${clipId}-up`}>
            <rect x={pad.l} y={pad.t} width={iw} height={Math.max(0, y0 - pad.t)} />
          </clipPath>
          <clipPath id={`${clipId}-down`}>
            <rect x={pad.l} y={y0} width={iw} height={Math.max(0, pad.t + ih - y0)} />
          </clipPath>
        </defs>

        {/* grid */}
        {yTicks.map((v) => (
          <g key={`y${v}`}>
            <line x1={pad.l} x2={pad.l + iw} y1={y(v)} y2={y(v)} className="stroke-slate-800" />
            <text x={pad.l - 8} y={y(v)} dy="0.32em" textAnchor="end" className="fill-slate-400 text-[11px]">
              {compactMoney(v)}
            </text>
          </g>
        ))}
        {xTicks.map((v) => (
          <text key={`x${v}`} x={x(v)} y={height - 12} textAnchor="middle" className="fill-slate-400 text-[11px]">
            ${v % 1 === 0 ? v.toFixed(0) : v.toFixed(2)}
          </text>
        ))}

        {/* profit / loss areas */}
        <path d={areaPath} clipPath={`url(#${clipId}-up)`} className="fill-emerald-500/20" />
        <path d={areaPath} clipPath={`url(#${clipId}-down)`} className="fill-rose-500/20" />
        <line x1={pad.l} x2={pad.l + iw} y1={y0} y2={y0} className="stroke-slate-500" />

        {/* breakevens */}
        {breakevens
          .filter((b) => b >= lo && b <= hi)
          .map((b) => (
            <g key={`be${b}`}>
              <line x1={x(b)} x2={x(b)} y1={pad.t} y2={pad.t + ih} strokeDasharray="4 4" className="stroke-amber-400/70" />
              <text x={x(b) + 4} y={pad.t + 12} className="fill-amber-300 text-[10px]">
                BE {fmtPrice(b)}
              </text>
            </g>
          ))}

        {/* current price */}
        <line x1={x(market.spot)} x2={x(market.spot)} y1={pad.t} y2={pad.t + ih} className="stroke-sky-400/60" />
        <text x={x(market.spot) + 4} y={pad.t + ih - 6} className="fill-sky-300 text-[10px]">
          Now {fmtPrice(market.spot)}
        </text>

        {/* curves */}
        {nowPts.length > 0 && (
          <path d={line(nowPts)} fill="none" strokeWidth={2} strokeDasharray="6 4" className="stroke-violet-400" />
        )}
        <path d={expPath} fill="none" strokeWidth={2.5} className="stroke-slate-100" />

        {/* target price */}
        {tgtInRange && (
          <g>
            <line x1={x(targetPrice)} x2={x(targetPrice)} y1={pad.t} y2={pad.t + ih} strokeWidth={2} className="stroke-fuchsia-400" />
            <circle cx={x(targetPrice)} cy={y(positionPL(legs, targetPrice, daysLeft, market))} r={5} className="fill-fuchsia-400" />
          </g>
        )}

        {/* hover */}
        {hoverPrice !== null && (
          <line x1={x(hoverPrice)} x2={x(hoverPrice)} y1={pad.t} y2={pad.t + ih} className="stroke-slate-400/40" />
        )}
      </svg>

      {hoverPrice !== null && (
        <div
          className="pointer-events-none absolute top-2 rounded-md border border-slate-700 bg-slate-900/95 px-3 py-2 text-xs shadow-lg"
          style={{ left: Math.min(Math.max(x(hoverPrice) + 12, 0), width - 190) }}
        >
          <div className="font-semibold text-slate-100">Stock at {fmtPrice(hoverPrice)}</div>
          <div className="text-slate-300">
            At expiration:{" "}
            <PL v={positionPL(legs, hoverPrice, 0, market)} />
          </div>
          {daysLeft > 0 && (
            <div className="text-slate-300">
              {daysLeft} days left: <PL v={positionPL(legs, hoverPrice, daysLeft, market)} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function PL({ v }: { v: number }) {
  return <span className={v >= 0 ? "text-emerald-400" : "text-rose-400"}>{fmtMoney(v, { sign: true })}</span>;
}
