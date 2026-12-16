import type { NextRequest } from "next/server";

// Looks up a stock's price, recent volatility and headlines from Yahoo Finance's public endpoints.
// Runs on the server so the browser doesn't hit cross-origin limits.

const HEADERS = {
  "User-Agent": "Mozilla/5.0 (OptionsLab educational app)",
  Accept: "application/json",
};

export interface QuoteResponse {
  symbol: string;
  name: string;
  price: number;
  previousClose: number | null;
  currency: string;
  exchange: string;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  /** Annualized volatility of the last ~30 trading days (decimal). */
  historicalVol: number | null;
  history: { t: number; c: number }[];
  news: { title: string; publisher: string; link: string; time: number }[];
}

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get("symbol") ?? "";
  const symbol = raw.trim().toUpperCase();
  if (!/^[A-Z0-9.\-^=]{1,12}$/.test(symbol)) {
    return Response.json({ error: "Enter a valid ticker symbol, like AAPL." }, { status: 400 });
  }

  try {
    const chartRes = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=6mo&interval=1d`,
      { headers: HEADERS, next: { revalidate: 300 } },
    );
    if (!chartRes.ok) {
      return Response.json(
        { error: chartRes.status === 404 ? `No stock found for "${symbol}".` : "Market data is unavailable right now." },
        { status: chartRes.status === 404 ? 404 : 502 },
      );
    }
    const chart = await chartRes.json();
    const result = chart?.chart?.result?.[0];
    const meta = result?.meta;
    if (!meta?.regularMarketPrice) {
      return Response.json({ error: `No stock found for "${symbol}".` }, { status: 404 });
    }

    const times: number[] = result.timestamp ?? [];
    const closes: (number | null)[] = result.indicators?.quote?.[0]?.close ?? [];
    const history = times
      .map((t, i) => ({ t: t * 1000, c: closes[i] }))
      .filter((p): p is { t: number; c: number } => typeof p.c === "number");

    const recent = history.slice(-31).map((p) => p.c);
    let historicalVol: number | null = null;
    if (recent.length > 10) {
      const rets = recent.slice(1).map((c, i) => Math.log(c / recent[i]));
      const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
      const variance = rets.reduce((a, b) => a + (b - mean) ** 2, 0) / (rets.length - 1);
      historicalVol = Math.sqrt(variance * 252);
    }

    let news: QuoteResponse["news"] = [];
    try {
      const newsRes = await fetch(
        `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(symbol)}&quotesCount=0&newsCount=6`,
        { headers: HEADERS, next: { revalidate: 900 } },
      );
      if (newsRes.ok) {
        const data = await newsRes.json();
        news = (data?.news ?? [])
          .filter((n: { title?: string; link?: string }) => n.title && n.link)
          .slice(0, 6)
          .map((n: { title: string; publisher?: string; link: string; providerPublishTime?: number }) => ({
            title: n.title,
            publisher: n.publisher ?? "",
            link: n.link,
            time: (n.providerPublishTime ?? 0) * 1000,
          }));
      }
    } catch {
      // Headlines are optional.
    }

    const body: QuoteResponse = {
      symbol: meta.symbol ?? symbol,
      name: meta.longName ?? meta.shortName ?? symbol,
      price: meta.regularMarketPrice,
      previousClose: history.length >= 2 ? history[history.length - 2].c : null,
      currency: meta.currency ?? "USD",
      exchange: meta.fullExchangeName ?? meta.exchangeName ?? "",
      fiftyTwoWeekHigh: meta.fiftyTwoWeekHigh ?? null,
      fiftyTwoWeekLow: meta.fiftyTwoWeekLow ?? null,
      historicalVol,
      history: history.slice(-90),
      news,
    };
    return Response.json(body);
  } catch (err) {
    console.error("quote lookup failed", symbol, err);
    return Response.json({ error: "Market data is unavailable right now." }, { status: 502 });
  }
}
