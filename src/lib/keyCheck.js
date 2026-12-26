import { askConfirm, showNotice } from "@/lib/dialogs";
import { secretKeyIn, withoutKeys, MY_KEY } from "@/lib/privateInfo";

// Before a message goes to a designer's AI: a secret key in it (an AI API key, an access token) stays here. The AI
// doesn't need it, and in the page's code anyone could copy it. -> the text to send, or null when nothing should go
// (what they typed stays in the box). `where`: "website" or "game".
export async function askAboutKeys(text, where) {
  if (!secretKeyIn(text)) return text;
  const clean = withoutKeys(text);
  const place = where === "website" ? " Once your website is published, you can add an AI key in its Dashboard, under AI API." : "";
  if (!clean.split(MY_KEY).join("").trim()) {
    await showNotice(`That's a secret key. Don't put it in a ${where}: anyone could copy it from the code.${place}`);
    return null;
  }
  return (await askConfirm(`There's a secret key in your message. The AI doesn't need it, and in a ${where}'s code anyone could copy it.${place} Send your message without the key?`, { confirmLabel: "Send without the key" })) ? clean : null;
}
