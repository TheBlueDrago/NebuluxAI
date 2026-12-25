// The free week's tag above the chat: closing it with the X is for good, on every device (owner 2026-12-25: "once you
// log in and see the tag at the top saying you got a free week of pro, then someone x it, then it shouldnt appear
// again"). Run: node scripts/test-free-week-note.mjs
import { readFileSync } from "node:fs";
import { offerFor, OFFER_START } from "../cloudflare-lib/offers.js";
import { create, update, readOne } from "../cloudflare-lib/db.js";
import { DatabaseSync } from "node:sqlite";
import { shouldOfferTour } from "../src/lib/welcomeTour.js";
let failed = 0;
const assert = (c, m) => { if (!c) { console.error("FAIL", m); failed++; } else console.log("ok", m); };

const at = Date.parse(OFFER_START) + 5 * 86400000, me = { id: "u1", created_date: new Date(at).toISOString() };
assert(offerFor(me, at + 1000).closedNotes.length === 0, "a new account hasn't closed anything");
assert(offerFor({ ...me, closedNotes: ["free-week"] }, at + 1000).closedNotes.includes("free-week"), "a closed tag comes back from the account, whatever device asks");
assert(offerFor({ ...me, closedNotes: "free-week" }, at + 1000).closedNotes.length === 0 && offerFor({ ...me, closedNotes: [{}, 3, "free-week"] }, at + 1000).closedNotes.join() === "free-week", "anything odd in it is ignored");
assert(offerFor({ ...me, closedNotes: ["free-week"] }, at + 1000).trialActive, "closing the tag doesn't end the free week");

const sq = new DatabaseSync(":memory:");
const db = { prepare(sql) { const st = sq.prepare(sql); let args = []; const api = { bind: (...a) => ((args = a), api), all: async () => ({ results: st.all(...args) }), first: async () => st.get(...args) || null, run: async () => st.run(...args) }; return api; } };
sq.exec("CREATE TABLE rows (entity TEXT NOT NULL, id TEXT NOT NULL, created_by_id TEXT, created_date TEXT, updated_date TEXT, data TEXT, PRIMARY KEY (entity, id))");
const u = await create(db, "User", { system: true }, { email: "ann@example.com", full_name: "Ann", role: "user", status: "active" });
await update(db, "User", { id: u.id, role: "user" }, u.id, { closedNotes: ["free-week"], role: "admin", plan: "pro" });
const now = await readOne(db, "User", { id: u.id, role: "user" }, u.id);
assert(now.closedNotes && now.closedNotes[0] === "free-week" && now.full_name === "Ann", "the person's own account keeps it, next to the rest");
assert(now.role === "user" && now.plan !== "pro", "and nothing else can be changed that way");

const note = readFileSync(new URL("../src/components/chat/PlanNotice.jsx", import.meta.url), "utf8");
assert(/updateMe\(\{ closedNotes: list \}\)/.test(note) && /closed\.includes\(id\)\) return null/.test(note), "the X saves it with the account, and a closed tag isn't drawn");
assert(/planSource === "trial" \? "free-week" : "offer"/.test(note) && !/key: `bh-note-trial-ending/.test(note), "the first day's tag and the last day's are one tag: closing it once is enough");

const store = { getItem: () => null }, fresh = { id: "u1", created_date: new Date().toISOString() };
assert(shouldOfferTour(fresh, Date.now(), store) && !shouldOfferTour({ ...fresh, tourSeen: true }, Date.now(), store), "the welcome tour doesn't come back on another device either");
if (failed) { console.log(`\n${failed} failed`); process.exit(1); }
