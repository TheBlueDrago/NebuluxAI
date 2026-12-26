// The Website Designer's dashboard (owner 2026-12-25): an uploaded ZIP isn't "Built by the AI", a small page isn't
// "0 KB", a name typed in capitals is still the owner's own website, and its AI, Variables and Sign in say what's
// wrong in words that fit. Also the plan the sidebar shows before the server has answered.
import { versionLabel, sizeText } from "../src/lib/siteVersions.js";
import { siteAddress, typingAddress, isPlaceholderName } from "../src/lib/siteNaming.js";
import { trimForStorage } from "../src/lib/buildHistory.js";
import { rememberPlan, lastPlan, PLAN_KEY } from "../src/lib/planMemory.js";
import { siteOwner, badName } from "../cloudflare-lib/published.js";
import { readFileSync } from "node:fs";

let bad = 0;
const assert = (c, m) => { if (!c) { bad++; process.exitCode = 1; } console.log((c ? "ok   " : "FAIL ") + m); };
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// Versions
const page = "<!doctype html><html><body>Hi</body></html>";
const isHtml = (m) => m.role === "ai" && !m.text && /<html/i.test(m.content || "");
const L = (messages, i = messages.length - 1) => versionLabel(messages, i);
assert(L([{ role: "ai", content: page, made: "zip" }]) === "Uploaded from a ZIP", "a ZIP opened from New website is an upload");
assert(L([{ role: "user", content: "make a bakery" }, { role: "ai", content: page }, { role: "ai", content: page, note: "Uploaded x.zip.", made: "zip" }]) === "Uploaded from a ZIP", "so is one added in the chat, even after asking the AI for something else");
assert(L([{ role: "ai", content: page, note: "Uploaded old.zip. You can keep changing it with the AI." }]) === "Uploaded from a ZIP", "and one from before uploads were marked, by its note");
assert(L([{ role: "ai", content: page }]) === "The first version", "a page nobody asked the AI for is never said to be built by the AI");
assert(L([{ role: "user", content: "make a bakery" }, { role: "ai", content: page }]) === '"make a bakery"', "what the AI built has the words that asked for it");
assert(L([{ role: "ai", content: page, made: "zip" }, { role: "user", content: "add a menu" }, { role: "ai", content: page }]) === '"add a menu"', "an AI change on top of an upload too");
assert(L([{ role: "ai", content: page, made: "template" }]) === "Started from a template" && L([{ role: "ai", content: page, made: "published" }]) === "The published version" && L([{ role: "ai", content: page, made: "code" }]) === "Built in Nebulux Code" && L([{ role: "ai", content: page, made: "showcase" }]) === "Copied from the Showcase" && L([{ role: "ai", content: page, made: "draft" }]) === "Saved in your account", "templates, published sites, Code, the Showcase and saved drafts say so");
assert(L([{ role: "ai", content: page, edited: true }]) === "Edited in the visual editor" && L([{ role: "ai", content: page, restored: true }]) === "Restored an earlier version" && L([{ role: "ai", content: page, note: "Restored an earlier version." }]) === "Restored an earlier version", "marks from before still work");
assert(L([{ role: "ai", content: page, made: "constructor" }]) === "The first version", "an unknown mark is ignored");
assert(L([{ role: "user", content: "x".repeat(300) }, { role: "ai", content: page }]).length === 82, "long requests are cut");

// The marks last: only the newest page keeps its code on the device, older ones keep where they came from.
const kept = trimForStorage([{ role: "ai", content: page, note: "Uploaded a.zip.", made: "zip" }, { role: "user", content: "blue" }, { role: "ai", content: page }], isHtml);
assert(kept[0].built && kept[0].content === "" && kept[0].made === "zip" && !("made" in kept[2]) && kept[2].content === page, "an older upload is still an upload after a reload");
const wd = read("src/components/WebsiteDesigner.jsx"), dd = read("src/pages/chat/DesignerDashboard.jsx");
assert(/\{ \.\.\.m, content: html, built: undefined \}/.test(wd), "putting older versions back keeps their marks");
assert(/made: "zip" \}\)/.test(wd) && /site\.html, "zip"\)/.test(dd), "both ways to upload a ZIP mark it");
assert(!/Built by the AI/.test(wd + read("src/components/designer/SiteDashboard.jsx") + read("src/lib/siteVersions.js")), "nothing says Built by the AI on its own");

// Sizes
for (const [n, t] of [[0, "0 bytes"], [1, "1 byte"], [312, "312 bytes"], [1023, "1023 bytes"], [1024, "1.0 KB"], [4300, "4.2 KB"], [10240, "10 KB"], [120832, "118 KB"], [1048576, "1.0 MB"], [2411725, "2.3 MB"]]) assert(sizeText(n) === t, `${n} is ${t} (${sizeText(n)})`);

// Names and addresses
for (const [typed, want] of [["Joes Bakery", "joes-bakery"], ["MY-SITE2", "my-site2"], ["--a--", "a"], ["Café 24!", "caf-24"], ["", ""], ["!!!", ""], [null, ""], ["a".repeat(80), "a".repeat(63)], ["a".repeat(62) + "-b", "a".repeat(62)]]) {
  const got = siteAddress(typed);
  assert(got === want && (!got || !badName("site", got)), `"${String(typed).slice(0, 20)}" is ${want || "(nothing)"}: ${got}`);
}
assert(typingAddress("joes-") === "joes-" && typingAddress("Joes Bakery ") === "joes-bakery-", "a hyphen can be typed in the middle of a name");
assert(siteAddress("my-site-1") === "my-site-1", "the names suggested when one is taken keep their number");
assert(isPlaceholderName(siteAddress("My Site")) && !isPlaceholderName(siteAddress("Joes Bakery")), "My Site is still a placeholder");

// Whose website it is
const rows = { "joes-bakery": [{ name: "joes-bakery", created_by_id: "u1", created_date: "2026-12-01" }], copied: [{ name: "copied", created_by_id: "u2", created_date: "2026-12-05" }, { name: "copied", created_by_id: "u1", created_date: "2026-12-01" }] };
globalThis.fetch = async (u) => {
  const q = JSON.parse(new URL(String(u.url || u)).searchParams.get("q") || "{}");
  return Response.json(rows[q.name] || []);
};
const req = new Request("https://nebuluxai.com/x", { headers: { authorization: "Bearer t" } });
const kv = { getWithMetadata: async () => ({ value: null, metadata: null }) };
const me = { id: "u1", role: "user" }, other = { id: "u2", role: "user" }, admin = { id: "a", role: "admin" };
const mine = await siteOwner(req, kv, "joes-bakery", me);
assert(mine.owner === "u1" && !mine.refuse, "its publisher may set it up");
const none = await siteOwner(req, kv, "not-there", me);
assert(none.status === 409 && /^Publish your website first/.test(none.refuse) && !/owner/i.test(none.refuse), "not published yet: told to publish, not that they aren't the owner");
const theirs = await siteOwner(req, kv, "joes-bakery", other);
assert(theirs.status === 403 && /Another account/.test(theirs.refuse) && !/Publish your website first/.test(theirs.refuse), "another account's: told the name is taken");
assert((await siteOwner(req, kv, "joes-bakery", admin)).owner === "u1", "an admin may, and it stays the owner's");
assert((await siteOwner(req, kv, "nothing", admin)).status === 409, "nobody can set up a website that isn't there");
assert((await siteOwner(req, kv, "copied", me)).owner === "u1" && (await siteOwner(req, kv, "copied", other)).status === 403, "a copy of someone's name doesn't make it yours");
const F = "functions/api/apps/6a8b5eb7787b8a4d6a18f662/functions/";
assert(["site-ai.js", "site-vars.js", "site-auth.js"].every((f) => /siteOwner\(/.test(read(F + f)) && !/Only its owner/.test(read(F + f))), "AI, Variables and Sign in all use those words");

// The dashboard: no form before the website is published, and Domains has its button.
const sd = read("src/components/designer/SiteDashboard.jsx");
assert(["SiteSignIns", "SiteVariables"].every((c) => new RegExp(`: site \\? <${c} site=\\{siteName\\} /> : needsSite\\(`).test(sd)), "Sign in and Variables wait for the published website");
assert(["SiteAI", "SiteAIKeys"].every((c) => new RegExp(`: site \\? needsAI\\(<${c} [^\n]*ai=\\{ai\\} setAi=\\{setAi\\}[^\n]*/>\\) : needsSite\\(`).test(sd)), "so do AI and AI API, which share what the server said about them");
assert(/SECTIONS\.filter\(\(\[k\]\) => k !== "aiapi" \|\| showKeys\)/.test(sd) && /const withAI = useMemo\(\(\) => pageHasAI\(html\), \[html\]\)/.test(sd) && /ai\?\.mine !== false && \(withAI \|\|/.test(sd), "AI API is only there for a website with AI in it, and only for its owner");
const keysPage = read("src/components/designer/SiteAIKeys.jsx");
assert(/type=\{peek \? "text" : "password"\}/.test(keysPage) && !/localStorage|sessionStorage/.test(keysPage + read("src/components/designer/SiteAI.jsx")), "a key is typed into a hidden box, and never kept in the browser");
assert(/setForm\(\{ name: "", company: "", key: "", url: "" \}\)/.test(keysPage) && /setRenewing\(\{ id: "", key: "" \}\)/.test(keysPage), "and it's gone from the page once it's saved");
assert(/filter\(\{ name: siteName \}\)/.test(sd) && /siteName=\{siteAddress\(siteName\) \|\| "my-site"\}/.test(wd) && /setSiteName\(n\);/.test(wd), "the website is looked up by its real address");
assert(/setDomainKey\(Date\.now\(\)\)/.test(sd) && /openKey=\{domainKey\}/.test(sd), "Domains has a button that opens the domain window");
assert(!/invite/i.test(wd) && !/invite|members|People on this/i.test(sd), "nobody is offered to invite people to a project until that really works (it only wrote a name down)");
const sv = read("src/components/designer/SiteVariables.jsx");
assert(/<fieldset disabled=\{vars === null\}/.test(sv) && /if \(saved\) setForm/.test(sv), "Variables: nothing to type into before it has loaded, and what was typed stays when saving fails");

// The designers' AI follows the plan when it arrives (a refresh used to leave Pro on the basic AI)
const { bestAi } = await import("../src/lib/plans.js");
assert(bestAi("free") === "ai" && bestAi("pro") === "opus5" && ["team", "enterprise", "secret"].every((p) => bestAi(p) === "fable") && bestAi(undefined) === "ai", "designers start with Nebulux AI on Free, Space on Pro, Nebula on Team and up");
assert(/picked \|\| bestAi\(plan\)/.test(read("src/hooks/useDesignerAi.js")) && [wd, read("src/pages/chat/GamesDesigner.jsx")].every((t) => /useDesignerAi\(plan\)/.test(t) && !/useState\(fableAllowed/.test(t)), "and follow the plan until someone picks an AI");

// The plan shown before the server answers
const box = new Map();
const storage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
assert(lastPlan("u1", storage) === "", "nothing is shown the first time, not Free plan");
rememberPlan("u1", "pro", storage);
assert(lastPlan("u1", storage) === "pro" && lastPlan("u2", storage) === "" && lastPlan(undefined, storage) === "", "then the last plan, only for that account");
rememberPlan("", "team", storage); rememberPlan("u1", "", storage);
assert(lastPlan("u1", storage) === "pro", "an unknown plan or account changes nothing");
box.set(PLAN_KEY, "{broken"); assert(lastPlan("u1", storage) === "", "a broken note is ignored");
assert(lastPlan("u1", { getItem() { throw new Error("blocked"); } }) === "", "so is blocked storage");
assert(/TOKEN_KEYS = \[[^\]]*"nx-plan"/.test(read("src/lib/signOut.js")), "signing out forgets it");
const cs = read("src/components/ClaudeSettings.jsx");
assert(!/sub="Needs Pro or higher\."/.test(cs) && /shell\.codeAllowed === false \? "Needs Pro or higher\."/.test(cs), "Settings says Code needs Pro only to people without it");
assert(/planShown \? PLAN_NAMES\[planShown\]/.test(read("src/components/ClaudeSidebar.jsx")), "the sidebar shows no plan until one is known");

console.log(bad ? `\n${bad} FAILED` : "\nThe designer's dashboard tells the truth.");
