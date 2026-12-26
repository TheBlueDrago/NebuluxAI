// The name an account goes by. No imports: the app and the server share it.
//
// A new account starts with a stand-in name: the start of the email address, or the Google account's name. That
// could give away someone's email or real name, so nobody else sees it: until they've chosen a username
// (NamePrompt.jsx sets name_set), chosenName is "" and other people see "Player" (leaderboards, who's playing,
// friends, comments), "Anonymous" (inside games) or no name at all (published pages).
export const chosenName = (user) => (user && user.name_set ? String(user.full_name || "").trim() : "");

const BAD = /\b(fuck|shit|bitch|cunt|nigg|fag|slut|whore|porn|sex|nazi|hitler)/i;
const OFFICIAL = /nebulux|blackhole|admin|moderator|official|support|staff/i;
// What someone typed as their username -> { name } or { error }. The server checks it too (db.js update).
export function cleanDisplayName(raw) {
  const n = String(raw || "").replace(/\s+/g, " ").trim();
  if (n.length < 2 || n.length > 30) return { error: "Use 2 to 30 characters." };
  if (!/^[\p{L}\p{N} _.'-]+$/u.test(n)) return { error: "Use letters, numbers, spaces, or _ . ' -" };
  if (BAD.test(n)) return { error: "Please pick a friendlier name." };
  if (OFFICIAL.test(n)) return { error: "That name looks official, so pick another one." };
  return { name: n };
}
