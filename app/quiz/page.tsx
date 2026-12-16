"use client";

import Link from "next/link";
import { useState } from "react";
import { QUESTIONS, levelFor } from "@/lib/quiz";
import { LESSONS } from "@/lib/strategies";
import { saveQuizResult } from "@/lib/storage";

const NEXT_STEP: Record<string, { text: string; href: string; cta: string }> = {
  Beginner: { text: "Start with the fundamentals, then try a Long Call in the simulator.", href: "/learn", cta: "Go to lessons" },
  Intermediate: { text: "You know the basics. Practice defined-risk spreads and watch how time decay changes your P/L.", href: "/simulate?strategy=bull-call-spread", cta: "Simulate a Bull Call Spread" },
  Advanced: { text: "Nice work. Try multi-leg strategies like the Iron Condor and size them to your account.", href: "/simulate?strategy=iron-condor", cta: "Simulate an Iron Condor" },
};

export default function QuizPage() {
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const done = answers.length === QUESTIONS.length;

  const score = answers.filter((a, idx) => a === QUESTIONS[idx].answer).length;
  const level = levelFor(score, QUESTIONS.length);
  const missed = [...new Set(answers.flatMap((a, idx) => (a === QUESTIONS[idx].answer ? [] : [QUESTIONS[idx].lesson])))];

  const next = () => {
    if (picked === null) return;
    const all = [...answers, picked];
    setAnswers(all);
    setPicked(null);
    if (all.length === QUESTIONS.length) {
      const sc = all.filter((a, idx) => a === QUESTIONS[idx].answer).length;
      saveQuizResult({
        score: sc,
        total: QUESTIONS.length,
        level: levelFor(sc, QUESTIONS.length),
        missedLessons: [...new Set(all.flatMap((a, idx) => (a === QUESTIONS[idx].answer ? [] : [QUESTIONS[idx].lesson])))],
        takenAt: new Date().toISOString(),
      });
    } else {
      setI(i + 1);
    }
  };

  const restart = () => {
    setI(0);
    setPicked(null);
    setAnswers([]);
  };

  if (done) {
    const step = NEXT_STEP[level];
    return (
      <div className="mx-auto max-w-2xl px-4 py-10">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 text-center">
          <div className="text-sm text-slate-400">Your skill level</div>
          <div className="mt-1 text-4xl font-bold text-emerald-300">{level}</div>
          <div className="mt-1 text-slate-300">
            {score} of {QUESTIONS.length} correct
          </div>
          <p className="mt-4 text-slate-300">{step.text}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link href={step.href} className="btn-primary">
              {step.cta}
            </Link>
            <button onClick={restart} className="btn-ghost">
              Retake
            </button>
          </div>
        </div>
        {missed.length > 0 && (
          <div className="mt-6 rounded-2xl border border-slate-800 bg-slate-900/50 p-6">
            <h2 className="font-semibold text-slate-100">Lessons to review</h2>
            <ul className="mt-3 space-y-2">
              {missed.map((slug) => {
                const l = LESSONS.find((x) => x.slug === slug);
                return l ? (
                  <li key={slug}>
                    <Link href={`/learn#${slug}`} className="text-sky-300 hover:underline">
                      {l.title} →
                    </Link>
                  </li>
                ) : null;
              })}
            </ul>
          </div>
        )}
        <div className="mt-6 space-y-3">
          {QUESTIONS.map((q, idx) => {
            const ok = answers[idx] === q.answer;
            return (
              <div key={q.q} className="rounded-xl border border-slate-800 p-4 text-sm">
                <div className="font-medium text-slate-200">
                  {ok ? "✓" : "✗"} {q.q}
                </div>
                {!ok && <div className="mt-1 text-rose-300">Your answer: {q.choices[answers[idx]]}</div>}
                <div className="mt-1 text-slate-400">{q.explain}</div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const q = QUESTIONS[i];
  const answered = picked !== null;
  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-3xl font-bold text-slate-50">Skill check</h1>
      <p className="mt-2 text-slate-400">8 quick questions to find the right starting point. No sign-up needed.</p>
      <div className="mt-6 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
        <div className="h-full bg-emerald-500 transition-all" style={{ width: `${(i / QUESTIONS.length) * 100}%` }} />
      </div>
      <div className="mt-6 rounded-2xl border border-slate-800 bg-slate-900/50 p-6">
        <div className="text-xs text-slate-500">
          Question {i + 1} of {QUESTIONS.length}
        </div>
        <h2 className="mt-2 text-lg font-semibold text-slate-100">{q.q}</h2>
        <div className="mt-4 space-y-2">
          {q.choices.map((c, idx) => {
            const isRight = idx === q.answer;
            const isPicked = idx === picked;
            let style = "border-slate-700 hover:border-slate-500";
            if (answered && isRight) style = "border-emerald-500 bg-emerald-500/10";
            else if (answered && isPicked) style = "border-rose-500 bg-rose-500/10";
            return (
              <button
                key={c}
                disabled={answered}
                onClick={() => setPicked(idx)}
                className={`w-full rounded-lg border px-4 py-3 text-left text-slate-200 transition ${style}`}
              >
                {c}
              </button>
            );
          })}
        </div>
        {answered && (
          <div className="mt-4 rounded-lg bg-slate-800/60 p-3 text-sm text-slate-300">
            <b className={picked === q.answer ? "text-emerald-300" : "text-rose-300"}>{picked === q.answer ? "Correct. " : "Not quite. "}</b>
            {q.explain}
          </div>
        )}
        <div className="mt-5 flex justify-end">
          <button onClick={next} disabled={!answered} className="btn-primary">
            {i === QUESTIONS.length - 1 ? "See my level" : "Next question"}
          </button>
        </div>
      </div>
    </div>
  );
}
