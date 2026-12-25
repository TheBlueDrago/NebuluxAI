// The plan an account had the last time the server said so, kept on this device, so the sidebar and Settings
// show it straight away instead of "Free plan" for a moment (owner 2026-12-25). It's only for showing: what a
// plan allows always waits for the server. Removed when signing out (lib/signOut.js).
export const PLAN_KEY = "nx-plan";

export function rememberPlan(userId, plan, storage = globalThis.localStorage) {
  if (!userId || !plan) return;
  try {
    storage.setItem(PLAN_KEY, JSON.stringify({ id: userId, plan }));
  } catch {
    // Storage blocked: the plan shows once the server answers.
  }
}

// "" when it isn't known, or was another account's.
export function lastPlan(userId, storage = globalThis.localStorage) {
  try {
    const kept = JSON.parse(storage.getItem(PLAN_KEY) || "null");
    return userId && kept?.id === userId && typeof kept.plan === "string" ? kept.plan : "";
  } catch {
    return "";
  }
}
