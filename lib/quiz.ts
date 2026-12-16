export interface Question {
  q: string;
  choices: string[];
  answer: number;
  explain: string;
  lesson: string; // lesson slug to review
}

export const QUESTIONS: Question[] = [
  {
    q: "One standard option contract usually covers how many shares?",
    choices: ["1", "10", "100", "1,000"],
    answer: 2,
    explain: "One contract = 100 shares, so a $2.00 premium costs $200.",
    lesson: "what-is-an-option",
  },
  {
    q: "You think a stock will go UP. Which option would you buy?",
    choices: ["A call", "A put", "Either one", "Neither"],
    answer: 0,
    explain: "Calls gain value when the stock rises. Puts gain when it falls.",
    lesson: "calls-and-puts",
  },
  {
    q: "You buy a $50 call for a $2.00 premium. What is your breakeven at expiration?",
    choices: ["$48", "$50", "$52", "$54"],
    answer: 2,
    explain: "Long call breakeven = strike + premium = $50 + $2 = $52.",
    lesson: "breakeven",
  },
  {
    q: "What is the most you can lose when you BUY a put?",
    choices: ["Unlimited", "The premium you paid", "The strike price × 100", "Nothing"],
    answer: 1,
    explain: "When you buy an option, your maximum loss is the premium you paid.",
    lesson: "buying-vs-selling",
  },
  {
    q: "The stock price doesn't move for two weeks. What usually happens to an option you bought?",
    choices: ["It gains value", "It loses value", "It stays exactly the same", "It expires immediately"],
    answer: 1,
    explain: "Time decay (theta) slowly erodes the value of options you own.",
    lesson: "time-decay",
  },
  {
    q: "Which position has UNLIMITED potential loss?",
    choices: ["Buying a call", "A bull call spread", "Selling a call without owning the stock", "Buying a put"],
    answer: 2,
    explain: "A naked short call loses more and more the higher the stock goes — there's no cap.",
    lesson: "buying-vs-selling",
  },
  {
    q: "Right after earnings, implied volatility usually…",
    choices: ["Rises sharply", "Drops (IV crush)", "Has no relationship to earnings", "Goes to zero"],
    answer: 1,
    explain: "Uncertainty disappears once results are out, so IV — and option prices — often fall.",
    lesson: "volatility",
  },
  {
    q: "A call has a delta of 0.40. If the stock rises $1, the option price rises about…",
    choices: ["$0.04 per share", "$0.40 per share", "$1.00 per share", "$40 per share"],
    answer: 1,
    explain: "Delta ≈ change in option price per $1 move: $0.40 per share, or $40 per contract.",
    lesson: "delta",
  },
];

export function levelFor(score: number, total: number): "Beginner" | "Intermediate" | "Advanced" {
  const pct = score / total;
  if (pct >= 0.85) return "Advanced";
  if (pct >= 0.5) return "Intermediate";
  return "Beginner";
}
