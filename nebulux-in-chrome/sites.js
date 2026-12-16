// Websites the AI never opens or works on: money, passwords, government IDs, and the account pages of Nebulux AI itself.
const NX_BLOCKED = /(^|\.)(paypal|venmo|cash\.app|zellepay|wise|revolut|stripe|squareup|coinbase|binance|kraken|crypto|robinhood|etrade|fidelity|schwab|vanguard|chase|bankofamerica|wellsfargo|citi|citibank|capitalone|usbank|pnc|truist|ally|americanexpress|discover|mint|creditkarma|experian|equifax|transunion|irs|ssa|login|id\.me|1password|lastpass|bitwarden|dashlane|keepersecurity)(\.|$)|(^|[.-])bank|bank(ing)?(\.|$)|creditunion|(^|\.)(accounts|myaccount|passwords)\.google\.com$|^(www\.)?nebuluxai\.com$|^appleid\.apple\.com$|^account\.(live|microsoft)\.com$/i;
function nxSite(raw) {
  let u;
  try { u = new URL(raw); } catch (e) { return { error: "That isn't a web address." }; }
  if (!/^https?:$/.test(u.protocol)) return { error: "Only web pages can be opened." };
  if (u.username || u.password) return { error: "Addresses with a password in them aren't opened." };
  const host = u.hostname.toLowerCase();
  if (NX_BLOCKED.test(host) && !/^(docs|developers?)\./.test(host)) return { host, error: `The AI doesn't work on ${host} (money, password and account sites are left to the person).` };
  return { host, url: u.href };
}
