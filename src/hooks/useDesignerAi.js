import { useState } from "react";
import { bestAi } from "@/lib/plans";

// Which AI a designer uses: the strongest one the plan includes, until you pick one yourself. The plan arrives a
// moment after the page opens, so this follows it: choosing once at the start left Pro accounts on the basic AI
// whenever the page was refreshed (2026-12-25).
export function useDesignerAi(plan) {
  const [picked, setPicked] = useState(null);
  return [picked || bestAi(plan), setPicked];
}
