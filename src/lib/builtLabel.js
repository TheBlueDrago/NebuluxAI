// What the chat in the Website and Game Designers says under a version of the page: "updated" only when there was
// one before it. `made` says how a version came to be when the AI didn't just write it (scripts/test-built-label.mjs).
const OPENED = ["template", "published", "showcase", "code", "draft", "remix"];
const isVersion = (m) => m.role === "ai" && m.made !== "starter" && !m.text && (m.built || /<[a-z!][\s\S]*>/i.test(m.content || ""));

export function builtLabel(messages, i, what) {
  const m = messages[i];
  if (m.made === "zip") return `${what} uploaded`;
  if (OPENED.includes(m.made)) return `${what} opened`;
  if (m.made === "restore") return `${what} put back`;
  if (messages.slice(0, i).some(isVersion)) return `${what} updated`;
  // The first one: made for what was asked, or (nothing asked yet) one that was opened.
  return messages.slice(0, i).some((x) => x.role === "user") ? `${what} made` : `${what} opened`;
}

// Under the small game a new project starts with.
export const STARTER_WORDS = "This is a small game to start from. Say what you want to make, and it becomes your game.";
