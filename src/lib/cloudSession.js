// Waiting for a Nebulux Code cloud session (components/CodePage.jsx). The session runs on our servers
// (workers/nebulux-cloud-jobs), so its answer comes even if this device goes offline or the tab closes.
// `call` asks our server about the session: { action: "get", id } -> { status, content?, error?, credits? }.

// A session never runs longer than this, so waiting any longer means it was lost.
export const GIVE_UP_MS = 20 * 60 * 1000;
// Our server saying no this many times in a row (signed out, cloud sessions down) won't get better by asking again.
export const REFUSALS = 6;

export async function waitForJob(call, id, { signal, every = 2500, now = Date.now, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const from = now();
  let refused = 0;
  for (;;) {
    if (signal?.aborted) throw Object.assign(new Error("stopped"), { name: "AbortError" });
    try {
      const j = await call({ action: "get", id });
      refused = 0;
      if (j.status === "done" || j.status === "error" || j.status === "missing") return j;
      if (now() - from > GIVE_UP_MS) return { status: "missing" };
    } catch (e) {
      // Offline or a blip (no answer at all): the session keeps running on the server, so just ask again.
      if (e?.response && ++refused >= REFUSALS) return { status: "missing" };
    }
    await sleep(every);
  }
}

// The cloud part itself failed, not the AI: the session was lost, or it never got through to the AI. Then Code
// asks the AI directly instead of showing an error (owner 2026-12-25: every message came back as "Something went
// wrong."). An answer from the AI's own server (out of credits, too busy, not allowed) is shown as it is.
const NOT_THE_AI = /^(|Something went wrong\.?|The cloud session couldn't reach the AI\.?|This cloud session ran out of time\..*|Cloud session failed\.?|Cloud sessions aren't set up yet\.?|Missing job id\.?|Forbidden|Bad request)$/i;
export const cloudBroke = (j) => !!j && j.status !== "done" && !j.credits && NOT_THE_AI.test(typeof j.error === "string" ? j.error.trim() : "");
export const LOST_NOTE = "The cloud session lost this reply. Please send your message again.";
