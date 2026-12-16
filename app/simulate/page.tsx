import { Suspense } from "react";
import Simulator from "@/components/Simulator";

export const metadata = { title: "Simulator — OptionsLab" };

export default function SimulatePage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-400">Loading simulator…</div>}>
      <Simulator />
    </Suspense>
  );
}
