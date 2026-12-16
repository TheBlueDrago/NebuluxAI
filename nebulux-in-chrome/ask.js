const q = new URLSearchParams(location.search), host = q.get("host"), $ = (id) => document.getElementById(id);
const say = (answer) => chrome.runtime.sendMessage({ id: q.get("id"), answer });
const button = (text, answer, cls) => { const b = document.createElement("button"); b.textContent = text; b.className = cls || ""; b.onclick = () => say(answer); $("b").append(b); return b; };
if (q.get("kind") === "site") {
  $("q").textContent = `Let the AI use ${host}?`;
  $("d").textContent = "It can read this website, click and type on it, with the account you're signed in to here. What it sees goes to Nebulux AI so it can answer. It never types passwords or card numbers, and it asks before it sends, buys, posts or deletes.";
  button("Don't allow", "no"); button("Always allow", "always"); button("Allow this time", "once", "main");
} else {
  $("q").textContent = q.get("what") + "?";
  $("d").textContent = `On ${host}. This may send something, cost money or be hard to undo, so the AI needs your yes.`;
  button("Don't", "no"); button("Yes, do it", "yes", "main");
}
// This window can open while someone is typing or clicking in the chat: nothing is picked by a stray key or click.
$("q").focus();
for (const b of $("b").children) { b.disabled = true; setTimeout(() => (b.disabled = false), 700); }
addEventListener("keydown", (e) => { if (e.key === "Escape") say("no"); });
