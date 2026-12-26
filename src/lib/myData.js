import { base44 } from "@/api/base44Client";
import { siteUrl } from "@/lib/blackholeDomain";

// Settings → Security → Download my data: a copy of what Nebulux AI keeps about this account, as one JSON file:
// the parts below, and everything else the server has (cloudflare-lib/mydata.js: birthday, limits, friends,
// messages, comments, avatar, devices, connected apps...). Each part is loaded on its own, so one that fails is
// noted in the file instead of stopping the rest.
export const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o && o[k] !== undefined && o[k] !== null).map((k) => [k, o[k]]));

const PURCHASE_FIELDS = ["productName", "productId", "quantity", "amount", "currency", "status", "created_date", "paidAt", "canceledAt"];
const PAGE_FIELDS = ["name", "title", "description", "created_date", "updated_date", "hidden"];

export async function collectMyData(user) {
  const out = {
    app: "nebulux-ai",
    kind: "my-data",
    version: 2,
    exportedAt: new Date().toISOString(),
    account: { ...pick(user, ["id", "email", "role", "created_date"]), [user?.name_set ? "username" : "nameForNow"]: user?.full_name || undefined },
  };
  const part = async (name, load) => {
    try {
      out[name] = await load();
    } catch {
      out[name] = { error: "Couldn't load this part right now. Try again later." };
    }
  };
  await Promise.all([
    part("plan", async () => {
      const d = (await base44.functions.invoke("credits")).data || {};
      return pick(d, ["plan", "planSource", "planEndsAt"]);
    }),
    // Chats saved with the account, so they show on every device (functions/.../chat-sync.js).
    part("chats", async () => (await base44.functions.invoke("chat-sync", { action: "load" })).data?.chats || []),
    part("saved", async () => (await base44.functions.invoke("my-data", {})).data?.data || {}),
    // How often each AI was used this month (cloudflare-lib/credits.js activity).
    part("aiActivityThisMonth", async () => (await base44.functions.invoke("credits", { action: "my-activity" })).data?.activity || null),
    part("purchases", async () => {
      const rows = await base44.entities.Base44Purchase.filter({ appUserId: user.id }, "-created_date", 200);
      return (rows || []).filter((p) => p.status === "paid" || p.status === "canceled").map((p) => pick(p, PURCHASE_FIELDS));
    }),
    part("sites", async () => {
      const rows = await base44.entities.PublishedSite.filter({ created_by_id: user.id });
      return (rows || []).map((s) => ({ ...pick(s, PAGE_FIELDS), address: siteUrl(s.name) || undefined }));
    }),
    part("games", async () => {
      const rows = await base44.entities.PublishedGame.filter({ created_by_id: user.id });
      return (rows || []).map((g) => pick(g, [...PAGE_FIELDS, "plays"]));
    }),
    // Progress kept with the account in every game played (functions/.../game-save.js).
    part("gameProgress", async () => (await base44.functions.invoke("game-save", { action: "list" })).data?.saves || {}),
    // Places on game leaderboards (functions/.../game-board.js).
    part("leaderboards", async () => (await base44.functions.invoke("game-board", { action: "mine" })).data?.boards || []),
    // The website being worked on, published or not (functions/.../site-draft.js).
    part("websiteDraft", async () => {
      const d = (await base44.functions.invoke("site-draft", { action: "load" })).data?.draft;
      return d ? pick(d, ["siteName", "savedAt", "html"]) : null;
    }),
    part("gameDraft", async () => {
      const d = (await base44.functions.invoke("game-draft", { action: "load" })).data?.draft;
      return d ? pick(d, ["gameName", "title", "genre", "html"]) : null;
    }),
  ]);
  // The server's parts stand next to the others instead of inside one.
  if (out.saved && !out.saved.error) {
    const { saved, ...rest } = out;
    return { ...rest, ...saved };
  }
  return out;
}

// Saves `data` as a JSON file in the browser's downloads.
export function downloadJson(data, filename) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
