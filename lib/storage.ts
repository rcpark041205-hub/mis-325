"use client";

import type { Leg } from "./options";

// Saved trades and quiz results live in the browser's localStorage.

export interface SavedTrade {
  id: string;
  name: string;
  notes: string;
  symbol: string;
  spot: number;
  iv: number;
  dte: number;
  rate: number;
  strategy: string;
  legs: Leg[];
  createdAt: string;
  updatedAt: string;
}

export interface QuizResult {
  score: number;
  total: number;
  level: string;
  missedLessons: string[];
  takenAt: string;
}

const TRADES_KEY = "optionslab.trades.v1";
const QUIZ_KEY = "optionslab.quiz.v1";

function read<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  window.localStorage.setItem(key, JSON.stringify(value));
  window.dispatchEvent(new Event("optionslab-storage"));
}

export const listTrades = () => read<SavedTrade[]>(TRADES_KEY, []);
export const getTrade = (id: string) => listTrades().find((t) => t.id === id);

export function saveTrade(trade: Omit<SavedTrade, "id" | "createdAt" | "updatedAt"> & { id?: string }): SavedTrade {
  const trades = listTrades();
  const now = new Date().toISOString();
  const existing = trade.id ? trades.find((t) => t.id === trade.id) : undefined;
  const saved: SavedTrade = {
    ...trade,
    id: existing?.id ?? `trade-${Date.now().toString(36)}`,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  write(TRADES_KEY, existing ? trades.map((t) => (t.id === saved.id ? saved : t)) : [saved, ...trades]);
  return saved;
}

export function updateTrade(id: string, patch: Partial<Pick<SavedTrade, "name" | "notes">>) {
  write(
    TRADES_KEY,
    listTrades().map((t) => (t.id === id ? { ...t, ...patch, updatedAt: new Date().toISOString() } : t)),
  );
}

export const deleteTrade = (id: string) => write(TRADES_KEY, listTrades().filter((t) => t.id !== id));

export const getQuizResult = () => read<QuizResult | null>(QUIZ_KEY, null);
export const saveQuizResult = (r: QuizResult) => write(QUIZ_KEY, r);
