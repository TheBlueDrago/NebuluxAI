// Nebulux in Chrome: gives the AI in a Nebulux Code chat one browser window of its own. It never touches the person's other
// windows and tabs. Every website needs the person's yes (asked here, in the extension, not on the web page), and anything
// that sends, buys, posts or deletes is asked every time.
importScripts("sites.js");
const mem = chrome.storage.session, disk = chrome.storage.local, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const state = async () => (await mem.get({ win: null, tab: null, once: [] }));
const asks = new Map();

async function ask(kind, host, what) {
  const id = crypto.randomUUID(), q = new URLSearchParams({ id, kind, host, what: what || "" });
  const base = { url: "ask.html?" + q, type: "popup", width: 460, height: 360, focused: true };
  const w = await chrome.windows.create(base).catch(() => chrome.windows.create({ url: base.url, type: "popup" }));
  return new Promise((done) => { asks.set(id, { done, win: w.id }); });
}
const answer = (id, v) => { const a = asks.get(id); if (a) { asks.delete(id); a.done(v); chrome.windows.remove(a.win).catch(() => {}); } };
chrome.runtime.onMessage.addListener((m, from) => { if (from.id === chrome.runtime.id && from.url && from.url.startsWith(chrome.runtime.getURL("ask.html"))) answer(m.id, m.answer); });
chrome.windows.onRemoved.addListener(async (id) => {
  for (const [k, a] of asks) if (a.win === id) { asks.delete(k); a.done("no"); }
  if ((await state()).win === id) await mem.set({ win: null, tab: null, once: [] }); // "this time" lasts while its window is open
});
// a link that opens a new tab from the AI's tab: the AI follows it there
chrome.tabs.onCreated.addListener(async (t) => { const s = await state(); if (s.tab && t.openerTabId === s.tab) await mem.set({ tab: t.id, win: t.windowId }); });

async function allowed(host) {
  const { sites } = await disk.get({ sites: {} }), s = await state();
  if (sites[host] || s.once.includes(host)) return true;
  const a = await ask("site", host);
  if (a === "always") await disk.set({ sites: { ...sites, [host]: Date.now() } });
  else if (a === "once") await mem.set({ once: [...(await state()).once, host] });
  return a === "always" || a === "once";
}
async function aiTab() {
  const s = await state();
  if (!s.tab) return null;
  try { return await chrome.tabs.get(s.tab); } catch (e) { await mem.set({ win: null, tab: null }); return null; }
}
async function settle(id, ms) {
  await sleep(ms || 450);
  for (let i = 0; i < 60; i++) { let t; try { t = await chrome.tabs.get(id); } catch (e) { return; } if (t.status === "complete") break; await sleep(200); }
  await sleep(250);
}
async function inPage(id, func, args) {
  await chrome.scripting.executeScript({ target: { tabId: id }, files: ["page.js"] });
  const [r] = await chrome.scripting.executeScript({ target: { tabId: id }, func, args: args || [] });
  return r && r.result;
}
// What's on screen, with a small picture of it. Nothing of a page is handed over before its website has a yes.
async function look(o) {
  const t = await aiTab();
  if (!t) return { closed: true };
  const s = nxSite(t.url || t.pendingUrl || "");
  if (s.error) return { url: t.url, title: t.title, error: s.error };
  if (!(await allowed(s.host))) return { url: s.host, refused: true, error: `The person said no to ${s.host}.` };
  let page;
  try { page = await inPage(t.id, (opt) => globalThis.__nebuluxPage.look(opt), [o || {}]); } catch (e) { return { url: t.url, title: t.title, error: "This page can't be read (it may be a file, or still loading)." }; }
  if (o && o.picture !== false) { try { const shot = await chrome.tabs.captureVisibleTab(t.windowId, { format: "jpeg", quality: 45 }); if ((await chrome.tabs.get(t.id)).active && shot.length < 900000) page.picture = shot.split(",")[1]; } catch (e) { /* the text is enough */ } }
  return page;
}
async function open(url) {
  const s = nxSite(/^https?:/i.test(url) ? url : "https://" + url);
  if (s.error) return { error: s.error };
  if (!(await allowed(s.host))) return { error: `The person said no to ${s.host}.`, refused: true };
  let t = await aiTab();
  if (t) await chrome.tabs.update(t.id, { url: s.url });
  else {
    const me = await chrome.windows.getLastFocused().catch(() => null), big = me && me.width > 1100, w = big ? Math.round(me.width * 0.55) : 1100, spot = big ? { left: me.left + me.width - w, top: me.top, height: me.height } : { height: 800 };
    const base = { url: s.url, type: "normal", focused: true };
    // beside the chat when it fits on the screen, otherwise wherever the browser puts it
    const win = await chrome.windows.create({ ...base, width: w, ...spot }).catch(() => chrome.windows.create(base));
    t = win.tabs[0]; await mem.set({ win: win.id, tab: t.id });
  }
  await settle(t.id, 700);
  return { ok: true, note: "Opened " + s.host };
}
async function step(s) {
  const what = String((s && s.do) || "");
  if (what === "open") return open(String(s.url || ""));
  // Searching is Nebulux Search, done by the Nebulux Code page (src/lib/browserAgent.js), never Google: nothing opens here.
  if (what === "search") return { error: "Searching is done by Nebulux Search in the chat, not in this window. Open the website's address instead." };
  if (what === "wait") { await sleep(Math.min(8, Math.max(1, +s.seconds || 2)) * 1000); return { ok: true, note: "Waited" }; }
  const t = await aiTab();
  if (!t) return { error: "Its browser window is closed. Open a page first." };
  if (what === "close") { await chrome.tabs.remove(t.id).catch(() => {}); await mem.set({ win: null, tab: null }); return { ok: true, note: "Closed its window" }; }
  if (what === "back") { try { await chrome.tabs.goBack(t.id); } catch (e) { return { error: "There's no page to go back to." }; } await settle(t.id); return { ok: true, note: "Went back" }; }
  const site = nxSite(t.url);
  if (site.error) return { error: site.error };
  if (!(await allowed(site.host))) return { error: `The person said no to ${site.host}.`, refused: true };
  const run = (sure) => inPage(t.id, (st, ok) => globalThis.__nebuluxPage.act(st, ok), [s, sure]);
  let r = await run(false);
  if (r && r.confirm) {
    if ((await ask("sure", site.host, r.confirm)) !== "yes") return { error: `The person said no to this: ${r.confirm}.`, refused: true };
    if (nxSite((await chrome.tabs.get(t.id)).url).host !== site.host) return { error: "The page changed before the answer." };
    r = await run(true);
  }
  if (r && r.ok) await settle((await state()).tab || t.id, what === "type" && !s.enter ? 150 : 450);
  return r || { error: "The page didn't answer." };
}
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== "nebulux-code") return port.disconnect();
  port.onMessage.addListener(async (m) => {
    if (!m || m.ping || !m.ask) return;
    const a = m.ask; let out;
    try {
      const { off } = await disk.get({ off: false });
      if (a.type === "hello") out = { ok: true, version: chrome.runtime.getManifest().version, off };
      else if (off) out = { error: "Nebulux in Chrome is switched off. The person can switch it on from its button in the toolbar.", refused: true };
      else if (a.type === "look") out = await look(a.options);
      else if (a.type === "step") out = await step(a.step);
      else out = { error: "Unknown request." };
    } catch (e) { out = { error: "The browser said: " + String((e && e.message) || e).slice(0, 200) }; }
    try { port.postMessage({ id: m.id, result: out }); } catch (e) { /* the chat was closed */ }
  });
});
