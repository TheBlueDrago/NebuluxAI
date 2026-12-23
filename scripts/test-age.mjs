// The age check matches the Terms and Privacy Policy: Nebulux AI is for ages 13 and up (COPPA). The age
// itself is worked out here (cloudflare-lib/agegate.js); what happens to an under-13 account (it's deleted,
// owner + Vidish 2026-12-23) is checked in scripts/test-child.mjs. Run: node scripts/test-age.mjs
import fs from "node:fs";
import { MIN_AGE, ageOf, ageStatus, setBirth } from "../cloudflare-lib/agegate.js";

let fails = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "FAIL ") + m); if (!c) fails++; };

// the Terms and the Privacy Policy say the same age as the code
const legal = fs.readFileSync(new URL("../src/pages/Legal.jsx", import.meta.url), "utf8").replace(/\s+/g, " ");
const terms = /must be at least (\d+) years old/.exec(legal), priv = /don't knowingly collect information from children under (\d+)/.exec(legal);
ok(MIN_AGE === 13, `the minimum age is 13 (it is ${MIN_AGE})`);
ok(terms && Number(terms[1]) === MIN_AGE, `the Terms say "at least ${terms && terms[1]} years old", the same as the code`);
ok(priv && Number(priv[1]) === MIN_AGE, `the Privacy Policy says "we don't knowingly collect information from children under ${priv && priv[1]}", the same as the code`);

// birthdays counted from today
const d = (years, days = 0) => {
  const n = new Date(), t = new Date(Date.UTC(n.getUTCFullYear() - years, n.getUTCMonth(), n.getUTCDate() + days));
  return t.toISOString().slice(0, 10);
};
let exact13 = d(13); if (ageOf(exact13) !== 13) exact13 = d(13, -1); // 29 February
ok(ageOf(d(30)) === 30 && ageOf(d(13, 1)) === 12 && ageOf(exact13) === 13, "ages are counted right (a day before the 13th birthday is still 12)");

// a pretend database
const rows = new Map();
const db = { prepare(sql) { let args = []; return {
  bind(...a) { args = a; return this; },
  async first() { const r = rows.get(args[0]); if (/SELECT birth/.test(sql)) return r ? { birth: r } : null; if (/SELECT 1/.test(sql)) return r ? { 1: 1 } : null; return null; },
  async run() { if (/INSERT/.test(sql)) rows.set(args[0], args[1]); return {}; },
}; } };

const cases = [["u8", d(8), true], ["u10", d(10), true], ["u12", d(13, 1), true], ["u13", exact13, false], ["u17", d(17), false], ["u40", d(40), false]];
for (const [uid, birth, blocked] of cases) {
  const s = await setBirth(db, uid, birth);
  ok(s.ok && s.blocked === blocked, `age ${ageOf(birth)}: ${blocked ? "locked out" : "can use Nebulux AI"} after giving the birthday`);
  const st = await ageStatus(db, uid);
  ok(!st.needBirth && st.blocked === blocked, `age ${ageOf(birth)}: still ${blocked ? "locked out" : "allowed"} the next time`);
}
ok((await setBirth(db, "u12", d(30))).error === "Your birthday is already set.", "the birthday can't be changed afterwards (a 12-year-old can't make themselves older)");
ok((await ageStatus(db, "new")).needBirth === true, "a new account is asked for its birthday first");

console.log(fails ? `${fails} failed` : "all passed");
process.exit(fails ? 1 : 0);
