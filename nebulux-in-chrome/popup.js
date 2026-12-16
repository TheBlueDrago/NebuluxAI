const $ = (id) => document.getElementById(id);
async function draw() {
  const { off, sites } = await chrome.storage.local.get({ off: false, sites: {} });
  $("on").checked = !off; $("sites").textContent = "";
  const names = Object.keys(sites).sort();
  if (!names.length) { const p = document.createElement("p"); p.textContent = "None yet. The AI asks before it uses a website."; $("sites").append(p); }
  for (const n of names) { const d = document.createElement("div"), s = document.createElement("span"), b = document.createElement("button"); d.className = "site"; s.textContent = n; b.textContent = "Remove"; b.setAttribute("aria-label", "Remove " + n); b.onclick = async () => { delete sites[n]; await chrome.storage.local.set({ sites }); draw(); }; d.append(s, b); $("sites").append(d); }
}
$("on").onchange = () => chrome.storage.local.set({ off: !$("on").checked });
draw();
