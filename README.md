# OptionsLab

An education-first options simulator, made for MIS325.

Pick a real stock, choose a strategy (long call, covered call, spreads, iron condor and more), and see in plain English what you can make, what you can lose, and where you break even — before ever placing a trade.

## Features

- **Simulator** — live stock price and volatility (Yahoo Finance), interactive profit/loss chart with price and time sliders, breakevens, max profit/loss, estimated chance of profit, and a what-if table.
- **Risk check** — plain-English risk summary, risk level, and position sizing against your account size.
- **Practice option chain** — Black-Scholes prices and deltas around the current price; add legs with one click.
- **Learn** — short lessons on the fundamentals and a guide to each strategy, each linked to a live example.
- **Skill check** — 8-question quiz that sets your level and suggests lessons to review.
- **My Trades** — save, rename, annotate, reopen and delete simulated trades (stored in the browser).

## Tech

Next.js (App Router, TypeScript), Tailwind CSS, hosted on Vercel. Market data comes from Yahoo Finance's public endpoints through a server route (`app/api/quote`).

## Run locally

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

*For education only — not financial advice.*
