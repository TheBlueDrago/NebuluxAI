// Sent on window when chats in this browser were changed from outside the chat page (a shared chat copied in, chats
// brought back at sign-in), so useConversations picks them up. Chats themselves are saved with the account
// (functions/chat-sync.js); a copy of them is part of "Download my data" (src/lib/myData.js).
export const CHATS_CHANGED = "bh-conversations-changed";
