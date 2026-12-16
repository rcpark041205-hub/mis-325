// Core options math for OptionsLab.
// All prices are per share; option contracts cover 100 shares.

export type LegKind = "call" | "put" | "stock";
export type Side = "buy" | "sell";

export interface Leg {
  id: string;
  kind: LegKind;
  side: Side;
  /** Strike price (ignored for stock legs). */
  strike: number;
  /** Contracts for options, shares for stock. */
  qty: number;
  /** Price paid or received per share when the trade was opened. */
  entry: number;
  /** True when the user typed the premium; otherwise it follows the theoretical price. */
  manual?: boolean;
}

export interface MarketInputs {
  /** Current stock price. */
  spot: number;
  /** Implied volatility as a decimal (0.3 = 30%). */
  iv: number;
  /** Risk-free rate as a decimal. */
  rate: number;
  /** Calendar days until the options expire. */
  dte: number;
}

export const CONTRACT_SIZE = 100;

// ---------- Normal distribution ----------

/** Standard normal cumulative distribution (Abramowitz-Stegun 7.1.26 via erf). */
export function normCdf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-z * z);
  return 0.5 * (1 + sign * y);
}

export function normPdf(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

// ---------- Black-Scholes ----------

export interface Greeks {
  price: number;
  delta: number;
  gamma: number;
  /** Per calendar day. */
  theta: number;
  /** Per 1 percentage point of volatility. */
  vega: number;
}

export function blackScholes(
  kind: "call" | "put",
  S: number,
  K: number,
  tYears: number,
  r: number,
  sigma: number,
): Greeks {
  if (tYears <= 0 || sigma <= 0 || S <= 0 || K <= 0) {
    const intrinsic = kind === "call" ? Math.max(S - K, 0) : Math.max(K - S, 0);
    const delta = kind === "call" ? (S > K ? 1 : 0) : S < K ? -1 : 0;
    return { price: intrinsic, delta, gamma: 0, theta: 0, vega: 0 };
  }
  const sqrtT = Math.sqrt(tYears);
  const d1 = (Math.log(S / K) + (r + (sigma * sigma) / 2) * tYears) / (sigma * sqrtT);
  const d2 = d1 - sigma * sqrtT;
  const disc = Math.exp(-r * tYears);
  const pdf = normPdf(d1);
  const gamma = pdf / (S * sigma * sqrtT);
  const vega = (S * pdf * sqrtT) / 100;
  if (kind === "call") {
    const price = S * normCdf(d1) - K * disc * normCdf(d2);
    const theta = (-(S * pdf * sigma) / (2 * sqrtT) - r * K * disc * normCdf(d2)) / 365;
    return { price, delta: normCdf(d1), gamma, theta, vega };
  }
  const price = K * disc * normCdf(-d2) - S * normCdf(-d1);
  const theta = (-(S * pdf * sigma) / (2 * sqrtT) + r * K * disc * normCdf(-d2)) / 365;
  return { price, delta: normCdf(d1) - 1, gamma, theta, vega };
}

// ---------- Position values ----------

const sideSign = (s: Side) => (s === "buy" ? 1 : -1);
export const legMultiplier = (leg: Leg) => (leg.kind === "stock" ? leg.qty : leg.qty * CONTRACT_SIZE);

/** Fair value per share of a leg at a stock price and time remaining. */
export function legValue(leg: Leg, S: number, tYears: number, m: Pick<MarketInputs, "iv" | "rate">): number {
  if (leg.kind === "stock") return S;
  return blackScholes(leg.kind, S, leg.strike, tYears, m.rate, m.iv).price;
}

/** Total profit or loss in dollars at a stock price, with `daysLeft` days to expiration. */
export function positionPL(legs: Leg[], S: number, daysLeft: number, m: Pick<MarketInputs, "iv" | "rate">): number {
  const t = Math.max(daysLeft, 0) / 365;
  let total = 0;
  for (const leg of legs) {
    total += sideSign(leg.side) * (legValue(leg, S, t, m) - leg.entry) * legMultiplier(leg);
  }
  return total;
}

/** Net cost to open: positive = you pay (debit), negative = you collect (credit). */
export function netCost(legs: Leg[]): number {
  return legs.reduce((sum, leg) => sum + sideSign(leg.side) * leg.entry * legMultiplier(leg), 0);
}

export function positionGreeks(legs: Leg[], m: MarketInputs, S = m.spot, daysLeft = m.dte) {
  const t = Math.max(daysLeft, 0) / 365;
  const g = { delta: 0, gamma: 0, theta: 0, vega: 0 };
  for (const leg of legs) {
    const mult = sideSign(leg.side) * legMultiplier(leg);
    if (leg.kind === "stock") {
      g.delta += mult;
      continue;
    }
    const bs = blackScholes(leg.kind, S, leg.strike, t, m.rate, m.iv);
    g.delta += bs.delta * mult;
    g.gamma += bs.gamma * mult;
    g.theta += bs.theta * mult;
    g.vega += bs.vega * mult;
  }
  return g;
}

// ---------- Expiration analysis ----------

export interface Analysis {
  maxProfit: number; // Infinity when unlimited
  maxLoss: number; // positive number; Infinity when unlimited
  breakevens: number[];
  /** Estimated chance that the trade makes money at expiration (0-1). */
  probProfit: number;
  netCost: number;
}

/** P/L at expiration is piecewise linear with kinks at the strikes, so it can be analysed exactly. */
export function analyze(legs: Leg[], m: MarketInputs): Analysis {
  const atExp = (S: number) => positionPL(legs, S, 0, m);
  const strikes = [...new Set(legs.filter((l) => l.kind !== "stock").map((l) => l.strike))].sort((a, b) => a - b);
  const points = [0, ...strikes.filter((k) => k > 0)];
  const top = Math.max(m.spot, ...strikes, 1) * 4;
  points.push(top);

  // Slope beyond the highest strike: calls and stock add, puts are flat.
  let upperSlope = 0;
  for (const leg of legs) {
    if (leg.kind === "call" || leg.kind === "stock") upperSlope += sideSign(leg.side) * legMultiplier(leg);
  }

  const values = points.map(atExp);
  let maxProfit = Math.max(...values);
  let minPL = Math.min(...values);
  const eps = 1e-9;
  if (upperSlope > eps) maxProfit = Infinity;
  if (upperSlope < -eps) minPL = -Infinity;

  // Breakevens: zero crossings on each linear segment, plus beyond the last point.
  const breakevens: number[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [x1, x2, y1, y2] = [points[i], points[i + 1], values[i], values[i + 1]];
    if (Math.abs(y1) < 1e-6 && i > 0) breakevens.push(x1);
    else if ((y1 < 0 && y2 > 0) || (y1 > 0 && y2 < 0)) breakevens.push(x1 + ((0 - y1) * (x2 - x1)) / (y2 - y1));
  }
  const yLast = values[values.length - 1];
  if (upperSlope !== 0 && Math.sign(yLast) !== Math.sign(upperSlope) && Math.abs(yLast) > 1e-6) {
    breakevens.push(top - yLast / upperSlope);
  }
  const uniq = breakevens
    .filter((b) => b > 0)
    .sort((a, b) => a - b)
    .filter((b, i, arr) => i === 0 || Math.abs(b - arr[i - 1]) > 0.005);

  return {
    maxProfit,
    maxLoss: minPL === -Infinity ? Infinity : Math.max(-minPL, 0),
    breakevens: uniq,
    probProfit: probabilityOfProfit(legs, m, uniq),
    netCost: netCost(legs),
  };
}

/** Lognormal chance the stock ends at a price where the trade is profitable. */
export function probabilityOfProfit(legs: Leg[], m: MarketInputs, breakevens: number[]): number {
  const T = m.dte / 365;
  if (T <= 0 || m.iv <= 0) return positionPL(legs, m.spot, 0, m) > 0 ? 1 : 0;
  const cdf = (x: number) => {
    if (x <= 0) return 0;
    if (!isFinite(x)) return 1;
    return normCdf((Math.log(x / m.spot) - (m.rate - (m.iv * m.iv) / 2) * T) / (m.iv * Math.sqrt(T)));
  };
  const edges = [0, ...breakevens, Infinity];
  let p = 0;
  for (let i = 0; i < edges.length - 1; i++) {
    const lo = edges[i];
    const hi = edges[i + 1];
    const mid = isFinite(hi) ? (lo + hi) / 2 : Math.max(lo, m.spot) * 1.5 + 1;
    if (positionPL(legs, mid, 0, m) > 0) p += cdf(hi) - cdf(lo);
  }
  return Math.min(Math.max(p, 0), 1);
}

// ---------- Helpers ----------

/** Typical strike spacing for a stock price. */
export function strikeStep(spot: number): number {
  if (spot < 25) return 0.5;
  if (spot < 50) return 1;
  if (spot < 100) return 2.5;
  if (spot < 250) return 5;
  if (spot < 1000) return 10;
  return 25;
}

export function roundStrike(x: number, spot: number): number {
  const step = strikeStep(spot);
  return Math.max(step, Math.round(x / step) * step);
}

let idCounter = 0;
export const newId = () => `leg-${Date.now().toString(36)}-${(idCounter++).toString(36)}`;

/** Theoretical premium for a leg using current market inputs. */
export function theoreticalEntry(kind: LegKind, strike: number, m: MarketInputs): number {
  if (kind === "stock") return m.spot;
  return Math.max(0.01, round2(blackScholes(kind, m.spot, strike, m.dte / 365, m.rate, m.iv).price));
}

export const round2 = (x: number) => Math.round(x * 100) / 100;

export function fmtMoney(x: number, opts: { sign?: boolean } = {}): string {
  if (x === Infinity) return "Unlimited";
  if (x === -Infinity) return "-Unlimited";
  const abs = Math.abs(x);
  const s = abs.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: abs >= 1000 ? 0 : 2 });
  if (x < 0) return `-${s}`;
  return opts.sign && x > 0 ? `+${s}` : s;
}

export const fmtPrice = (x: number) =>
  x.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
