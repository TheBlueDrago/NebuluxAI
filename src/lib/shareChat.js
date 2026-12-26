// Sharing a chat: a window that says what the link does and who can open it, and makes the link only when they press
// Create link (functions/.../chat-share.js, cloudflare-lib/shares.js; the window is in components/DialogHost.jsx).
import { base44 } from "@/api/base44Client";
import { showShare } from "@/lib/dialogs";
import { cleanMessages } from "../../cloudflare-lib/shares.js";

// Who can open a shared chat, in the window and in Settings, Privacy. The server checks it (shares.js viewShare).
export const WHO_CAN_OPEN = {
  chat: "Anyone who has the link and is signed in to Nebulux AI can read it.",
  code: "Anyone who has the link, is signed in to Nebulux AI and has Pro or higher can read it.",
};

export function shareChat({ kind = "chat", title, messages }) {
  return showShare({
    title,
    kind,
    who: WHO_CAN_OPEN[kind] || WHO_CAN_OPEN.chat,
    count: cleanMessages(messages).length, // what the copy will have in it
    // -> the link, or throws the reason there isn't one
    create: async () => {
      try {
        return (await base44.functions.invoke("chat-share", { action: "create", kind, title, messages })).data.url;
      } catch (e) {
        throw new Error(e?.response?.data?.error || "Couldn't make a share link. Please try again.");
      }
    },
  });
}
