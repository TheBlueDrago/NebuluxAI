// Shared chats (cloudflare-lib/shares.js): Code chats only open for Pro and up, and who opens a
// shared chat isn't recorded (the Privacy Policy says so).
// Run: node scripts/test-shares.mjs
import { DatabaseSync } from "node:sqlite";
import { createShare, viewShare, cleanMessages } from "../cloudflare-lib/shares.js";

const assert = (c, m) => {
  if (!c) {
    console.error("FAIL", m);
    process.exitCode = 1;
  } else console.log("ok", m);
};
const sq = new DatabaseSync(":memory:");
const db = {
  prepare(sqlText) {
    const st = sq.prepare(sqlText);
    let args = [];
    const api = { bind: (...a) => ((args = a), api), all: async () => ({ results: st.all(...args) }), first: async () => st.get(...args) || null, run: async () => st.run(...args) };
    return api;
  },
};
const owner = { id: "sharer", full_name: "Sam Smith" };
const msgs = [{ role: "user", content: "make a game" }, { role: "assistant", content: "here it is" }, { role: "system", content: "" }];

assert(cleanMessages(msgs).length === 2, "empty messages are dropped");
assert((await createShare(db, owner, { kind: "code", messages: [] })).error, "an empty chat can't be shared");
const { id: code } = await createShare(db, owner, { kind: "code", title: "Game", messages: msgs });
const { id: chat } = await createShare(db, owner, { kind: "chat", title: "Hi", messages: msgs });

let r = await viewShare(db, { id: "f1" }, "free", chat);
assert(r.share && r.share.messages.length === 2, "a normal chat opens for anyone signed in");
r = await viewShare(db, { id: "f1" }, "free", code);
assert(r.locked && !r.share && !r.messages, "a Code chat is locked for Free: no messages sent");
r = await viewShare(db, { id: "f1" }, "pro", code);
assert(r.share && !r.own && !("rewarded" in r), "upgrading opens it (no sharer reward since 2026-10-08)");
r = await viewShare(db, { id: "visitor-three" }, "pro", code);
assert(r.share, "someone already on Pro opens it");
const kept = sq.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((t) => t.name).filter((n) => !/^sqlite_/.test(n));
assert(kept.join() === "chat_shares" && !/visitor-three/.test(JSON.stringify(sq.prepare("SELECT * FROM chat_shares").all())), "who opened a shared chat isn't recorded anywhere");
r = await viewShare(db, { id: "sharer" }, "free", code);
assert(r.share && r.own, "the sharer can always open their own chat");
assert((await viewShare(db, { id: "f1" }, "pro", "nope")).missing, "a wrong link says it doesn't exist");

// The page (src/pages/SharedChat.jsx) only shows a share that has a list of messages; anything else
// says "Couldn't open this chat" instead of a blank page. Every opened share must have that list.
{
  const { readFileSync } = await import("node:fs");
  const page = readFileSync(new URL("../src/pages/SharedChat.jsx", import.meta.url), "utf8");
  assert(/!r\?\.data\?\.share \|\| !Array\.isArray\(r\.data\.share\.messages\)/.test(page) && /Couldn't open this chat/.test(page), "an empty or odd reply shows an error on the shared-chat page, not a blank page");
  const opened = await viewShare(db, { id: "sharer" }, "free", chat);
  assert(Array.isArray(opened.share.messages), "an opened share always has a list of messages");
}
