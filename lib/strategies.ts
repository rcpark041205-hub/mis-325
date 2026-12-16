import { Leg, LegKind, MarketInputs, Side, newId, roundStrike, theoreticalEntry } from "./options";

export type Outlook = "Bullish" | "Bearish" | "Neutral" | "Big move";
export type Level = "Beginner" | "Intermediate" | "Advanced";

interface LegTemplate {
  kind: LegKind;
  side: Side;
  /** Strike as a multiple of the stock price (1.05 = 5% above). */
  moneyness: number;
  qty: number;
}

export interface Strategy {
  slug: string;
  name: string;
  outlook: Outlook;
  level: Level;
  summary: string;
  howItWorks: string;
  whenToUse: string;
  maxProfit: string;
  maxLoss: string;
  watchOut: string;
  legs: LegTemplate[];
}

export const STRATEGIES: Strategy[] = [
  {
    slug: "long-call",
    name: "Long Call",
    outlook: "Bullish",
    level: "Beginner",
    summary: "Pay a premium for the right to buy the stock at the strike price.",
    howItWorks:
      "You buy one call contract (100 shares). If the stock rises above the strike plus the premium you paid, you make money. If it stays below the strike, the option expires worthless and you lose the premium.",
    whenToUse: "You expect the stock to rise meaningfully before expiration and want limited, known risk.",
    maxProfit: "Unlimited — the higher the stock goes, the more you make.",
    maxLoss: "The premium you paid. You can never lose more than that.",
    watchOut: "Time decay works against you every day. Being right about direction but too slow can still lose money.",
    legs: [{ kind: "call", side: "buy", moneyness: 1.0, qty: 1 }],
  },
  {
    slug: "long-put",
    name: "Long Put",
    outlook: "Bearish",
    level: "Beginner",
    summary: "Pay a premium for the right to sell the stock at the strike price.",
    howItWorks:
      "You buy one put contract. If the stock falls below the strike minus the premium you paid, you make money. If it stays above the strike, you lose the premium.",
    whenToUse: "You expect the stock to drop, or you want insurance on shares you already own.",
    maxProfit: "Large — up to the strike price minus the premium (if the stock went to $0).",
    maxLoss: "The premium you paid.",
    watchOut: "Like a long call, time decay costs you money while you wait.",
    legs: [{ kind: "put", side: "buy", moneyness: 1.0, qty: 1 }],
  },
  {
    slug: "covered-call",
    name: "Covered Call",
    outlook: "Neutral",
    level: "Beginner",
    summary: "Own 100 shares and sell a call above the price to earn extra income.",
    howItWorks:
      "You hold 100 shares and sell one call. You keep the premium no matter what. If the stock rises above the strike, your shares get called away at the strike, which caps your gain.",
    whenToUse: "You own the stock, expect it to drift sideways or slightly up, and want income.",
    maxProfit: "Limited — (strike − stock purchase price + premium) × 100.",
    maxLoss: "Large — the stock can still fall. The premium only cushions the loss a little.",
    watchOut: "You give up big upside. Most of the risk is still the stock itself.",
    legs: [
      { kind: "stock", side: "buy", moneyness: 1.0, qty: 100 },
      { kind: "call", side: "sell", moneyness: 1.05, qty: 1 },
    ],
  },
  {
    slug: "cash-secured-put",
    name: "Cash-Secured Put",
    outlook: "Bullish",
    level: "Beginner",
    summary: "Sell a put below the price and get paid to wait to buy the stock cheaper.",
    howItWorks:
      "You sell one put and set aside cash to buy 100 shares at the strike. If the stock stays above the strike you keep the premium. If it falls below, you buy the shares at the strike.",
    whenToUse: "You would be happy to own the stock at a lower price.",
    maxProfit: "Limited to the premium you collect.",
    maxLoss: "Large — (strike − premium) × 100 if the stock went to $0.",
    watchOut: "A sharp drop means you buy shares worth much less than you paid.",
    legs: [{ kind: "put", side: "sell", moneyness: 0.95, qty: 1 }],
  },
  {
    slug: "bull-call-spread",
    name: "Bull Call Spread",
    outlook: "Bullish",
    level: "Intermediate",
    summary: "Buy a call and sell a higher call to make a bullish bet cheaper.",
    howItWorks:
      "The call you sell pays for part of the call you buy. In exchange, your profit is capped at the higher strike.",
    whenToUse: "You expect a moderate rise, not a huge one, and want a lower cost than a long call.",
    maxProfit: "Limited — (difference between strikes − net cost) × 100.",
    maxLoss: "The net cost you paid.",
    watchOut: "Both risk and reward are capped, so check that the reward is worth the risk.",
    legs: [
      { kind: "call", side: "buy", moneyness: 1.0, qty: 1 },
      { kind: "call", side: "sell", moneyness: 1.1, qty: 1 },
    ],
  },
  {
    slug: "bear-put-spread",
    name: "Bear Put Spread",
    outlook: "Bearish",
    level: "Intermediate",
    summary: "Buy a put and sell a lower put to make a bearish bet cheaper.",
    howItWorks: "The put you sell lowers your cost, but caps your profit at the lower strike.",
    whenToUse: "You expect a moderate decline with defined risk.",
    maxProfit: "Limited — (difference between strikes − net cost) × 100.",
    maxLoss: "The net cost you paid.",
    watchOut: "If the stock falls far below the lower strike, you don't earn anything extra.",
    legs: [
      { kind: "put", side: "buy", moneyness: 1.0, qty: 1 },
      { kind: "put", side: "sell", moneyness: 0.9, qty: 1 },
    ],
  },
  {
    slug: "long-straddle",
    name: "Long Straddle",
    outlook: "Big move",
    level: "Intermediate",
    summary: "Buy a call and a put at the same strike to profit from a big move either way.",
    howItWorks:
      "You win if the stock moves far enough up or down to cover both premiums. You lose if it stays near the strike.",
    whenToUse: "Before an event like earnings when you expect a big move but don't know the direction.",
    maxProfit: "Unlimited on the upside; large on the downside.",
    maxLoss: "Both premiums combined, if the stock ends exactly at the strike.",
    watchOut: "Premiums are often expensive before big events, so the move needs to be larger than people expect.",
    legs: [
      { kind: "call", side: "buy", moneyness: 1.0, qty: 1 },
      { kind: "put", side: "buy", moneyness: 1.0, qty: 1 },
    ],
  },
  {
    slug: "iron-condor",
    name: "Iron Condor",
    outlook: "Neutral",
    level: "Advanced",
    summary: "Sell a put spread and a call spread to profit if the stock stays in a range.",
    howItWorks:
      "You collect premium from both sides. If the stock stays between the two short strikes until expiration, you keep all of it.",
    whenToUse: "You expect the stock to stay calm and range-bound.",
    maxProfit: "Limited to the net premium collected.",
    maxLoss: "Limited — (width of one spread − premium collected) × 100.",
    watchOut: "Losses are usually larger than gains, so a single big move can wipe out several wins.",
    legs: [
      { kind: "put", side: "buy", moneyness: 0.85, qty: 1 },
      { kind: "put", side: "sell", moneyness: 0.92, qty: 1 },
      { kind: "call", side: "sell", moneyness: 1.08, qty: 1 },
      { kind: "call", side: "buy", moneyness: 1.15, qty: 1 },
    ],
  },
];

export const getStrategy = (slug: string) => STRATEGIES.find((s) => s.slug === slug);

export function buildLegs(strategy: Strategy, m: MarketInputs): Leg[] {
  return strategy.legs.map((t) => {
    const strike = t.kind === "stock" ? 0 : roundStrike(m.spot * t.moneyness, m.spot);
    return { id: newId(), kind: t.kind, side: t.side, strike, qty: t.qty, entry: theoreticalEntry(t.kind, strike, m) };
  });
}

export interface Lesson {
  slug: string;
  title: string;
  minutes: number;
  body: string[];
  tryIt?: string; // strategy slug
}

export const LESSONS: Lesson[] = [
  {
    slug: "what-is-an-option",
    title: "What is an option?",
    minutes: 2,
    body: [
      "An option is a contract that gives you the right — but not the obligation — to buy or sell a stock at a set price (the strike) before a set date (the expiration).",
      "One contract almost always covers 100 shares. So an option quoted at $2.00 actually costs $200.",
      "The price you pay for an option is called the premium. The buyer pays it; the seller (also called the writer) collects it.",
    ],
    tryIt: "long-call",
  },
  {
    slug: "calls-and-puts",
    title: "Calls vs. puts",
    minutes: 2,
    body: [
      "A call gives you the right to BUY at the strike. Calls gain value when the stock goes up.",
      "A put gives you the right to SELL at the strike. Puts gain value when the stock goes down.",
      "Memory trick: you 'call' a stock up to you, and you 'put' it away from you.",
    ],
    tryIt: "long-put",
  },
  {
    slug: "breakeven",
    title: "Breakeven: where you stop losing",
    minutes: 2,
    body: [
      "Buying a call doesn't make money the moment the stock passes the strike — you have to make back the premium first.",
      "Long call breakeven = strike + premium. Long put breakeven = strike − premium.",
      "In the simulator, breakevens are drawn as dashed yellow lines on the chart.",
    ],
    tryIt: "long-call",
  },
  {
    slug: "buying-vs-selling",
    title: "Buying vs. selling options",
    minutes: 3,
    body: [
      "Buyers pay a premium, have limited risk, and need the stock to move.",
      "Sellers collect a premium, often win more frequently, but take on bigger — sometimes unlimited — risk.",
      "Selling an option without owning the stock or buying protection ('naked') is how beginners lose more than they planned. OptionsLab shows a red warning when risk is unlimited.",
    ],
    tryIt: "cash-secured-put",
  },
  {
    slug: "time-decay",
    title: "Time decay (theta)",
    minutes: 3,
    body: [
      "Options lose value as expiration approaches, even if the stock price doesn't change. This is called time decay, or theta.",
      "Theta hurts buyers and helps sellers. It speeds up in the last few weeks before expiration.",
      "In the simulator, move the 'Days from now' slider and watch the dashed line (today's value) collapse toward the solid line (value at expiration).",
    ],
    tryIt: "long-call",
  },
  {
    slug: "volatility",
    title: "Volatility: the price of uncertainty",
    minutes: 3,
    body: [
      "Implied volatility (IV) is how much the market expects the stock to move. Higher IV means more expensive options.",
      "IV often rises before earnings and drops right after — this 'IV crush' can make an option lose value even when the stock moves your way.",
      "Try raising and lowering IV in the simulator and watch premiums change.",
    ],
    tryIt: "long-straddle",
  },
  {
    slug: "delta",
    title: "Delta: how much the option moves",
    minutes: 2,
    body: [
      "Delta tells you roughly how much an option's price changes when the stock moves $1.",
      "A call with a delta of 0.50 gains about $0.50 per share ($50 per contract) when the stock rises $1.",
      "Delta is also a rough estimate of the chance the option finishes in the money.",
    ],
  },
  {
    slug: "risk-management",
    title: "Position sizing and risk management",
    minutes: 3,
    body: [
      "Decide how much you're willing to lose before you place a trade — and size the trade so max loss stays within that amount.",
      "A common rule for beginners: risk no more than 1–2% of your account on a single trade.",
      "Prefer defined-risk strategies (spreads) over unlimited-risk ones until you fully understand assignment and margin.",
      "OptionsLab's risk panel shows your maximum loss in dollars before you ever click 'Save'.",
    ],
    tryIt: "bull-call-spread",
  },
];
