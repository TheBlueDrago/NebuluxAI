// The Website Designer dashboard's list of versions, and the size it shows. No "@/" imports, so
// scripts/test-site-dashboard.mjs can run it.

// How a page came to be, written on its message as `made` when it didn't come from asking the AI.
const MADE = {
  zip: "Uploaded from a ZIP",
  template: "Started from a template",
  published: "The published version",
  showcase: "Copied from the Showcase",
  code: "Built in Nebulux Code",
  draft: "Saved in your account",
  edit: "Edited in the visual editor",
  restore: "Restored an earlier version",
};

// What version number `i` of the chat is called. What the AI built has the words that asked for it; projects kept
// from before `made` existed (2026-12-25) are told apart by their note, and are never said to be the AI's work.
export function versionLabel(messages, i) {
  const m = messages[i], note = m.note || "";
  if (Object.prototype.hasOwnProperty.call(MADE, m.made)) return MADE[m.made];
  if (m.edited) return MADE.edit;
  if (m.restored || note.startsWith("Restored an earlier")) return MADE.restore;
  if (note.startsWith("Uploaded ")) return MADE.zip;
  for (let k = i - 1; k >= 0; k--) if (messages[k].role === "user") return `"${String(messages[k].content).slice(0, 80)}"`;
  return "The first version";
}

// "312 bytes", "4.2 KB", "118 KB", "2.3 MB": a small page never says 0 KB.
export function sizeText(bytes) {
  if (bytes < 1024) return `${bytes} byte${bytes === 1 ? "" : "s"}`;
  const kb = bytes / 1024;
  if (kb < 10) return `${kb.toFixed(1)} KB`;
  return kb < 1024 ? `${Math.round(kb)} KB` : `${(kb / 1024).toFixed(1)} MB`;
}
