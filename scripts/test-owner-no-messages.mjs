// Offline test: the owner never gets anyone's messages. The Privacy Policy says "Our team can't see your chats or
// what you send the AI" and "People's messages stay private, even from us", so:
//   - the email about a message the AI's safety filter refused says who and why, never the words;
//   - no other email to the owner (alertOwner) is built from a chat prompt, message or reply.
// Run: node scripts/test-owner-no-messages.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const R = fileURLToPath(new URL("..", import.meta.url));
let failed = 0;
const assert = (c, m) => {
  if (!c) {
    console.error("FAIL", m);
    failed++;
  } else console.log("ok", m);
};

// What the owner would be sent: capture the email the alert sends through Resend.
const sent = [];
globalThis.fetch = async (url, init = {}) => {
  if (String(url).includes("api.resend.com")) {
    sent.push(JSON.parse(init.body));
    return new Response('{"id":"x"}', { status: 200 });
  }
  return new Response("{}");
};
const db = {
  prepare: (sql) => ({
    bind: () => db.prepare(sql),
    all: async () => (/role'\) = 'admin'/.test(sql) ? { results: [{ email: "owner@example.test" }] } : { results: [] }),
    first: async () => (/mail_days/.test(sql) ? { sent: 1 } : null),
    run: async () => ({}),
  }),
};
const { flagged, GeminiError } = await import(pathToFileURL(R + "functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/chatCompletion.js").href);
const secret = "my diary entry: I told nobody about the surprise party for Sam on Friday";
const jobs = [];
const context = { env: { RESEND_API_KEY: "test", DB: db }, waitUntil: (p) => jobs.push(p) };
const user = { id: "u42", full_name: "Test Person", email: "person@example.test" };
// flagged() only takes who and why: the message can't even be passed in any more.
flagged(context, new GeminiError("blocked: SAFETY", { status: 451 }), user, secret);
await Promise.all(jobs);
assert(sent.length === 1, "a refused message still emails the owner, so they can act on abuse");
const mail = sent[0] || {};
const all = JSON.stringify(mail);
assert(/Test Person/.test(all) && /u42/.test(all) && /blocked: SAFETY/.test(all), "the email says who sent it and the filter's reason");
assert(!/surprise party|diary|Sam on Friday/.test(all), "the email never contains what they wrote");
assert(/messages stay private/.test(mail.text || ""), "and it says why the words aren't there");

// Only safety refusals send it (a busy or broken AI doesn't).
sent.length = 0;
flagged(context, new GeminiError("Gemini returned 503", { status: 503, retryable: true }), user);
await Promise.all(jobs);
assert(sent.length === 0, "other failures don't email the owner");

// Every email to the owner, anywhere on the server: none is built from chat words.
// codeOnly: the code with the words inside quotes taken out, but what goes into a `${...}` kept, so
// "people's messages stay private" is fine and `${prompt}` is caught.
function codeOnly(s) {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '"' || c === "'") {
      for (i++; i < s.length && s[i] !== c; i++) if (s[i] === "\\") i++;
      out += '""';
    } else if (c === "`") {
      for (i++; i < s.length && s[i] !== "`"; i++) {
        if (s[i] === "\\") i++;
        else if (s[i] === "$" && s[i + 1] === "{") {
          let depth = 0, start = i + 2;
          for (i++; i < s.length; i++) {
            if (s[i] === "{") depth++;
            else if (s[i] === "}" && --depth === 0) break;
          }
          out += " " + codeOnly(s.slice(start, i)) + " ";
        }
      }
    } else out += c;
  }
  return out;
}
assert(/\bprompt\b/.test(codeOnly("lines: [`What: ${prompt.slice(-500)}`]")) && !/messages/.test(codeOnly('lines: ["people\'s messages stay private"]')), "the check sees chat words in code, not in the email's own wording");
const files = [];
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith(".js")) files.push(p);
  }
};
walk(path.join(R, "functions"));
walk(path.join(R, "cloudflare-lib"));
let calls = 0;
for (const f of files) {
  const src = fs.readFileSync(f, "utf8");
  for (let i = src.indexOf("alertOwner("); i !== -1; i = src.indexOf("alertOwner(", i + 1)) {
    if (/function\s+$/.test(src.slice(Math.max(0, i - 20), i))) continue; // the definition itself
    let depth = 0, j = i + "alertOwner".length;
    for (; j < src.length; j++) {
      if (src[j] === "(") depth++;
      else if (src[j] === ")" && --depth === 0) break;
    }
    const args = codeOnly(src.slice(i, j + 1));
    calls++;
    const bad = args.match(/\b(prompt|said|messages|history|reply|answer|question)\b/);
    assert(!bad, `${path.relative(R, f).replace(/\\/g, "/")}: an owner email doesn't use chat words${bad ? ` (uses "${bad[1]}")` : ""}`);
  }
}
assert(calls >= 8, `found the owner emails to check (${calls})`);

// The Privacy Policy still says it, so the two can't drift apart without this test noticing.
const legal = fs.readFileSync(path.join(R, "src/pages/Legal.jsx"), "utf8");
assert(/Our team doesn't read your chats or what you send the AI, and Monitor, our admin page, can't show them/.test(legal) && /People's messages stay private, even from us/.test(legal), "the Privacy Policy promises the team doesn't read messages and the admin tools can't show them");

if (failed) {
  console.log(`\n${failed} failed`);
  process.exit(1);
}
