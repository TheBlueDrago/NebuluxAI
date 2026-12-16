// On nebuluxai.com only: passes what a Nebulux Code chat asks for to the extension, and the answer back. Pages that people
// publish on the same address run sandboxed (their origin is "null"), so they can't reach it; nor can other pages of the site.
(() => {
  if (self.origin !== location.origin || window.top !== window) return;
  const post = (m) => window.postMessage({ nxChrome: "answer", ...m }, location.origin);
  let port = null;
  const waiting = new Map();
  const open = () => {
    port = chrome.runtime.connect({ name: "nebulux-code" });
    port.onMessage.addListener((m) => { if (m.id && waiting.has(m.id)) { waiting.delete(m.id); post(m); } });
    port.onDisconnect.addListener(() => { port = null; for (const id of waiting.keys()) post({ id, error: "Nebulux in Chrome was closed. Try again." }); waiting.clear(); });
  };
  window.addEventListener("message", (e) => {
    const m = e.data;
    if (e.source !== window || e.origin !== location.origin || !m || m.nxChrome !== "ask" || typeof m.id !== "string") return;
    if (!/^\/chat\/code\/?$/.test(location.pathname)) return post({ id: m.id, error: "Only Nebulux Code chats can use the browser." });
    if (!chrome.runtime || !chrome.runtime.id) return post({ id: m.id, error: "Nebulux in Chrome was updated. Reload this page." });
    try { if (!port) open(); waiting.set(m.id, 1); port.postMessage({ id: m.id, ask: m.ask }); } catch (err) { waiting.delete(m.id); post({ id: m.id, error: "Nebulux in Chrome isn't answering. Reload this page." }); }
  });
  setInterval(() => { if (port && waiting.size) port.postMessage({ ping: 1 }); }, 20000); // keeps it awake while it works or waits for a yes
  post({ ready: true, version: chrome.runtime.getManifest().version });
})();
